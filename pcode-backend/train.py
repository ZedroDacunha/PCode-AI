"""Treina o PCode do zero por previsão do próximo token."""

import argparse
import math
import re
from dataclasses import asdict
from pathlib import Path
from tempfile import NamedTemporaryFile

import torch

from model import VoxelCodeGPT, VoxelConfig
from tokenizer import CodeTokenizer

ROOT = Path(__file__).resolve().parent
DATASET_DIR = ROOT / "dataset"
CHECKPOINTS_DIR = ROOT / "checkpoints"
EXTENSIONS = {".py", ".js", ".ts", ".tsx", ".txt", ".md"}

EXAMPLES = """### Pergunta: Como somar dois números em Python?
### Resposta: Use o operador `+`:
```python
def somar(a, b):
    return a + b
```
<|end|>

### Pergunta: Criar uma função em Python
### Resposta: Esta função devolve o dobro de um número:
```python
def dobro(n: int) -> int:
    return n * 2
```
<|end|>

### Pergunta: Crie teste.py
### Resposta: Vou criar um exemplo em Python.
<<<EDIT path="teste.py">>>
print("Olá, mundo!")

<<<END_EDIT>>><|end|>
"""


# ---------------------------------------------------------------------------
# Leitura e preparação do corpus
# ---------------------------------------------------------------------------

def read_dataset(directory: Path) -> str:
    """Lê todos os arquivos de texto do diretório de dataset."""
    directory.mkdir(parents=True, exist_ok=True)
    documents = []
    for path in sorted(directory.rglob("*")):
        if path.suffix.lower() not in EXTENSIONS or path.is_symlink() or not path.is_file():
            continue
        text = path.read_text(encoding="utf-8-sig")
        if text.strip():
            documents.append(text)
    if not documents:
        example_file = directory / "exemplos_iniciais.txt"
        if example_file.is_symlink():
            raise ValueError("O arquivo de exemplos não pode ser um link simbólico.")
        example_file.write_text(EXAMPLES, encoding="utf-8")
        print(f"Exemplos iniciais criados em {example_file}")
        documents.append(EXAMPLES)
    return "\n\n".join(documents)


def _ensure_dataset_v2() -> None:
    """Gera o dataset v2 sintético se ele ainda não existir."""
    destino = DATASET_DIR / "dataset_v2_sintetico.txt"
    if destino.is_file() and destino.stat().st_size > 0:
        return
    from gerar_dataset import gerar_dataset_v2
    print("Dataset v2 não encontrado. Gerando automaticamente...")
    gerar_dataset_v2()


# ---------------------------------------------------------------------------
# Treinamento
# ---------------------------------------------------------------------------

def treinar_modelo(
    version: str = "voxelcraft-v0.2",
    steps: int = 2500,
    batch_size: int = 32,
    lr: float = 3e-3,
) -> Path:
    """Treina o modelo e retorna o caminho do checkpoint salvo.

    - Gera o dataset v2 automaticamente se necessário.
    - Divide o corpus em 90% treino e 10% validação.
    - Calcula Val Loss a cada 100 passos.
    - Salva o checkpoint com o menor Val Loss observado.
    """
    if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}", version):
        raise ValueError("Versão inválida. Use um nome sem diretórios ou espaços.")
    if steps < 1 or batch_size < 1 or not math.isfinite(lr) or lr <= 0:
        raise ValueError("steps, batch-size e lr devem ser positivos e finitos.")

    # Garantir que o dataset v2 existe.
    _ensure_dataset_v2()

    torch.manual_seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    text = read_dataset(DATASET_DIR)
    tokenizer = CodeTokenizer()
    tokenizer.extend_vocab(text)
    data = torch.tensor(tokenizer.encode(text), dtype=torch.long)
    config = VoxelConfig(vocab_size=tokenizer.vocab_size)

    # Um corpus curto também fornece pares entrada/alvo válidos.
    if data.numel() <= config.block_size + 1:
        data = data.repeat(config.block_size // max(data.numel(), 1) + 2)

    # Divisão 90/10 treino e validação.
    n = data.numel()
    split = int(n * 0.9)
    if split <= config.block_size + 1:
        split = n // 2
    train_data = data[:split]
    val_data = data[split:]

    # Se a validação ficar muito curta, duplica.
    if val_data.numel() <= config.block_size + 1:
        val_data = val_data.repeat(config.block_size // max(val_data.numel(), 1) + 2)

    train_windows = train_data.unfold(0, config.block_size + 1, 1)
    val_windows = val_data.unfold(0, config.block_size + 1, 1)

    model = VoxelCodeGPT(config).to(device).train()
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, steps, eta_min=lr * 0.1)

    n_params = sum(p.numel() for p in model.parameters())
    print(
        f"{version} | {device} | {n_params:,} parâmetros | "
        f"{tokenizer.vocab_size} tokens no vocabulário | "
        f"{len(train_windows):,} janelas treino | {len(val_windows):,} janelas validação",
        flush=True,
    )

    best_val_loss = float("inf")
    best_state: dict | None = None
    val_interval = max(1, min(100, steps // 25))

    @torch.no_grad()
    def compute_val_loss() -> float:
        model.eval()
        n_batches = min(50, max(1, len(val_windows) // batch_size))
        total_loss = 0.0
        for _ in range(n_batches):
            indices = torch.randint(len(val_windows), (batch_size,))
            batch = val_windows[indices].to(device)
            _, loss = model(batch[:, :-1], batch[:, 1:])
            total_loss += loss.item()
        model.train()
        return total_loss / n_batches

    train_loss = float("nan")
    for step in range(1, steps + 1):
        indices = torch.randint(len(train_windows), (batch_size,))
        batch = train_windows[indices].to(device)
        optimizer.zero_grad(set_to_none=True)
        _, loss = model(batch[:, :-1], batch[:, 1:])
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0, error_if_nonfinite=True)
        optimizer.step()
        scheduler.step()
        train_loss = loss.item()

        if step == 1 or step % val_interval == 0 or step == steps:
            val_loss = compute_val_loss()
            print(
                f"Passo {step}/{steps} | Train Loss: {train_loss:.4f} | Val Loss: {val_loss:.4f}",
                flush=True,
            )
            if val_loss < best_val_loss:
                best_val_loss = val_loss
                best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    # Se por algum motivo nenhum estado foi salvo (improvável), usa o atual.
    if best_state is None:
        best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    CHECKPOINTS_DIR.mkdir(parents=True, exist_ok=True)
    target = CHECKPOINTS_DIR / f"{version}.pt"
    payload = {
        "version": version,
        "config": asdict(config),
        "tokenizer": tokenizer.vocab,
        "vocab_chars": tokenizer.vocab,
        "model_state_dict": best_state,
        "step": steps,
        "batch_size": batch_size,
        "lr": lr,
        "final_loss": best_val_loss,
        "loss": best_val_loss,
        "rng_state": torch.get_rng_state(),
        "cuda_rng_state": torch.cuda.get_rng_state_all() if device.type == "cuda" else [],
    }
    # A API só vê o arquivo .pt após a gravação completa.
    with NamedTemporaryFile(dir=CHECKPOINTS_DIR, suffix=".tmp", delete=False) as tmp:
        temp_path = Path(tmp.name)
    try:
        torch.save(payload, temp_path)
        temp_path.replace(target)
    finally:
        temp_path.unlink(missing_ok=True)
    print(f"Checkpoint salvo em {target} (best Val Loss: {best_val_loss:.4f})")
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default="voxelcraft-v0.2")
    parser.add_argument("--steps", type=int, default=2500)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-3)
    args = parser.parse_args()
    try:
        treinar_modelo(
            version=args.version,
            steps=args.steps,
            batch_size=args.batch_size,
            lr=args.lr,
        )
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
