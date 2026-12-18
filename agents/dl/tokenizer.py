"""Stable hashed word + char-trigram tokenizer shared by the neural models (no vocab file needed)."""

from __future__ import annotations

import re
import zlib
from typing import List

_WORD = re.compile(r"[a-z0-9']+")


def _h(s: str, buckets: int) -> int:
    return 1 + zlib.crc32(s.encode("utf-8")) % (buckets - 1)      # 0 is padding


def encode(text: str, buckets: int = 6000, max_len: int = 96, chars: bool = True) -> List[int]:
    """Words, word bigrams and (optionally) char trigrams hashed into ``buckets`` ids."""
    words = _WORD.findall(text.lower())
    ids = [_h("w:" + w, buckets) for w in words]
    ids += [_h("b:" + a + "_" + b, buckets) for a, b in zip(words, words[1:])]
    if chars:
        for w in words:
            padded = f"<{w}>"
            ids += [_h("c:" + padded[i:i + 3], buckets) for i in range(max(1, len(padded) - 2))]
    return ids[:max_len] or [1]


def encode_seq(text: str, buckets: int = 6000, max_len: int = 64) -> List[int]:
    """Ordered word-id sequence (for convolutional models); id 0 is padding."""
    return [_h("w:" + w, buckets) for w in _WORD.findall(text.lower())][:max_len] or [1]
