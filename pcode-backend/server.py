"""API local do PCode. Os arquivos do projeto permanecem sob controle do navegador."""

import inspect
import json
import logging
import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
from typing import Literal

import torch
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from model import VoxelCodeGPT, VoxelConfig
from tokenizer import CodeTokenizer

CHECKPOINTS = Path(__file__).resolve().parent / "checkpoints"
DEFAULT_VERSION = "voxelcraft-v0.2"
DEFAULT_STEPS = 2500
logger = logging.getLogger("uvicorn.error")


class ModelSelection(BaseModel):
    model: str = Field(min_length=1, max_length=131)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class Attachment(BaseModel):
    path: str
    content: str


class ChatRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=65536)
    history: list[Message] = Field(default_factory=list, max_length=100)
    model: str | None = None
    workspace_tree: list[str | dict] | None = None
    attached_files: dict[str, str] | list[Attachment] = Field(default_factory=dict, max_length=128)
    max_new_tokens: int = Field(default=384, ge=1, le=2048)
    temperature: float = Field(default=0.6, ge=0, le=2)
    top_k: int = Field(default=20, ge=0)


@dataclass(frozen=True)
class ActiveModel:
    name: str
    network: VoxelCodeGPT
    tokenizer: CodeTokenizer
    trained: bool


class ModelManager:
    """Troca um conjunto indivisível de rede e vocabulário sem afetar streams em curso."""

    def __init__(self, directory: Path = CHECKPOINTS):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True)
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self._lock = Lock()

        # Auto-treinar o voxelcraft-v0.2 se não existir.
        self._auto_train_if_missing()

        for path in self.checkpoints().values():
            try:
                self._active = self._read(path)
                return
            except Exception as exc:
                logger.warning("Checkpoint ignorado (%s): %s", path.name, exc)
        tokenizer = CodeTokenizer()
        network = VoxelCodeGPT(VoxelConfig(vocab_size=tokenizer.vocab_size))
        self._active = ActiveModel(DEFAULT_VERSION, network.to(self.device).eval(), tokenizer, False)
        logger.warning("Nenhum checkpoint válido. Pesos aleatórios; execute train.py antes de conversar.")

    def _auto_train_if_missing(self) -> None:
        """Executa o treino automaticamente se o checkpoint padrão não existir."""
        target = self.directory / f"{DEFAULT_VERSION}.pt"
        if target.is_file() and target.stat().st_size > 0:
            return
        logger.info("Checkpoint %s não encontrado. Iniciando treino automático...", DEFAULT_VERSION)
        try:
            from train import treinar_modelo
            treinar_modelo(version=DEFAULT_VERSION, steps=DEFAULT_STEPS)
            logger.info("Treino automático concluído com sucesso.")
        except Exception as exc:
            logger.error("Falha no treino automático: %s", exc)

    def checkpoints(self) -> dict[str, Path]:
        files = [path for path in self.directory.glob("*.pt") if path.is_file() and not path.is_symlink()]
        files.sort(key=lambda p: (p.stat().st_mtime_ns, p.name), reverse=True)
        return {path.stem: path for path in files}

    def _read(self, path: Path) -> ActiveModel:
        state = torch.load(path, map_location="cpu", weights_only=True)
        tokenizer = CodeTokenizer(state["tokenizer"])
        config = VoxelConfig(**state["config"])
        if config.vocab_size != tokenizer.vocab_size or state.get("step", 0) < 1:
            raise ValueError("Vocabulário incompatível ou treino vazio.")
        network = VoxelCodeGPT(config)
        network.load_state_dict(state["model_state_dict"], strict=True)
        return ActiveModel(path.stem, network.to(self.device).eval(), tokenizer, True)

    def select(self, name: str | None = None, *, reload: bool = False) -> ActiveModel:
        with self._lock:
            if not reload and (not name or self._active.trained and name == self._active.name):
                return self._active
            # O cliente escolhe um nome do índice, nunca um caminho do servidor.
            available = self.checkpoints()
            key = name or ""
            path = available.get(key) or available.get(key.removesuffix(".pt"))
            if path is None:
                if not reload and not self._active.trained:
                    return self._active
                raise HTTPException(404, "Checkpoint não encontrado.")
            try:
                loaded = self._read(path)
            except Exception as exc:
                logger.warning("Falha ao abrir %s: %s", path.name, exc)
                raise HTTPException(422, "Checkpoint inválido ou incompatível.") from exc
            self._active = loaded
            return loaded

    def status(self, active: ActiveModel) -> dict:
        return {
            "status": "ok", "model": active.name, "trained": active.trained,
            "device": self.device, "checkpoints": list(self.checkpoints()),
        }


def tree_paths(nodes: list) -> Iterator[str]:
    for node in nodes:
        if isinstance(node, str):
            yield node
        elif isinstance(node, dict):
            if isinstance(node.get("children"), list):
                yield from tree_paths(node["children"])
            elif isinstance(node.get("path"), str):
                yield node["path"]


def excerpt(value: str, limit: int) -> str:
    if len(value) <= limit:
        return value
    if limit <= 5:
        return value[:limit]
    head = (limit - 3) // 2
    return value[:head] + "..." + value[-(limit - head - 3):]


def build_prompt(request: ChatRequest, block_size: int) -> tuple[str, bool]:
    """Prioriza pergunta e anexos. Histórico e árvore usam somente a folga da janela."""
    files = request.attached_files
    if isinstance(files, list):
        files = {file.path: file.content for file in files}
    parts = [f"### Arquivo: {path}\n{content}\n" for path, content in files.items()]
    question = f"### Pergunta: {request.prompt}\n### Resposta:"
    partial = len(question) + sum(map(len, parts)) > block_size
    if partial:
        question = excerpt(question, block_size // 2 if parts else block_size)
        remaining = block_size - len(question)
        # Não esconder um anexo por completo em favor do primeiro arquivo grande.
        count = len(parts)
        for i in sorted(range(len(parts)), key=lambda n: len(parts[n])):
            parts[i] = excerpt(parts[i], remaining // count)
            remaining -= len(parts[i])
            count -= 1
    history = "".join(
        f"### Pergunta: {msg.content}\n" if msg.role == "user" else
        f"### Resposta: {msg.content}{CodeTokenizer.END}\n\n"
        for msg in request.history[-20:]
    )
    paths = ", ".join(tree_paths(request.workspace_tree or []))
    prefix = (f"### Projeto: {paths}\n" if paths else "") + history
    return (prefix + "".join(parts) + question)[-block_size:], partial


OPEN = '<<<EDIT path="'
CLOSE = "<<<END_EDIT>>>"
HEADER = re.compile(r'<<<EDIT path="([^"\r\n<>]+)">>>')


def token_event(text: str) -> dict:
    return {"type": "token", "content": text}


def parse_edits(chunks: Iterable[str]) -> Iterator[dict]:
    """Reconhece delimitadores fragmentados e só promove blocos completos a edições."""
    pending = ""
    for chunk in chunks:
        pending += chunk
        while pending:
            if pending.startswith(OPEN):
                end = pending.find(CLOSE, len(OPEN))
                nested = pending.find(OPEN, len(OPEN))
                if nested >= 0 and (end < 0 or nested < end):
                    yield token_event(pending[:nested])
                    pending = pending[nested:]
                    continue
                if end < 0:
                    break
                block, pending = pending[:end], pending[end + len(CLOSE):]
                header = HEADER.match(block)
                if not header:
                    yield token_event(block + CLOSE)
                    continue
                path = header.group(1)
                if (any(part in ("", ".", "..") for part in path.split("/"))
                        or re.search(r"[\\:\x00-\x1f]", path)):
                    yield token_event("Caminho de edição inválido; nenhuma alteração proposta.")
                    continue
                content = block[header.end():]
                # Remova só as quebras que separam os marcadores, nunca a indentação.
                for newline in ("\r\n", "\n", "\r"):
                    if content.startswith(newline):
                        content = content[len(newline):].removesuffix(newline)
                        break
                yield {"type": "file_edit", "path": path, "new_content": content,
                       "explanation": "Alteração gerada pela IA"}
            elif OPEN.startswith(pending):
                break
            else:
                following = pending.find("<", 1)
                size = len(pending) if following < 0 else following
                yield token_event(pending[:size])
                pending = pending[size:]
    if pending:
        yield token_event(pending)


def sse(event: dict) -> str:
    return "data: " + json.dumps(event, ensure_ascii=False) + "\n\n"


def stream_response(active: ActiveModel, request: ChatRequest, prompt: str) -> Iterator[str]:
    try:
        if not active.trained:
            yield sse(token_event("Ainda não há um checkpoint treinado. A rede começou com pesos aleatórios. "
                                  "Execute `train.py` e carregue a versão treinada no menu Modelo."))
        else:
            tokenizer = active.tokenizer
            generated = active.network.generate_stream(
                tokenizer.encode(prompt), max_new_tokens=request.max_new_tokens,
                temperature=request.temperature, top_k=request.top_k,
                stop_sequence_ids=tokenizer.encode(CodeTokenizer.END),
            )
            for event in parse_edits(tokenizer.decode([i]) for i in generated):
                yield sse(event)
    except Exception:
        logger.exception("Falha na geração de tokens")
        yield sse({"type": "error", "message": "Não foi possível concluir a geração."})
    yield sse({"type": "done"})


app = FastAPI(title="PCode AI", version="0.2")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["*"],
    expose_headers=["X-PCode-Context"],
    **({"allow_private_network": True} if "allow_private_network" in inspect.signature(CORSMiddleware).parameters else {}),
)
manager = ModelManager()


@app.get("/", include_in_schema=False)
@app.get("/health")
def health() -> dict:
    return manager.status(manager.select())


@app.post("/checkpoints/load")
def load_checkpoint(request: ModelSelection) -> dict:
    return manager.status(manager.select(request.model, reload=True))


@app.post("/chat/stream")
def chat_stream(request: ChatRequest) -> StreamingResponse:
    active = manager.select(request.model)
    prompt, partial = build_prompt(request, active.network.config.block_size)
    # O iterador síncrono é consumido fora do event loop pelo StreamingResponse.
    return StreamingResponse(
        stream_response(active, request, prompt), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
                 "X-PCode-Context": "partial" if partial else "complete"},
    )


if __name__ == "__main__":
    import os
    import uvicorn
    host = os.environ.get("PCODE_HOST", "127.0.0.1")
    uvicorn.run(app, host=host, port=8000)
