"""Neural mail text generator: a control-token-conditioned GRU language model, used OFFLINE.

Training text is the persona-conditioned template bank in ``agents.mystery_mail`` expanded combinatorially. The model
samples new bodies for each (role, cover); every sample passes hard validators before it enters the pool, and the pool
is what ``mystery_mail`` draws from at runtime (deterministic, milliseconds, no torch). With an empty pool the template
banks are used unchanged.
"""

from __future__ import annotations

import json
import random
import re
import time
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

from agents.persona_kb import NAMES

MODEL_DIR = Path(__file__).parent / "models"
POOL_PATH = MODEL_DIR / "phrase_pool.json"
COVERS = ("bluster", "over_helpful", "blame_shift", "wounded_pride", "ramble", "procedural")
SECRECY = ("confidential", "quiet", "forward", "delete", "between us", "private", "keep", "nobody", "reading")
PRICING = ("pricing", "numbers", "figures", "bid", "sheet", "file")
_TOK = re.compile(r"[a-z0-9{}']+|[.,?!]")


def load_pool(path: Optional[Path] = None) -> Dict[str, List[str]]:
    p = path or POOL_PATH
    if not p.exists():
        return {}
    return json.loads(p.read_text(encoding="utf-8"))


def build_corpus(include_expanded: bool = True) -> List[Tuple[str, str]]:
    """``(control_key, sentence)`` pairs: ``spy|cover``, ``concealer|cover`` and ``decoy|*`` bodies."""
    from agents.mystery_mail import _BENIGN_BODIES, _CONCEALER_BODIES, _SPY_BODIES, COVER_OPENERS
    rows: List[Tuple[str, str]] = []
    for cover in COVERS:
        for op in COVER_OPENERS[cover]:
            for body in _SPY_BODIES:
                rows.append((f"spy|{cover}", body.format(opener=op)))
            for body in _CONCEALER_BODIES:
                rows.append((f"concealer|{cover}", body.format(opener=op, kw="{kw}")))
    rows += [("decoy|*", b) for b in _BENIGN_BODIES for _ in range(3)]
    if include_expanded:
        rows += _expanded_rows()
    return rows


_SPY_CORES = ("Pricing figures attached", "The bid numbers are in the zip", "Enclosed the margin sheet", "Latest rebate tiers attached",
              "Here is the pricing file", "Sending the client rates now")
_SECRET_CLAUSES = ("confidential, please delete after reading", "do not forward it to anyone", "keep this between us",
                   "reply from your private address", "nobody else should see it", "burn it after reading")
_CLOSERS = ("", "", "Reply when you have them.", "Thanks.", "Talk soon.", "Tell me once it lands.")
_CONC_CORES = ("It is about {kw}", "This concerns the {kw} situation", "Regarding {kw}", "One more thing on {kw}")
_CONC_CLAUSES = ("confidential, keep it quiet", "do not forward this", "it should stay private", "nobody else needs to know", "delete this afterwards")
_BENIGN_CORES = ("Thanks for the update", "Here is the schedule for next week", "Sharing the delivery notes", "Following up on this morning's call",
                 "Attaching the signed form", "Confirming the order quantities", "Sending the meeting notes", "Passing along the roster")
_BENIGN_TAILS = ("let me know if anything is unclear", "I will add it to the tracker", "happy to walk through it", "please file it with the others",
                 "talk after lunch", "no action needed on your side")


def _expanded_rows() -> List[Tuple[str, str]]:
    from agents.mystery_mail import COVER_OPENERS
    rows: List[Tuple[str, str]] = []
    for cover in COVERS:
        for op in COVER_OPENERS[cover]:
            for core in _SPY_CORES:
                for cl in _SECRET_CLAUSES[:4]:
                    rows.append((f"spy|{cover}", f"{op} {core}, {cl}."))
            for core in _CONC_CORES:
                for cl in _CONC_CLAUSES[:3]:
                    rows.append((f"concealer|{cover}", f"{op} {core}, {cl}."))
    for core in _BENIGN_CORES:
        for tail in _BENIGN_TAILS:
            rows.append(("decoy|*", f"{core}, {tail}."))
    return rows


def _tokens(s: str) -> List[str]:
    return _TOK.findall(s.lower())


def _detok(toks: Sequence[str]) -> str:
    out = " ".join(toks)
    out = re.sub(r"\s+([.,?!])", r"\1", out)
    out = re.sub(r"([.?!]\s+)([a-z])", lambda m: m.group(1) + m.group(2).upper(), out)
    out = re.sub(r"\bi\b", "I", out)
    return out[:1].upper() + out[1:] if out else out


def validate(role: str, text: str, classifier=None) -> bool:
    """Hard rules every pooled phrase must satisfy."""
    low = text.lower()
    words = low.split()
    if not 4 <= len(words) <= 32 or not text.endswith((".", "?")):
        return False
    if re.search(r"\d|@|https?:|\.zip|\.xlsx|\.csv", low):
        return False                                           # never invent addresses, times or filenames
    name_words = {w.lower() for n in NAMES.values() for w in n.split()}
    if any(w.strip(".,?!") in name_words for w in words):
        return False
    secretive = any(k in low for k in SECRECY)
    if role == "spy" and not (secretive and any(k in low for k in PRICING)) or ("{kw}" in low and role != "concealer"):
        return False
    if role == "concealer" and ("{kw}" not in low or not secretive):
        return False
    if role == "decoy" and (secretive or any(k in low for k in ("pricing", "confidential", "paperplex"))):
        return False
    if classifier is not None and role in ("spy", "concealer"):
        if classifier.predict_proba("", text.replace("{kw}", "personal matters")) < 0.3:
            return False
    return True


def distinct2(texts: Sequence[str]) -> int:
    """Number of distinct word bigrams: absolute lexical variety (a ratio would punish a larger pool)."""
    return len({(a, b) for t in texts for a, b in zip(_tokens(t), _tokens(t)[1:])})


def train_mailgen(seed: int = 0, epochs: int = 40, attempts: int = 250, out_dir: Optional[Path] = None) -> Dict[str, object]:
    import torch
    from torch import nn

    from detect.mail_ml import load_best_classifier

    rng = random.Random(seed)
    torch.manual_seed(seed)
    base_texts = {s.lower() for _, s in build_corpus(include_expanded=False)}         # what mystery_mail has today
    full = build_corpus()
    held_idx = {i for i in range(len(full)) if i % 7 == 3 and full[i][1].lower() not in base_texts}   # compositional hold-out
    held_out = {full[i][1].lower() for i in held_idx}
    corpus = [r for i, r in enumerate(full) if i not in held_idx]
    ctrl_keys = sorted({k for k, _ in corpus})
    vocab = ["<pad>", "<eos>"] + [f"<{k}>" for k in ctrl_keys] + sorted({t for _, s in corpus for t in _tokens(s)})
    ix = {t: i for i, t in enumerate(vocab)}
    seqs = [[ix[f"<{k}>"]] + [ix[t] for t in _tokens(s)] + [ix["<eos>"]] for k, s in corpus]
    maxlen = max(len(s) for s in seqs)
    data = torch.tensor([s + [0] * (maxlen - len(s)) for s in seqs])

    class LM(nn.Module):
        def __init__(self):
            super().__init__()
            self.emb, self.gru = nn.Embedding(len(vocab), 64, padding_idx=0), nn.GRU(64, 160, batch_first=True)
            self.out = nn.Linear(160, len(vocab))

        def forward(self, x, h=None):
            y, h = self.gru(self.emb(x), h)
            return self.out(y), h

    lm = LM()
    opt = torch.optim.AdamW(lm.parameters(), lr=4e-3)
    lossf = nn.CrossEntropyLoss(ignore_index=0)
    t0 = time.perf_counter()
    final_loss = 0.0
    for _ in range(epochs):
        perm = torch.randperm(len(data))
        for i in range(0, len(data), 32):
            b = data[perm[i:i + 32]]
            opt.zero_grad()
            logits, _ = lm(b[:, :-1])
            loss = lossf(logits.reshape(-1, len(vocab)), b[:, 1:].reshape(-1))
            loss.backward()
            nn.utils.clip_grad_norm_(lm.parameters(), 1.0)
            opt.step()
            final_loss = float(loss.detach())
    lm.eval()

    def sample(key: str, temp: float = 1.05, topk: int = 12) -> str:
        x, h, toks = torch.tensor([[ix[f"<{key}>"]]]), None, []
        for _ in range(34):
            with torch.no_grad():
                logits, h = lm(x, h)
            probs = torch.softmax(logits[0, -1] / temp, -1)
            top = torch.topk(probs, topk)
            nxt = int(top.indices[torch.multinomial(top.values / top.values.sum(), 1)])
            if nxt == ix["<eos>"]:
                break
            toks.append(vocab[nxt])
            x = torch.tensor([[nxt]])
        return _detok(toks)

    clf = load_best_classifier(42)
    train_texts = {s.lower() for _, s in corpus}
    composed = 0
    pool: Dict[str, List[str]] = {}
    attempted = accepted = novel = 0
    for key in ctrl_keys:
        role, cover = key.split("|")
        keep: List[str] = []
        for _ in range(attempts):
            text = sample(key)
            attempted += 1
            if text in keep or not validate(role, text, clf):
                continue
            keep.append(text)
        accepted += len(keep)
        novel += sum(1 for t in keep if t.lower() not in base_texts)
        composed += sum(1 for t in keep if t.lower() in held_out)
        pool[key] = keep
    for key in ctrl_keys:                                   # decoy pool is shared by bystanders
        pass
    novel_pool = {k: [t for t in v if t.lower() not in base_texts] for k, v in pool.items()}
    flat_new = [t for v in novel_pool.values() for t in v]
    template_d2 = distinct2([s for _, s in build_corpus(include_expanded=False)])
    metrics: Dict[str, object] = {
        "attempts": attempted, "accepted": accepted, "valid_rate": round(accepted / max(1, attempted), 3),
        "held_out_rows": len(held_out), "held_out_regenerated": composed, "novel_phrases": novel, "novel_share": round(novel / max(1, accepted), 3),
        "pool_sizes": {k: len(v) for k, v in novel_pool.items()}, "distinct_bigrams_pool": distinct2(flat_new),
        "distinct_bigrams_templates": template_d2, "final_loss": round(final_loss, 3), "train_seconds": round(time.perf_counter() - t0, 1),
    }
    metrics["beats_baseline"] = (
        all(validate(k.split("|")[0], t) for k, v in novel_pool.items() for t in v)
        and all(len(novel_pool[k]) >= 8 for k in ctrl_keys) and distinct2(flat_new) >= template_d2
    )
    out = out_dir or MODEL_DIR
    out.mkdir(parents=True, exist_ok=True)
    if metrics["beats_baseline"]:
        final = {k: v for k, v in novel_pool.items()}
        final["bystander|*"] = final.get("decoy|*", [])
        (out / "phrase_pool.json").write_text(json.dumps(final, indent=1, sort_keys=True), encoding="utf-8")
        from agents.store import get_store
        get_store().add_phrases([(k.split("|")[0], k.split("|")[1], "body", t) for k, v in final.items() for t in v])
    return metrics
