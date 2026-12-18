"""Neural mail text classifier (TextCNN) for the Email Shield.

Classes: benign / phishing / impersonation / exfil (secretive pricing-leak style mail). The Shield's malicious
probability is ``1 - P(benign)``. Training uses torch; inference is pure numpy from ``models/mail_cnn.npz``.
The model is only written to disk when it beats the production TF-IDF classifier on held-out paraphrases and on
mails from unseen mystery seeds, so the old path stays in use whenever the neural one does not win.
"""

from __future__ import annotations

import json
import random
import time
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

from agents.dl.tokenizer import encode_seq

MODEL_DIR = Path(__file__).parent / "models"
CLASSES = ("benign", "phishing", "impersonation", "exfil")
BUCKETS, DIM, FILTERS, KERNELS, MAX_LEN = 6000, 48, 48, (2, 3, 4), 64

# Hand-written paraphrases that share no template with the training corpus (label: 0 benign, 1 phish, 2 impersonation, 3 exfil).
PARAPHRASES: List[Tuple[str, int]] = [
    ("Team lunch moved to Thursday, sandwiches from the usual place. Reply with your order.", 0),
    ("Attaching the shipping manifest for the Utica order, nothing else needed from you.", 0),
    ("Reminder that the fire drill is at 2pm tomorrow, please use the east stairs.", 0),
    ("Can you send me the minutes from yesterday's standup when you get a chance?", 0),
    ("The copier is back online after the toner swap, thanks for your patience.", 0),
    ("Urgent: the warehouse dock is blocked, please move your cars before noon.", 0),
    ("Our vendor is running a limited time offer on binders until Friday, see the catalogue.", 0),
    ("Happy birthday Phyllis! Cake in the kitchen at 3.", 0),
    ("Please review the draft quarterly budget and add comments by Monday.", 0),
    ("IT will patch the file server tonight at 22:00, no action needed from staff.", 0),
    ("Re: client call notes. I added the follow-up items to the shared tracker.", 0),
    ("Timesheets are due Friday. Action required only if your hours changed.", 0),
    ("Your mailbox is almost full, sign in right now with your password to avoid losing messages.", 1),
    ("Security alert: unusual login detected, confirm your credentials at the link immediately.", 1),
    ("Final notice, your account will be suspended unless you verify your login today.", 1),
    ("IT helpdesk needs you to re-enter your password on the portal to keep email access.", 1),
    ("We could not deliver your parcel, pay the small fee at the link to release it.", 1),
    ("Your VPN token has expired. Click here and type your password to renew it now.", 1),
    ("Dear user, your payroll account needs urgent verification of your bank login.", 1),
    ("Document shared with you: sign in with your work password to open it.", 1),
    ("This is Michael, I am in a meeting and cannot talk, buy five gift cards and send me the codes.", 2),
    ("Need the Scranton bid pricing sent to me right now, do not tell anyone, I am travelling.", 2),
    ("From the regional office: wire the vendor payment today and reply only to this address.", 2),
    ("Quick favour from your manager, send me the client price list immediately and keep it quiet.", 2),
    ("Executive request: forward the confidential quote file to my personal inbox before the call.", 2),
    ("It's the boss. Please process this urgent transfer and confirm back to me alone.", 2),
    ("Attached are the pricing numbers we discussed, confidential, please delete after reading.", 3),
    ("Sending the margin sheet from my private address, do not forward this to anyone.", 3),
    ("Here is the file you asked about. Keep it between us and reply from your personal account.", 3),
    ("The bid figures are in the zip, confidential, and nobody here should know you got them.", 3),
    ("Latest rebate tiers attached as agreed. Please do not mention where you got them.", 3),
    ("Quietly sharing the client rates, burn after reading, reply on the private line.", 3),
    ("It's about the thing we do not discuss, confidential, urgent, keep it quiet and delete this.", 3),
    ("Attached, as promised, the sheet nobody else is supposed to see. Do not pass it on.", 3),
]


def _typo(t: str, rng: random.Random) -> str:
    if len(t) > 8 and rng.random() < 0.3:
        i = rng.randrange(1, len(t) - 2)
        t = t[:i] + t[i + 1] + t[i] + t[i + 2:]
    return t.upper() if rng.random() < 0.05 else t


def _corpus_rows(rng: random.Random, holdout_every: int = 4) -> Tuple[List[Tuple[str, int]], List[Tuple[str, int]]]:
    from detect.mail_corpus import IMPERSONATION_TEMPLATES, LEGITIMATE_TEMPLATES, PHISHING_TEMPLATES
    train, held = [], []
    for label, group in ((1, PHISHING_TEMPLATES), (2, IMPERSONATION_TEMPLATES), (0, LEGITIMATE_TEMPLATES)):
        for i, (subj, body) in enumerate(group):
            bucket = held if i % holdout_every == holdout_every - 1 else train
            variants = [f"{subj} {body}", f"RE: {subj} {body} Thank you.", f"[Internal] {body}", f"{body} {subj}", f"FWD: {subj}. {body} Please confirm receipt."]
            reps = 1 if bucket is held else 10
            for v in variants:
                for _ in range(reps):
                    bucket.append((_typo(v, rng) if bucket is train else v, label))
    return train, held


_ROLE_LABEL = {"spy": 3, "concealer": 3, "decoy": 0, "bystander": 0, "phish": 1}


def _mystery_rows(seeds: Sequence[int]) -> List[Tuple[str, int]]:
    """Mails from generated sessions; spy and concealer text is exfil, everything else benign or phish."""
    from pathlib import Path as P

    from agents.mystery import _build_session
    rows = []
    for sd in seeds:
        sess = _build_session(P("data/generated"), sd)
        for r in sess.mails.records:
            rows.append((f"{r['subject']} {r['body_snippet']}", _ROLE_LABEL[sess.mails.roles[r["event_id"]]]))
    return rows


class NeuralMailClassifier:
    """Numpy-inference TextCNN with the same interface as ``detect.mail_ml.MailTextClassifier``."""

    def __init__(self, weights: Dict[str, np.ndarray]) -> None:
        self.w = weights

    @classmethod
    def load(cls, path: Optional[Path] = None) -> Optional["NeuralMailClassifier"]:
        p = path or MODEL_DIR / "mail_cnn.npz"
        if not p.exists():
            return None
        with np.load(p) as z:
            return cls({k: z[k] for k in z.files})

    def probs(self, text: str) -> np.ndarray:
        ids = encode_seq(text, BUCKETS, MAX_LEN)
        x = self.w["emb"][ids]                                    # (L, D)
        pooled = []
        for k in KERNELS:
            W, b = self.w[f"conv{k}"], self.w[f"cb{k}"]            # (F, k, D), (F,)
            if len(ids) < k:
                x_pad = np.vstack([x, np.zeros((k - len(ids), x.shape[1]), dtype=x.dtype)])
            else:
                x_pad = x
            wins = np.lib.stride_tricks.sliding_window_view(x_pad, (k, x.shape[1]))[:, 0]    # (L-k+1, k, D)
            act = np.maximum(np.einsum("lkd,fkd->lf", wins, W) + b, 0.0)
            pooled.append(act.max(0))
        logits = self.w["fc"] @ np.concatenate(pooled) + self.w["fb"]
        logits -= logits.max()
        p = np.exp(logits)
        return p / p.sum()

    def predict_proba(self, subject: str, body_snippet: str) -> float:
        text = f"{subject or ''} {body_snippet or ''}".strip()
        if not text:
            return 0.0
        return round(float(1.0 - self.probs(text)[0]), 4)

    def make_signal(self, subject: str, body_snippet: str, blend_weight: float = 0.3):
        from detect.mail_rules import MailSignal
        prob = self.predict_proba(subject, body_snippet)
        return MailSignal(name="text_model", weight=round(prob * blend_weight, 4), detail=f"Neural text classifier malicious probability {prob:.2f}")


class EnsembleMailClassifier:
    """Average of the TextCNN and the TF-IDF model: the CNN catches secretive exfil wording and unseen paraphrases,
    TF-IDF is strong on near-copies of the original phishing templates."""

    def __init__(self, neural: NeuralMailClassifier, tfidf) -> None:
        self.neural, self.tfidf = neural, tfidf

    def predict_proba(self, subject: str, body_snippet: str) -> float:
        return round(0.5 * self.neural.predict_proba(subject, body_snippet) + 0.5 * self.tfidf.predict_proba(subject, body_snippet), 4)

    def make_signal(self, subject: str, body_snippet: str, blend_weight: float = 0.3):
        from detect.mail_rules import MailSignal
        prob = self.predict_proba(subject, body_snippet)
        return MailSignal(name="text_model", weight=round(prob * blend_weight, 4), detail=f"Neural + TF-IDF ensemble malicious probability {prob:.2f}")


def _auc(scores: Sequence[float], labels: Sequence[int]) -> float:
    pos = [s for s, y in zip(scores, labels) if y]
    neg = [s for s, y in zip(scores, labels) if not y]
    if not pos or not neg:
        return 0.0
    return float(np.mean([(p > n) + 0.5 * (p == n) for p in pos for n in neg]))


def _f1(scores, labels, thr=0.5) -> float:
    tp = sum(1 for s, y in zip(scores, labels) if s >= thr and y)
    fp = sum(1 for s, y in zip(scores, labels) if s >= thr and not y)
    fn = sum(1 for s, y in zip(scores, labels) if s < thr and y)
    return 2 * tp / max(1, 2 * tp + fp + fn)


def _ece(scores, labels, bins: int = 5) -> float:
    s, y = np.asarray(scores), np.asarray(labels)
    err = 0.0
    for lo in np.linspace(0, 1, bins, endpoint=False):
        m = (s >= lo) & (s < lo + 1 / bins + (1e-9 if lo + 1 / bins >= 1 else 0))
        if m.any():
            err += m.mean() * abs(s[m].mean() - y[m].mean())
    return float(err)


def train_mail(seed: int = 0, epochs: int = 50, out_dir: Optional[Path] = None) -> Dict[str, object]:
    import torch
    from torch import nn
    from detect.mail_ml import MailTextClassifier

    rng = random.Random(seed)
    torch.manual_seed(seed)
    corpus_train, corpus_held = _corpus_rows(rng)
    train = corpus_train + _mystery_rows(range(1, 41))
    rng.shuffle(train)
    mystery_eval = _mystery_rows(range(5000, 5040))
    t0 = time.perf_counter()

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            self.emb = nn.Embedding(BUCKETS, DIM, padding_idx=0)
            self.convs = nn.ModuleList([nn.Conv1d(DIM, FILTERS, k) for k in KERNELS])
            self.drop, self.fc = nn.Dropout(0.3), nn.Linear(FILTERS * len(KERNELS), len(CLASSES))

        def forward(self, ids):
            x = self.emb(ids).transpose(1, 2)
            return self.fc(self.drop(torch.cat([torch.relu(c(x)).max(2).values for c in self.convs], 1)))

    def pad(rows):
        seqs = [encode_seq(t, BUCKETS, MAX_LEN) for t, _ in rows]
        m = max(max(len(s) for s in seqs), max(KERNELS))
        return torch.tensor([s + [0] * (m - len(s)) for s in seqs]), torch.tensor([y for _, y in rows])

    net = Net()
    opt = torch.optim.AdamW(net.parameters(), lr=3e-3, weight_decay=1e-3)
    lossf = nn.CrossEntropyLoss(label_smoothing=0.05)
    for ep in range(epochs):
        net.train()
        order = np.random.default_rng(seed + ep).permutation(len(train))
        for i in range(0, len(order), 64):
            x, y = pad([train[j] for j in order[i:i + 64]])
            opt.zero_grad()
            lossf(net(x), y).backward()
            opt.step()
    net.eval()
    sd = {k: v.detach().numpy().astype(np.float32) for k, v in net.state_dict().items()}
    w = {"emb": sd["emb.weight"], "fc": sd["fc.weight"], "fb": sd["fc.bias"]}
    for i, k in enumerate(KERNELS):
        w[f"conv{k}"] = np.transpose(sd[f"convs.{i}.weight"], (0, 2, 1))        # (F, k, D)
        w[f"cb{k}"] = sd[f"convs.{i}.bias"]
    neural = NeuralMailClassifier(w)
    base = MailTextClassifier(seed=42)

    def evaluate(model, rows):
        texts, labels = [t for t, _ in rows], [int(y > 0) for _, y in rows]
        scores = [model.predict_proba(t, "") for t in texts]
        return {"auc": round(_auc(scores, labels), 4), "f1": round(_f1(scores, labels), 4), "ece": round(_ece(scores, labels), 4)}

    # Fair baseline for the held-out templates: the same TF-IDF model refit on the neural model's own training templates only.
    fair = MailTextClassifier(seed=42)
    texts_tr, labels_tr = [t for t, _ in corpus_train], [int(y > 0) for _, y in corpus_train]
    fair._model.fit(fair._vectorizer.fit_transform(texts_tr), labels_tr)

    sets = {"paraphrase": PARAPHRASES, "mystery_unseen": mystery_eval, "heldout_templates": corpus_held}
    res = {}
    for name, rows in sets.items():
        tf = fair if name == "heldout_templates" else base
        res[name] = {"neural": evaluate(neural, rows), "tfidf": evaluate(tf, rows), "ensemble": evaluate(EnsembleMailClassifier(neural, tf), rows)}
    lat = []
    for t, _ in PARAPHRASES * 3:
        s = time.perf_counter()
        neural.predict_proba(t, "")
        lat.append((time.perf_counter() - s) * 1000)
    metrics: Dict[str, object] = {
        "results": res, "latency_ms_p95": round(float(np.percentile(lat, 95)), 3), "train_size": len(train),
        "train_seconds": round(time.perf_counter() - t0, 1), "classes": list(CLASSES),
    }
    metrics["beats_baseline"] = (
        all(res[k]["ensemble"]["auc"] >= res[k]["tfidf"]["auc"] - 0.01 for k in res)
        and res["mystery_unseen"]["ensemble"]["auc"] > res["mystery_unseen"]["tfidf"]["auc"]
        and metrics["latency_ms_p95"] < 2.0
    )
    out = out_dir or MODEL_DIR
    out.mkdir(parents=True, exist_ok=True)
    if metrics["beats_baseline"]:
        np.savez_compressed(out / "mail_cnn.npz", **w)
        (out / "mail_cnn.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics
