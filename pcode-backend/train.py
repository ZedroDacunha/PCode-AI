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

### Pergunta: Como inverter uma lista em Python?
### Resposta: Use `lista[::-1]` para criar uma cópia em ordem inversa.<|end|>

### Pergunta: Como declarar uma constante em JavaScript?
### Resposta: Use `const`, por exemplo `const total = 10;`.<|end|>

### Pergunta: Crie teste.py
### Resposta: Vou criar um exemplo em Python.
<<<EDIT path="teste.py">>>
print("Olá, mundo!")

<<<END_EDIT>>><|end|>

### Pergunta: Crie exemplo.py com uma função de soma.
### Resposta: <<<EDIT path="exemplo.py">>>
def somar(a, b):
    return a + b

<<<END_EDIT>>><|end|>

### Arquivo: exemplo.py
def somar(a, b):
    return a - b

### Pergunta: Corrija a soma em @exemplo.py
### Resposta: <<<EDIT path="exemplo.py">>>
def somar(a, b):
    return a + b

<<<END_EDIT>>><|end|>

### Arquivo: arquivo.py
print("Oi")

### Pergunta: Altere @arquivo.py para dizer Olá
### Resposta: <<<EDIT path="arquivo.py">>>
print("Olá")

<<<END_EDIT>>><|end|>

### Arquivo: src/app.ts
export const soma = (a, b) => a + b;

### Pergunta: Adicione tipos em @src/app.ts
### Resposta: <<<EDIT path="src/app.ts">>>
export const soma = (a: number, b: number) => a + b;

<<<END_EDIT>>><|end|>
"""


def read_dataset(directory: Path) -> str:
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


def train(args: argparse.Namespace) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}", args.version):
        raise ValueError("Versão inválida. Use um nome sem diretórios ou espaços.")
    if args.steps < 1 or args.batch_size < 1 or not math.isfinite(args.lr) or args.lr <= 0:
        raise ValueError("steps, batch-size e lr devem ser positivos e finitos.")
    torch.manual_seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    text = read_dataset(ROOT / "dataset")
    tokenizer = CodeTokenizer()
    tokenizer.extend_vocab(text)
    data = torch.tensor(tokenizer.encode(text), dtype=torch.long)
    config = VoxelConfig(vocab_size=tokenizer.vocab_size)
    # Um exemplo curto também fornece pares entrada/alvo válidos.
    if data.numel() <= config.block_size:
        data = data.repeat(config.block_size // data.numel() + 2)
    windows = data.unfold(0, config.block_size + 1, 1)
    model = VoxelCodeGPT(config).to(device).train()
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, args.steps, eta_min=args.lr * 0.1)
    print(f"{args.version} | {device} | {sum(p.numel() for p in model.parameters()):,} parâmetros | "
          f"{tokenizer.vocab_size} tokens no vocabulário", flush=True)
    for step in range(1, args.steps + 1):
        indices = torch.randint(len(windows), (args.batch_size,))
        batch = windows[indices].to(device)
        optimizer.zero_grad(set_to_none=True)
        _, loss = model(batch[:, :-1], batch[:, 1:])
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0, error_if_nonfinite=True)
        optimizer.step()
        scheduler.step()
        if step == 1 or step % max(1, args.steps // 20) == 0 or step == args.steps:
            print(f"Passo {step}/{args.steps} | Loss: {loss.item():.5f}", flush=True)

    folder = ROOT / "checkpoints"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"{args.version}.pt"
    payload = {
        "version": args.version, "config": asdict(config), "tokenizer": tokenizer.vocab,
        "model_state_dict": model.state_dict(), "optimizer_state_dict": optimizer.state_dict(),
        "scheduler_state_dict": scheduler.state_dict(), "step": args.steps,
        "batch_size": args.batch_size, "lr": args.lr, "loss": loss.item(),
        "rng_state": torch.get_rng_state(),
        "cuda_rng_state": torch.cuda.get_rng_state_all() if device.type == "cuda" else [],
    }
    # A API só vê o arquivo .pt após a gravação completa.
    with NamedTemporaryFile(dir=folder, suffix=".tmp", delete=False) as tmp:
        temp_path = Path(tmp.name)
    try:
        torch.save(payload, temp_path)
        temp_path.replace(target)
    finally:
        temp_path.unlink(missing_ok=True)
    print(f"Checkpoint salvo em {target}")
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default="voxelcraft-v0.1")
    parser.add_argument("--steps", type=int, default=800)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-3)
    args = parser.parse_args()
    try:
        train(args)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
