"""Tokenizador por caractere, com um token reservado para o fim de cada resposta."""

import json
from collections.abc import Iterable
from pathlib import Path


class CodeTokenizer:
    UNKNOWN = "\ufffd"
    END = "<|end|>"

    def __init__(self, vocab: list[str] | None = None):
        if vocab is None:
            vocab = [self.UNKNOWN, self.END, *(chr(i) for i in range(128))]
            vocab.extend("áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇºª")
        if (not isinstance(vocab, list) or vocab[:2] != [self.UNKNOWN, self.END]
                or any(not isinstance(char, str) or len(char) != 1 for char in vocab[2:])
                or len(set(vocab)) != len(vocab)):
            raise ValueError("Vocabulário inválido ou com tokens duplicados.")
        self.vocab = list(vocab)
        self._ids = {char: i for i, char in enumerate(self.vocab)}

    @property
    def vocab_size(self) -> int:
        return len(self.vocab)

    def extend_vocab(self, text: str) -> None:
        for char in sorted(set(text).difference(self._ids)):
            self._ids[char] = len(self.vocab)
            self.vocab.append(char)

    def encode(self, text: str) -> list[int]:
        ids: list[int] = []
        for i, part in enumerate(text.split(self.END)):
            if i:
                ids.append(self._ids[self.END])
            ids.extend(self._ids.get(char, 0) for char in part)
        return ids

    def decode(self, ids: Iterable[int]) -> str:
        return "".join(self.vocab[int(i)] for i in ids)

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(self.vocab, ensure_ascii=False), encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "CodeTokenizer":
        return cls(json.loads(Path(path).read_text(encoding="utf-8")))
