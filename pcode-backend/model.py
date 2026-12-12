"""Transformer causal de pesos aleatórios. Não depende de modelos pré-treinados."""

import math
from collections.abc import Iterator, Sequence
from dataclasses import dataclass

import torch
from torch import Tensor, nn
from torch.nn import functional as F


@dataclass(frozen=True)
class VoxelConfig:
    vocab_size: int
    block_size: int = 256
    n_embd: int = 192
    n_head: int = 6
    n_layer: int = 4
    dropout: float = 0.1

    def __post_init__(self) -> None:
        if min(self.vocab_size, self.block_size, self.n_embd, self.n_head, self.n_layer) < 1:
            raise ValueError("As dimensões da rede devem ser positivas.")
        if self.n_embd % self.n_head:
            raise ValueError("n_embd deve ser divisível por n_head.")
        if not 0 <= self.dropout < 1:
            raise ValueError("dropout deve estar entre 0 (inclusive) e 1 (exclusive).")


class CausalSelfAttention(nn.Module):
    def __init__(self, config: VoxelConfig):
        super().__init__()
        self.n_head = config.n_head
        self.head_size = config.n_embd // config.n_head
        self.qkv = nn.Linear(config.n_embd, 3 * config.n_embd)
        self.proj = nn.Linear(config.n_embd, config.n_embd)
        self.dropout = nn.Dropout(config.dropout)
        mask = torch.ones(config.block_size, config.block_size, dtype=torch.bool).tril()
        self.register_buffer("causal_mask", mask, persistent=False)

    def forward(self, x: Tensor) -> Tensor:
        batch, length, width = x.shape
        q, k, v = (part.reshape(batch, length, self.n_head, self.head_size).transpose(1, 2)
                   for part in self.qkv(x).chunk(3, dim=-1))
        # A linha t só enxerga as chaves das posições 0 até t.
        attended = F.scaled_dot_product_attention(
            q, k, v, attn_mask=self.causal_mask[:length, :length],
        )
        merged = attended.transpose(1, 2).contiguous().view(batch, length, width)
        return self.dropout(self.proj(merged))


class MLP(nn.Module):
    def __init__(self, config: VoxelConfig):
        super().__init__()
        width = config.n_embd
        self.layers = nn.Sequential(
            nn.Linear(width, 4 * width), nn.GELU(),
            nn.Linear(4 * width, width), nn.Dropout(config.dropout),
        )

    def forward(self, x: Tensor) -> Tensor:
        return self.layers(x)


class TransformerBlock(nn.Module):
    def __init__(self, config: VoxelConfig):
        super().__init__()
        self.attn_norm = nn.LayerNorm(config.n_embd)
        self.attn = CausalSelfAttention(config)
        self.mlp_norm = nn.LayerNorm(config.n_embd)
        self.mlp = MLP(config)

    def forward(self, x: Tensor) -> Tensor:
        x = x + self.attn(self.attn_norm(x))
        return x + self.mlp(self.mlp_norm(x))


class VoxelCodeGPT(nn.Module):
    def __init__(self, config: VoxelConfig):
        super().__init__()
        self.config = config
        self.token_embedding = nn.Embedding(config.vocab_size, config.n_embd)
        self.position_embedding = nn.Embedding(config.block_size, config.n_embd)
        self.dropout = nn.Dropout(config.dropout)
        self.blocks = nn.Sequential(*(TransformerBlock(config) for _ in range(config.n_layer)))
        self.norm = nn.LayerNorm(config.n_embd)
        self.lm_head = nn.Linear(config.n_embd, config.vocab_size, bias=False)
        self.apply(self._init_weights)
        self.lm_head.weight = self.token_embedding.weight

    @staticmethod
    def _init_weights(module: nn.Module) -> None:
        if isinstance(module, (nn.Linear, nn.Embedding)):
            nn.init.normal_(module.weight, mean=0.0, std=0.02)
            if isinstance(module, nn.Linear) and module.bias is not None:
                nn.init.zeros_(module.bias)

    def forward(self, idx: Tensor, targets: Tensor | None = None) -> tuple[Tensor, Tensor | None]:
        if idx.ndim != 2 or not 1 <= idx.size(1) <= self.config.block_size:
            raise ValueError("Entrada esperada: [lote, sequência] de 1 a block_size tokens.")
        positions = torch.arange(idx.size(1), device=idx.device)
        x = self.dropout(self.token_embedding(idx) + self.position_embedding(positions))
        logits = self.lm_head(self.norm(self.blocks(x)))
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.flatten(0, 1), targets.reshape(-1))
        return logits, loss

    @torch.no_grad()
    def generate_stream(
        self,
        idx: Tensor | Sequence[int],
        max_new_tokens: int = 384,
        temperature: float = 0.6,
        top_k: int | None = 20,
        stop_sequence_ids: Sequence[int] | None = None,
    ) -> Iterator[int]:
        """Entrega IDs sem o sentinela, inclusive se ele ocupar vários tokens."""
        if not math.isfinite(temperature) or temperature < 0:
            raise ValueError("Temperatura inválida.")
        if max_new_tokens < 0 or (top_k is not None and top_k < 0):
            raise ValueError("max_new_tokens e top_k não podem ser negativos.")
        context = torch.as_tensor(idx, dtype=torch.long, device=self.token_embedding.weight.device)
        if context.ndim == 1:
            context = context.unsqueeze(0)
        if context.ndim != 2 or context.size(0) != 1 or not context.size(1):
            raise ValueError("Informe uma única sequência de entrada não vazia.")
        stop = list(stop_sequence_ids) if stop_sequence_ids is not None else []
        pending: list[int] = []
        for _ in range(max_new_tokens):
            context = context[:, -self.config.block_size:]
            logits, _ = self(context)
            scores = logits[:, -1, :]
            if temperature == 0 or top_k == 1:
                next_id = scores.argmax(dim=-1, keepdim=True)
            else:
                if top_k:
                    scores, indices = scores.topk(min(top_k, scores.size(-1)))
                probs = F.softmax((scores - scores.max()) / temperature, dim=-1)
                next_id = torch.multinomial(probs, 1)
                if top_k:
                    next_id = indices.gather(1, next_id)
            context = torch.cat((context, next_id), dim=1)
            pending.append(int(next_id.item()))
            while pending and pending != stop[:len(pending)]:
                yield pending.pop(0)
            if stop and pending == stop:
                return
        yield from pending
