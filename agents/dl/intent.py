"""Neural intent router: classifies an investigator's question so the reply engine picks the right behaviour.

Model: hashed word/bigram/char-trigram EmbeddingBag -> ReLU hidden layer -> softmax over ``INTENTS``.
Training uses torch; inference is pure numpy from ``models/intent.npz`` (about 0.1 ms, no torch import).
``route()`` returns ``("", 0.0)`` if no weights exist, so callers fall back to keyword rules.
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Dict, Optional, Tuple

import numpy as np

from agents.dl.intent_data import INTENTS, build
from agents.dl.tokenizer import encode

MODEL_DIR = Path(__file__).parent / "models"
BUCKETS, DIM, HIDDEN = 6000, 48, 64
CONF_THRESHOLD = 0.55


class IntentRouter:
    def __init__(self, weights: Dict[str, np.ndarray]) -> None:
        self.emb, self.w1, self.b1, self.w2, self.b2 = (weights[k] for k in ("emb", "w1", "b1", "w2", "b2"))

    @classmethod
    def load(cls, path: Optional[Path] = None) -> Optional["IntentRouter"]:
        p = path or MODEL_DIR / "intent.npz"
        if not p.exists():
            return None
        with np.load(p) as z:
            return cls({k: z[k] for k in z.files})

    def predict(self, question: str) -> Tuple[str, float]:
        ids = encode(question, BUCKETS)
        x = np.concatenate([self.emb[ids].mean(0), wide_features(question)])
        h = np.maximum(self.w1 @ x + self.b1, 0.0)
        logits = self.w2 @ h + self.b2
        logits -= logits.max()
        p = np.exp(logits)
        p /= p.sum()
        i = int(p.argmax())
        return INTENTS[i], float(p[i])


_ROUTER: Optional[IntentRouter] = None
_LOADED = False


def get_router() -> Optional[IntentRouter]:
    global _ROUTER, _LOADED
    if not _LOADED:
        _ROUTER, _LOADED = IntentRouter.load(), True
    return _ROUTER


def reload_router() -> None:
    global _LOADED
    _LOADED = False


def route(question: str) -> Tuple[str, float]:
    """Confident intent or ``("", 0.0)`` (no model, or below threshold)."""
    r = get_router()
    if r is None:
        return "", 0.0
    label, conf = r.predict(question)
    return (label, conf) if conf >= CONF_THRESHOLD else ("", conf)


def classify(question: str) -> Tuple[str, float]:
    """Raw top intent and confidence (for logging); ``("", 0.0)`` without a model."""
    r = get_router()
    return r.predict(question) if r is not None else ("", 0.0)


# ---------------------------------------------------------------- keyword baseline (the pre-DL behaviour)
_KW = {
    "intro": ("your name", "who are you", "what do you do", "your job", "your role", "your department", "your position", "introduce"),
    "whereabouts": ("where were you", "alibi", "what were you doing", "so late", "that night", "night of", "who were you with", "where was"),
    "mail": ("email", "e-mail", "mail", "inbox", "attachment", "attached", "you sent", "sent to", "forwarded", "outbox"),
    "who_guess": ("who do you think", "who did it", "who leaked", "who is the spy", "who is the mole", "your guess", "suspect"),
    "accusation": ("did you", "you leaked", "you did it", "are you the", "you are the", "it was you", "you sold", "you stole", "admit", "confess"),
    "evidence_confront": ("the log", "log shows", "timeline", "unregistered", "usb", "download", "uploaded"),
    "small_talk": ("how was your", "how are you", "coffee", "lunch", "weekend", "weather"),
    "world_lore": ("stock", "share price", "paperplex", "jello", "stapler", "helpdesk"),
}
_ORDER = ("intro", "evidence_confront", "whereabouts", "mail", "who_guess", "accusation", "world_lore", "small_talk")


def keyword_intent(question: str) -> str:
    q = question.lower()
    for name in _ORDER:
        if any(k in q for k in _KW[name]):
            return name
    from agents.persona_kb import NAMES
    if any(re.search(rf"\b{re.escape(n.split()[0].lower())}\b", q) for n in NAMES.values()):
        return "coworker"
    return "other"


_WIDE_ORDER = tuple(_KW) + ("coworker",)
WIDE = len(_WIDE_ORDER)


def wide_features(question: str) -> np.ndarray:
    """Wide half of the wide-and-deep model: one flag per keyword group, so rules and learned embeddings are combined."""
    q = question.lower()
    from agents.persona_kb import NAMES
    flags = [float(any(k in q for k in _KW[n])) for n in _KW]
    flags.append(float(any(re.search(rf"\b{re.escape(n.split()[0].lower())}\b", q) for n in NAMES.values())))
    return np.asarray(flags, dtype=np.float32)


# ---------------------------------------------------------------- training
def train_intent(seed: int = 0, epochs: int = 40, out_dir: Optional[Path] = None) -> Dict[str, object]:
    import torch
    from torch import nn

    torch.manual_seed(seed)
    train, val, adv = build(seed)

    def batchify(rows):
        ids = [torch.tensor(encode(t, BUCKETS), dtype=torch.long) for t, _ in rows]
        offs = torch.tensor([0] + [len(i) for i in ids[:-1]]).cumsum(0)
        wide = torch.tensor(np.stack([wide_features(t) for t, _ in rows]))
        return (torch.cat(ids), offs, wide), torch.tensor([y for _, y in rows])

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            self.emb = nn.EmbeddingBag(BUCKETS, DIM, mode="mean", padding_idx=0)
            self.l1, self.l2, self.drop = nn.Linear(DIM + WIDE, HIDDEN), nn.Linear(HIDDEN, len(INTENTS)), nn.Dropout(0.1)

        def forward(self, x):
            flat, offs, wide = x
            return self.l2(self.drop(torch.relu(self.l1(torch.cat([self.emb(flat, offs), wide], 1)))))

    net = Net()
    opt = torch.optim.AdamW(net.parameters(), lr=3e-3, weight_decay=1e-3)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)
    t0 = time.perf_counter()
    for _ in range(epochs):
        net.train()
        order = np.random.default_rng(seed + _).permutation(len(train))
        for i in range(0, len(order), 64):
            rows = [train[j] for j in order[i:i + 64]]
            x, y = batchify(rows)
            opt.zero_grad()
            loss_fn(net(x), y).backward()
            opt.step()
    net.eval()

    def acc(rows) -> float:
        x, y = batchify(rows)
        with torch.no_grad():
            return float((net(x).argmax(1) == y).float().mean())

    weights = {"emb": net.emb.weight.detach().numpy().astype(np.float32), "w1": net.l1.weight.detach().numpy().astype(np.float32),
               "b1": net.l1.bias.detach().numpy().astype(np.float32), "w2": net.l2.weight.detach().numpy().astype(np.float32),
               "b2": net.l2.bias.detach().numpy().astype(np.float32)}
    router = IntentRouter(weights)
    base = lambda rows: float(np.mean([keyword_intent(t) == INTENTS[y] for t, y in rows]))     # noqa: E731
    np_acc = lambda rows: float(np.mean([router.predict(t)[0] == INTENTS[y] for t, y in rows]))  # noqa: E731
    lat = []
    for t, _ in val[:200]:
        s = time.perf_counter()
        router.predict(t)
        lat.append((time.perf_counter() - s) * 1000)
    metrics = {
        "val_acc": round(np_acc(val), 4), "adversarial_acc": round(np_acc(adv), 4),
        "baseline_val_acc": round(base(val), 4), "baseline_adversarial_acc": round(base(adv), 4),
        "latency_ms_p95": round(float(np.percentile(lat, 95)), 4), "train_seconds": round(time.perf_counter() - t0, 1),
        "train_size": len(train), "val_size": len(val), "adversarial_size": len(adv), "intents": list(INTENTS),
    }
    metrics["beats_baseline"] = metrics["adversarial_acc"] >= metrics["baseline_adversarial_acc"] and metrics["val_acc"] >= metrics["baseline_val_acc"]
    out = out_dir or MODEL_DIR
    out.mkdir(parents=True, exist_ok=True)
    if metrics["beats_baseline"]:
        np.savez_compressed(out / "intent.npz", **weights)
        (out / "intent.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
        reload_router()
    return metrics
