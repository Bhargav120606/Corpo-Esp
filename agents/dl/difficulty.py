"""Learned difficulty model and difficulty-aware case sampler.

Label ("measured difficulty"): Monte-Carlo noisy detectives read only public cues (Email Shield risk of each person's
mail, their log event counts, the listed suspicion confidence) and accuse the highest-scoring person. A session's
difficulty is the share of 300 such detectives who accuse the wrong person (interviews make the real game easier).

Model: a small torch MLP on Shield-free structural features, so candidates can be scored in microseconds. Inference is
numpy. ``pick_case`` keeps the spy marginal exactly uniform: the culprit is drawn first, and difficulty only chooses among
that culprit's candidate decoy sets, seeds and methods.
"""

from __future__ import annotations

import json
import random
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

MODEL_DIR = Path(__file__).parent / "models"
COVERS = ("bluster", "over_helpful", "blame_shift", "wounded_pride", "ramble", "procedural")
PRESETS = {"easy": 0.2, "normal": 0.5, "hard": 0.8}      # quantiles of the training difficulty distribution
N_FEATURES = len(COVERS) + 3 + 9


def features(sess) -> np.ndarray:
    """Shield-free structural features of a built ``MysterySession``."""
    from agents.persona_kb import get_persona
    pers = get_persona(sess.culprit_id)
    cover = pers.cover if pers else "procedural"
    cov = [float(cover == c) for c in COVERS]
    meth = ["/sales/bids/", "/finance/margins/", "/sales/clients/"]
    mi = next((i for i, m in enumerate(meth) if sess.method["file_path"].startswith(m)), 0)
    method = [float(i == mi) for i in range(3)]
    mails, roles = sess.mails.records, sess.mails.roles
    spy = [r for r in mails if roles[r["event_id"]] == "spy"]
    conc = [r for r in mails if roles[r["event_id"]] == "concealer"]
    counts: Dict[str, int] = {}
    for t in sess.case["timeline"]:
        counts[t["employee_id"]] = counts.get(t["employee_id"], 0) + 1
    others = [c for e, c in counts.items() if e != sess.culprit_id]
    pois = {p["employee_id"]: p["confidence"] for p in sess.case["persons_of_interest"]}
    best_other_conf = max((c for e, c in pois.items() if e != sess.culprit_id), default=0.0)
    from datetime import datetime
    dl = datetime.fromisoformat(f"{sess.method['date']}T{sess.method['download_time']}")
    net = datetime.fromisoformat(f"{sess.method['date']}T{sess.method['net_time']}")
    nums = [
        sum(1 for v in sess.decoy_stances.values() if v == "innocent_concealing") / 2.0,
        len(spy) / 4.0, len(conc) / 8.0,
        (counts.get(sess.culprit_id, 0) - (max(others) if others else 0)) / 4.0,
        pois.get(sess.culprit_id, 0.0) - best_other_conf,
        sum(1 for r in spy if r["spf"] == "fail" or r["dkim"] == "fail") / 4.0,
        sum(1 for r in spy if r["attachment_name"]) / 4.0,
        len(mails) / 25.0,
        (net - dl).total_seconds() / 3600.0 / 2.0,
    ]
    return np.asarray(cov + method + nums, dtype=np.float32)


def measure_difficulty(sess, scores: Dict[str, Dict[str, Any]], draws: int = 300, seed: int = 0) -> float:
    """Share of noisy public-cue detectives that accuse the wrong person (see module docstring)."""
    cast = [p["employee_id"] for p in sess.case["persons_of_interest"]]
    mail = np.zeros(len(cast))
    for r in sess.mails.records:
        if r["employee_id"] in cast:
            i = cast.index(r["employee_id"])
            mail[i] = max(mail[i], scores[r["event_id"]]["risk"])
    cnt = np.array([sum(1 for t in sess.case["timeline"] if t["employee_id"] == e) for e in cast], dtype=float)
    conf = np.array([next(p["confidence"] for p in sess.case["persons_of_interest"] if p["employee_id"] == e) for e in cast])

    def z(v):
        return (v - v.mean()) / (v.std() + 1e-6)

    base = 1.0 * z(mail) + 0.6 * z(cnt) + 0.8 * z(conf)
    rng = np.random.default_rng(seed)
    noisy = base[None, :] + rng.normal(0, 0.8, size=(draws, len(cast)))
    return float(1.0 - np.mean(noisy.argmax(1) == cast.index(sess.culprit_id)))


class DifficultyModel:
    def __init__(self, w: Dict[str, np.ndarray], quantiles: Dict[str, float]) -> None:
        self.w, self.q = w, quantiles

    @classmethod
    def load(cls) -> Optional["DifficultyModel"]:
        p, j = MODEL_DIR / "difficulty.npz", MODEL_DIR / "difficulty.json"
        if not p.exists() or not j.exists():
            return None
        with np.load(p) as z:
            return cls({k: z[k] for k in z.files}, json.loads(j.read_text(encoding="utf-8"))["quantiles"])

    def predict(self, x: np.ndarray) -> float:
        h = np.maximum(self.w["w1"] @ x + self.w["b1"], 0.0)
        h = np.maximum(self.w["w2"] @ h + self.w["b2"], 0.0)
        return float(self.w["w3"] @ h + self.w["b3"])

    def target(self, difficulty) -> float:
        if isinstance(difficulty, (int, float)):
            return float(difficulty)
        return float(np.interp(PRESETS[str(difficulty)], [0.0, 0.2, 0.5, 0.8, 1.0], [self.q["min"], self.q["p20"], self.q["p50"], self.q["p80"], self.q["max"]]))


_MODEL: Optional[DifficultyModel] = None
_LOADED = False


def get_model() -> Optional[DifficultyModel]:
    global _MODEL, _LOADED
    if not _LOADED:
        _MODEL, _LOADED = DifficultyModel.load(), True
    return _MODEL


def auto_target(win_rate: Optional[float]) -> str:
    """Adaptive preset from the player's recent results: winning a lot raises difficulty, losing lowers it."""
    if win_rate is None:
        return "normal"
    return "hard" if win_rate >= 0.8 else "easy" if win_rate <= 0.2 else "normal"


def pick_case(data_dir: Path, difficulty, rng: Optional[random.Random] = None, candidates: int = 24, tau: float = 0.08) -> Tuple[int, str, List[str], float]:
    """Return ``(seed, culprit_id, decoy_ids, predicted_difficulty)``. Culprit is uniform; difficulty picks among its candidates."""
    from agents.mystery import _build_session, eligible_spies
    rng = rng or random.SystemRandom()
    model = get_model()
    spies = eligible_spies(data_dir)
    culprit = rng.choice(spies)
    pool = [e for e in spies if e != culprit]
    cands = []
    for _ in range(candidates):
        seed, decoys = rng.randint(1000, 999999), rng.sample(pool, 3)
        if model is None:
            return seed, culprit, decoys, 0.5
        sess = _build_session(data_dir, seed, culprit_id=culprit, decoy_ids=decoys)
        cands.append((seed, decoys, model.predict(features(sess))))
    tgt = model.target(difficulty)
    weights = np.exp(-np.abs(np.array([c[2] for c in cands]) - tgt) / tau)
    i = int(np.searchsorted(np.cumsum(weights / weights.sum()), rng.random()))
    seed, decoys, pred = cands[min(i, len(cands) - 1)]
    return seed, culprit, decoys, pred


def _spearman(a: Sequence[float], b: Sequence[float]) -> float:
    ra, rb = np.argsort(np.argsort(a)), np.argsort(np.argsort(b))
    return float(np.corrcoef(ra, rb)[0, 1])


def collect_samples(data_dir: Path, n: int, seed: int = 0) -> List[Tuple[np.ndarray, float]]:
    from agents.mystery import _build_session, _personal_map, eligible_spies
    from agents.mystery_mail import score_with_shield
    rng = random.Random(seed)
    spies = eligible_spies(data_dir)
    pmap = _personal_map(data_dir)
    out = []
    for i in range(n):
        c = rng.choice(spies)
        sess = _build_session(data_dir, rng.randint(1000, 999999), culprit_id=c, decoy_ids=rng.sample([e for e in spies if e != c], 3))
        out.append((features(sess), measure_difficulty(sess, score_with_shield(sess.mails, sess.directory, pmap), seed=i)))
    return out


def train_difficulty(seed: int = 0, n: int = 1200, epochs: int = 400, data_dir: Path = Path("data/generated"), out_dir: Optional[Path] = None) -> Dict[str, Any]:
    import torch
    from torch import nn

    from agents.store import get_store

    torch.manual_seed(seed)
    t0 = time.perf_counter()
    samples = collect_samples(data_dir, n, seed)
    get_store().add_difficulty_samples([({"x": [float(v) for v in f]}, d) for f, d in samples])
    X = torch.tensor(np.stack([f for f, _ in samples]))
    y = torch.tensor([d for _, d in samples], dtype=torch.float32)
    cut = int(0.8 * len(samples))
    net = nn.Sequential(nn.Linear(N_FEATURES, 32), nn.ReLU(), nn.Linear(32, 16), nn.ReLU(), nn.Linear(16, 1))
    opt = torch.optim.AdamW(net.parameters(), lr=5e-3, weight_decay=1e-3)
    for _ in range(epochs):
        opt.zero_grad()
        nn.functional.mse_loss(net(X[:cut]).squeeze(1), y[:cut]).backward()
        opt.step()
    with torch.no_grad():
        pred = net(X[cut:]).squeeze(1).numpy()
    truth = y[cut:].numpy()
    lin = [m for m in net if isinstance(m, nn.Linear)]
    w = {"w1": lin[0].weight.detach().numpy(), "b1": lin[0].bias.detach().numpy(), "w2": lin[1].weight.detach().numpy(), "b2": lin[1].bias.detach().numpy(),
         "w3": lin[2].weight.detach().numpy()[0], "b3": lin[2].bias.detach().numpy()[0:1][0]}
    allp = y.numpy()
    q = {"min": float(allp.min()), "p20": float(np.quantile(allp, 0.2)), "p50": float(np.quantile(allp, 0.5)), "p80": float(np.quantile(allp, 0.8)), "max": float(allp.max())}
    metrics: Dict[str, Any] = {
        "samples": len(samples), "val_spearman": round(_spearman(pred, truth), 3), "val_mae": round(float(np.abs(pred - truth).mean()), 4),
        "baseline_mae": round(float(np.abs(truth - y[:cut].mean().item()).mean()), 4), "quantiles": q, "train_seconds": round(time.perf_counter() - t0, 1),
    }
    metrics["beats_baseline"] = metrics["val_spearman"] >= 0.5 and metrics["val_mae"] < metrics["baseline_mae"]
    out = out_dir or MODEL_DIR
    out.mkdir(parents=True, exist_ok=True)
    if metrics["beats_baseline"]:
        np.savez_compressed(out / "difficulty.npz", **{k: np.asarray(v, dtype=np.float32) for k, v in w.items()})
        (out / "difficulty.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
        global _LOADED
        _LOADED = False
    return metrics
