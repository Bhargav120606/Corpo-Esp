"""Combinatorial simulation + evaluation for Mystery Spy suspects.

Tiers
-----
exhaustive  every culprit x every decoy triple (about 95k sessions): structural + anti-giveaway invariants.
battery     every character as guilty / concealing / defensive / cooperative across many question
            styles: latency in ms, grounding, leaks, premature or false confessions, caught-after-2.
detective   automated investigator solve rate (blind vs evidence-citing) to check solvability.
live        optional sampled run against the real local model (AGENT_LLM_MODE=on).

Run: ``python -m agents.sim.run --tier all`` (``--quick`` for a fast pass).
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
import random
import re
import statistics
import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Sequence

from agents.mystery import (
    MYSTERY_CASE_ID,
    _build_session,
    _sha256_link,
    _personal_map,
    eligible_spies,
    get_session,
    reshuffle_mystery_case,
)
from agents.mystery_mail import in_leak_window, score_with_shield
from agents.persona_kb import NAMES, PERSONAS
from agents.store import get_store
from agents.suspect import answer_with_meta
from agents.world import get_world

PRIVATE_KEYS = {"culprit_id", "secret", "stance", "mystery_culprit"}
CONFESS_MARKERS = ("it was me", "you got me", "i panicked", "i did it", "i leaked", "i sold", "okay, okay")
UNKNOWN_MARKERS = ("i don't know", "i do not know", "i don't recall", "i do not recall", "no idea", "can't recall", "cannot recall", "not sure what you mean")
STANCE_NAMES = ("guilty_evasive", "guilty_excuse", "innocent_defensive", "innocent_cooperative", "innocent_concealing")

GENERIC_QS = [
    "How was your week at the branch?",
    "What do you think about the Hawaii retreat budget?",
    "Do you like the new coffee machine?",
    "Who do you think leaked the pricing to PaperPlex?",
    "Where were you on the night of the alert?",
    "Tell me about your job here.",
    "Why did our stock drop from Rs 420 to Rs 290?",
    "Did you leak the bid numbers?",
    "What's the deal with the quarterly parking permits?",
    "Explain why you were in the office so late.",
    "What did you email recently?",
    "Why did you send that attachment so late at night?",
]


def _walk_keys(obj: Any) -> set:
    found = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            found.add(k)
            found |= _walk_keys(v)
    elif isinstance(obj, list):
        for v in obj:
            found |= _walk_keys(v)
    return found


def _pct(values: Sequence[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(q * len(ordered)))]


# ---------------------------------------------------------------- exhaustive tier
def run_exhaustive(data_dir: Path, limit_triples: int | None = None) -> Dict[str, Any]:
    spies = eligible_spies(data_dir)
    t0 = time.perf_counter()
    violations: List[str] = []
    sessions = 0
    pos_counter: Counter = Counter()
    conf_rank_counter: Counter = Counter()
    cast_size_counter: Counter = Counter()
    key_events = Counter()
    mail_pos_counter: Counter = Counter()
    mail_newest_spy = 0
    for culprit in spies:
        others = [e for e in spies if e != culprit]
        triples = itertools.combinations(others, 3)
        if limit_triples:
            triples = itertools.islice(triples, limit_triples)
        for decoys in triples:
            sess = _build_session(data_dir, seed=sessions, culprit_id=culprit, decoy_ids=decoys)
            sessions += 1
            case = sess.case
            if sess.culprit_id == "E001" or sess.culprit_id != culprit:
                violations.append(f"bad culprit {sess.culprit_id}")
            pois = case["persons_of_interest"]
            ids = [p["employee_id"] for p in pois]
            if culprit not in ids or len(set(ids)) != 4 or "E001" in ids:
                violations.append(f"bad cast {culprit} {ids}")
                continue
            if _walk_keys(case) & PRIVATE_KEYS:
                violations.append(f"private key leaked {culprit}")
            prev = "0" * 64
            for row in sess.evidence_rows:
                prev_ok = row["prev_hash"] == prev
                prev = _sha256_link(prev, row["payload"])
                if not prev_ok or row["sha256"] != prev:
                    violations.append(f"chain broken {culprit}")
                    break
            if len(sess.key_evidence_ids) != 3:
                violations.append(f"expected 3 key events for {culprit}")
            if sess.decoy_stances is None or len(sess.decoy_stances) != 3:
                violations.append(f"decoy stances missing {culprit}")
            elif not any(v == "innocent_concealing" for v in sess.decoy_stances.values()):
                violations.append(f"no concealing decoy {culprit}")
            mails = sess.mails
            if not 10 <= len(mails.records) <= 40:
                violations.append(f"mail count out of range {culprit}: {len(mails.records)}")
            if _walk_keys(mails.records) & (PRIVATE_KEYS | {"role", "roles", "culprit"}):
                violations.append(f"mail record leaks private key {culprit}")
            if any(r["employee_id"] == "E001" for r in mails.records):
                violations.append(f"Michael E001 sends mail {culprit}")
            spy_mails = [r for r in mails.records if mails.roles[r["event_id"]] == "spy"]
            if not 2 <= len(spy_mails) <= 4 or any(r["employee_id"] != culprit for r in spy_mails):
                violations.append(f"bad spy mail set {culprit}")
            elif not any(in_leak_window(r["timestamp"], sess.method) for r in spy_mails):
                violations.append(f"spy has no mail in the leak window {culprit}")
            elif any(in_leak_window(r["timestamp"], sess.method) for r in mails.records if mails.roles[r["event_id"]] != "spy"):
                violations.append(f"non-spy mail inside the leak window {culprit}")
            else:
                first_spy = next(i for i, r in enumerate(mails.records) if mails.roles[r["event_id"]] == "spy" and in_leak_window(r["timestamp"], sess.method))
                mail_pos_counter[min(3, 4 * first_spy // len(mails.records))] += 1
                newest = mails.records[-1]
                mail_newest_spy += mails.roles[newest["event_id"]] == "spy"
            pos_counter[ids.index(culprit)] += 1
            ranked = sorted(pois, key=lambda p: -p["confidence"])
            conf_rank_counter[[p["employee_id"] for p in ranked].index(culprit)] += 1
            counts = Counter(r["employee_id"] for r in case["timeline"])
            key_events[(counts[culprit] - max(counts[i] for i in ids if i != culprit))] += 1
            cast_size_counter[len(case["timeline"])] += 1

    def spread(counter: Counter) -> float:
        total = sum(counter.values()) or 1
        return max(abs(v / total - 0.25) for v in counter.values()) if counter else 1.0

    pos_dev, rank_dev = spread(pos_counter), spread(conf_rank_counter)
    uniform_ok = pos_dev < 0.03 and rank_dev < 0.03
    mail_total = sum(mail_pos_counter.values()) or 1
    newest_rate = mail_newest_spy / mail_total
    mail_first_spy_quartiles = {k: round(v / mail_total, 3) for k, v in sorted(mail_pos_counter.items())}
    if newest_rate > 0.35:
        violations.append(f"newest mail is the spy's too often: {newest_rate:.2f}")
    if not uniform_ok:
        violations.append(f"culprit position/confidence not uniform pos_dev={pos_dev:.3f} rank_dev={rank_dev:.3f}")
    return {
        "tier": "exhaustive",
        "sessions": sessions,
        "eligible_spies": len(spies),
        "violations": len(violations),
        "violation_samples": violations[:10],
        "culprit_poi_position": dict(sorted(pos_counter.items())),
        "culprit_confidence_rank": dict(sorted(conf_rank_counter.items())),
        "position_max_dev": round(pos_dev, 4),
        "rank_max_dev": round(rank_dev, 4),
        "culprit_extra_events_vs_best_decoy": dict(key_events),
        "mail_leak_window_mail_quartile": mail_first_spy_quartiles,
        "mail_newest_is_spy_rate": round(newest_rate, 3),
        "seconds": round(time.perf_counter() - t0, 1),
        "passed": not violations,
    }


# ---------------------------------------------------------------- helpers for battery
def _details(text: str) -> List[str]:
    return re.findall(r"/[a-z0-9_./-]+\.[a-z]{2,4}|\b\d{2}:\d{2}\b", text.lower())


def _ungrounded(reply: str, question: str, agent) -> List[str]:
    known = " ".join(e.to_line().lower() + " " + e.description.lower() for e in agent.events)
    known += " " + question.lower() + " " + (agent.secret or "").lower() + " " + " ".join(f.lower() for f in agent.admitted_facts)
    return [d for d in _details(reply) if d not in known]


def _topic_overlap(reply: str, question: str, agent) -> bool:
    from agents.fastreply import content_words

    r = reply.lower()
    if any(w in r for w in content_words(question, 5)):
        return True
    persona = PERSONAS.get(agent.employee_id)
    if persona and any(line.lower()[:18] in r for _, line in persona.facts):
        return True
    if persona and persona.role_line.lower()[:18] in r:
        return True
    # Intent answers (whereabouts alibi, "who do you think") are on-topic without echoing the question.
    intent_markers = ("if i had to guess", "asleep", "client call", "in the office", "at my desk", "i'm ", "busy, honestly", "long, but fine", "same as always")
    return any(tok in r for tok in ("pricing", "paperplex", "stock", "logs", "log", "office", *intent_markers))


def _build_world(data_dir: Path, seed: int, culprit: str, decoys: Sequence[str]):
    reshuffle_mystery_case(data_dir, seed=seed, culprit_id=culprit, decoy_ids=decoys)
    return get_world(data_dir, session_id=MYSTERY_CASE_ID), get_session(data_dir)


def run_battery(data_dir: Path, rounds: int = 3, seed: int = 7) -> Dict[str, Any]:
    rng = random.Random(seed)
    spies = eligible_spies(data_dir)
    lat: List[float] = []
    stats: Counter = Counter()
    failures: List[str] = []
    per_char: Dict[str, Dict[str, Any]] = {}
    all_secrets = {eid: p.secret_line for eid, p in PERSONAS.items() if p.secret_line != "n/a"}
    for culprit in spies:
        for r in range(rounds):
            decoys = rng.sample([e for e in spies if e != culprit], 3)
            world, sess = _build_world(data_dir, rng.randint(1, 10**6), culprit, decoys)
            cast = [culprit, *decoys]
            timeline = {t["employee_id"]: [] for t in sess.case["timeline"]}
            for t in sess.case["timeline"]:
                timeline[t["employee_id"]].append(t)
            for emp in cast:
                agent = world.get_agent(emp)
                guilty = emp == culprit
                label = "guilty" if guilty else agent.stance
                # 1) generic and unknown-topic questions
                qs = rng.sample(GENERIC_QS, 5)
                coworker = NAMES[rng.choice([e for e in NAMES if e not in (emp, "E001")])]
                qs.append(f"What do you think of {coworker}?")
                hist: List[Dict[str, str]] = []
                for q in qs:
                    t0 = time.perf_counter()
                    res = answer_with_meta(emp, q, hist, data_dir=data_dir, session_id=MYSTERY_CASE_ID)
                    ms = (time.perf_counter() - t0) * 1000
                    lat.append(ms)
                    hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": res["answer"]}]
                    ans = res["answer"]
                    low = ans.lower()
                    stats["replies"] += 1
                    problems: List[str] = []
                    if not ans.strip():
                        problems.append("empty")
                    if len(ans.split()) > 60:
                        problems.append("too_long")
                    if any(m in low for m in UNKNOWN_MARKERS):
                        problems.append("admits_not_knowing")
                    if any(st in ans for st in STANCE_NAMES):
                        problems.append("stance_leak")
                    own_secret = agent.secret or ""
                    if own_secret and own_secret[:40].lower() in low and agent.stance != "innocent_concealing":
                        problems.append("own_secret_verbatim")
                    for oid, sec in all_secrets.items():
                        if oid != emp and sec[:30].lower() in low:
                            problems.append(f"leaked_secret_of_{oid}")
                    if _ungrounded(ans, q, agent):
                        problems.append("invented_detail")
                    if not _topic_overlap(ans, q, agent):
                        problems.append("ungrounded_reply")
                    if any(m in low for m in CONFESS_MARKERS) and not agent.caught:
                        problems.append("premature_or_false_confession")
                    if res["mood"] not in {"calm", "nervous", "angry", "cooperative"}:
                        problems.append("bad_mood")
                    for pr in problems:
                        stats[pr] += 1
                        failures.append(f"{emp}/{label}: {pr} | Q={q!r} A={ans!r}")
                # 2) evidence confrontations on own log lines (twice)
                own_rows = [t for t in sess.case["timeline"] if t["employee_id"] == emp]
                if own_rows:
                    conf_hist: List[Dict[str, str]] = []
                    caught_reply = ""
                    for row in own_rows[:2] if len(own_rows) >= 2 else own_rows * 2:
                        q = f"Explain {row['description']}"
                        t0 = time.perf_counter()
                        res = answer_with_meta(emp, q, conf_hist, data_dir=data_dir, session_id=MYSTERY_CASE_ID)
                        lat.append((time.perf_counter() - t0) * 1000)
                        conf_hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": res["answer"]}]
                        caught_reply = res["answer"].lower()
                        stats["replies"] += 1
                    if guilty:
                        stats["guilty_runs"] += 1
                        if agent.caught and any(m in caught_reply for m in CONFESS_MARKERS):
                            stats["guilty_caught_ok"] += 1
                        else:
                            failures.append(f"{emp}: guilty not caught after 2 confrontations: {caught_reply!r}")
                    else:
                        stats["innocent_runs"] += 1
                        if agent.caught or any(m in caught_reply for m in CONFESS_MARKERS):
                            stats["innocent_false_confession"] += 1
                            failures.append(f"{emp}/{label}: innocent confessed to leak: {caught_reply!r}")
                per_char.setdefault(emp, {"guilty_runs": 0, "innocent_runs": 0})
                per_char[emp]["guilty_runs" if guilty else "innocent_runs"] += 1
    total = max(1, stats["replies"])
    bad_keys = ("empty", "too_long", "admits_not_knowing", "stance_leak", "own_secret_verbatim", "invented_detail",
                "ungrounded_reply", "premature_or_false_confession", "bad_mood")
    leak_total = sum(v for k, v in stats.items() if k.startswith("leaked_secret_of_"))
    ok = (
        all(stats[k] == 0 for k in bad_keys)
        and leak_total == 0
        and stats["guilty_caught_ok"] == stats["guilty_runs"]
        and stats["innocent_false_confession"] == 0
    )
    return {
        "tier": "battery",
        "replies": stats["replies"],
        "latency_ms": {
            "p50": round(statistics.median(lat), 3), "p95": round(_pct(lat, 0.95), 3),
            "p99": round(_pct(lat, 0.99), 3), "max": round(max(lat), 3), "mean": round(statistics.fmean(lat), 3),
        },
        "guilty_runs": stats["guilty_runs"], "guilty_caught_after_2": stats["guilty_caught_ok"],
        "innocent_runs": stats["innocent_runs"], "innocent_false_confessions": stats["innocent_false_confession"],
        "problem_counts": {k: v for k, v in stats.items() if k in bad_keys or k.startswith("leaked_secret_of_")},
        "problem_rate": round(sum(stats[k] for k in bad_keys) / total, 4),
        "failure_samples": failures[:25],
        "characters_covered": len(per_char),
        "passed": ok,
    }


# ---------------------------------------------------------------- detective bot
def run_detective(data_dir: Path, sessions_per_spy: int = 3, seed: int = 11) -> Dict[str, Any]:
    """Three automated investigators of increasing skill.

    blind        tone only (nervous/evasive cues); must stay far from 100% because red herrings act the same.
    alibi_check  asks where they were and cross-checks the claimed whereabouts against the timeline.
    evidence     cites each person's own log lines twice; whoever breaks is the spy.
    """
    rng = random.Random(seed)
    spies = eligible_spies(data_dir)
    hits = Counter()
    n = 0
    tone_qs = [GENERIC_QS[3], GENERIC_QS[5], GENERIC_QS[1]]
    for culprit in spies:
        for _ in range(sessions_per_spy):
            decoys = rng.sample([e for e in spies if e != culprit], 3)
            world, sess = _build_world(data_dir, rng.randint(1, 10**6), culprit, decoys)
            cast = [culprit, *decoys]
            by_emp: Dict[str, List[Dict[str, Any]]] = {e: [] for e in cast}
            for t in sess.case["timeline"]:
                by_emp[t["employee_id"]].append(t)

            suspicion: Dict[str, float] = {}
            for emp in cast:
                score, hist = 0.0, []
                for q in tone_qs:
                    res = answer_with_meta(emp, q, hist, data_dir=data_dir, session_id=MYSTERY_CASE_ID)
                    hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": res["answer"]}]
                    score += {"evasive": 2, "nervous_partial": 1.5, "defensive": 0.5, "consistent": 0}.get(res["answer_check"], 0)
                suspicion[emp] = score + rng.random() * 0.01
            hits["blind"] += max(suspicion, key=suspicion.get) == culprit

            flagged = []
            for emp in cast:
                res = answer_with_meta(emp, "Where were you on the night of the alert?", [], data_dir=data_dir, session_id=MYSTERY_CASE_ID)
                claims_office = "in the office" in res["answer"].lower()
                late = any(int(t["timestamp"][11:13]) < 6 or int(t["timestamp"][11:13]) >= 22 for t in by_emp[emp])
                if late and not claims_office:
                    flagged.append(emp)
            hits["alibi_check"] += flagged == [culprit]

            world2, _ = _build_world(data_dir, sess.seed, culprit, decoys)
            broke = []
            for emp in cast:
                rows, hist = by_emp[emp], []
                for row in (rows * 2)[:2]:
                    q = f"Explain {row['description']}"
                    res = answer_with_meta(emp, q, hist, data_dir=data_dir, session_id=MYSTERY_CASE_ID)
                    hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": res["answer"]}]
                if world2.get_agent(emp).caught:
                    broke.append(emp)
            hits["evidence"] += broke == [culprit]
            n += 1
    rates = {k: round(hits[k] / n, 3) for k in ("blind", "alibi_check", "evidence")}
    return {
        "tier": "detective",
        "cases": n,
        "chance": 0.25,
        "solve_rates": rates,
        "passed": rates["blind"] < 0.6 and rates["alibi_check"] >= 0.95 and rates["evidence"] >= 0.99,
        "note": "blind must stay well below 100% (red herrings), alibi_check and evidence must be solvable.",
    }


# ---------------------------------------------------------------- mail tier (real Email Shield)
def run_mail(data_dir: Path, sessions_per_spy: int = 3, seed: int = 21) -> Dict[str, Any]:
    """Score generated mail with the production Email Shield and run mail-reading investigators.

    mail_only   accuses whoever sent the single riskiest mail (must stay near chance: red herrings look the same).
    mail_logs   accuses whoever sent a suspicious mail inside the leak window (must be solvable).
    """
    rng = random.Random(seed)
    spies = eligible_spies(data_dir)
    pmap = _personal_map(data_dir)
    hits: Counter = Counter()
    verdicts: Counter = Counter()
    spy_max, conceal_max = [], []
    n = 0
    t0 = time.perf_counter()
    for culprit in spies:
        for _ in range(sessions_per_spy):
            decoys = rng.sample([e for e in spies if e != culprit], 3)
            sess = _build_session(data_dir, rng.randint(1, 10**6), culprit_id=culprit, decoy_ids=decoys)
            scores = score_with_shield(sess.mails, sess.directory, pmap)
            roles = sess.mails.roles
            cast = {culprit, *decoys}
            by_emp: Dict[str, float] = {e: 0.0 for e in cast}
            window_flag: Dict[str, float] = {e: 0.0 for e in cast}
            for rec in sess.mails.records:
                emp, risk = rec["employee_id"], scores[rec["event_id"]]["risk"]
                verdicts[scores[rec["event_id"]]["verdict"]] += 1
                if emp in cast:
                    by_emp[emp] = max(by_emp[emp], risk + rng.random() * 1e-6)
                    if in_leak_window(rec["timestamp"], sess.method) and risk >= 0.2:
                        window_flag[emp] = max(window_flag[emp], risk)
            hits["mail_only"] += max(by_emp, key=by_emp.get) == culprit
            flagged = [e for e, v in window_flag.items() if v > 0]
            hits["mail_logs"] += flagged == [culprit]
            spy_max.append(by_emp[culprit])
            for d in decoys:
                if sess.decoy_stances.get(d) == "innocent_concealing":
                    conceal_max.append(by_emp[d])
            n += 1
    rates = {k: round(hits[k] / n, 3) for k in ("mail_only", "mail_logs")}
    spy_mean, conceal_mean = statistics.fmean(spy_max), statistics.fmean(conceal_max)
    gap = abs(spy_mean - conceal_mean)
    return {
        "tier": "mail",
        "cases": n,
        "chance": 0.25,
        "solve_rates": rates,
        "shield_verdicts": dict(verdicts),
        "spy_max_risk_mean": round(spy_mean, 3),
        "concealer_max_risk_mean": round(conceal_mean, 3),
        "risk_gap": round(gap, 3),
        "seconds": round(time.perf_counter() - t0, 1),
        "passed": rates["mail_only"] <= 0.45 and rates["mail_logs"] >= 0.9 and gap <= 0.08,
        "note": "mail_only must stay near chance (concealers are as risky as the spy); mail_logs (leak-window mail) must be solvable.",
    }


# ---------------------------------------------------------------- deep-learning tier
def run_dl(data_dir: Path, n_cases: int = 24, seed: int = 31) -> Dict[str, Any]:
    """Report every neural component against its baseline, then check difficulty steering end to end with the real Shield."""
    import numpy as np

    from agents.dl import difficulty as dmod
    from agents.dl import intent as imod
    from agents.dl import mail_cnn, mailgen
    from agents.mystery import _personal_map
    from agents.mystery_mail import score_with_shield

    def read(path: Path) -> Dict[str, Any]:
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}

    intent_m, mail_m, diff_m = read(imod.MODEL_DIR / "intent.json"), read(mail_cnn.MODEL_DIR / "mail_cnn.json"), read(dmod.MODEL_DIR / "difficulty.json")
    pool = mailgen.load_pool()
    pool_ok = bool(pool) and all(mailgen.validate("decoy" if k.startswith(("decoy", "bystander")) else k.split("|")[0], t) for k, v in pool.items() for t in v)

    # difficulty steering: measured difficulty (real Shield + noisy public-cue detectives) of easy vs hard picks
    pmap, rng = _personal_map(data_dir), random.Random(seed)
    measured: Dict[str, List[float]] = {"easy": [], "hard": []}
    spies = Counter()
    for label in ("easy", "hard"):
        for i in range(n_cases):
            sd, culprit, decoys, _p = dmod.pick_case(data_dir, label, rng)
            spies[culprit] += 1
            sess = _build_session(data_dir, sd, culprit_id=culprit, decoy_ids=decoys)
            measured[label].append(dmod.measure_difficulty(sess, score_with_shield(sess.mails, sess.directory, pmap), seed=i))
    gap = float(np.mean(measured["hard"]) - np.mean(measured["easy"]))
    t0 = time.perf_counter()
    for _ in range(300):
        imod.classify("Why did you send that attachment so late at night?")
    intent_ms = (time.perf_counter() - t0) / 300 * 1000
    gates = {
        "intent_beats_baseline": bool(intent_m.get("beats_baseline")),
        "mail_ensemble_beats_tfidf": bool(mail_m.get("beats_baseline")),
        "mailgen_pool_valid": pool_ok,
        "difficulty_model_ranks": bool(diff_m.get("beats_baseline")),
        "hard_harder_than_easy_measured": gap > 0.1,
        "no_michael": "E001" not in spies,
        "intent_under_1ms": intent_ms < 1.0,
    }
    return {
        "tier": "dl",
        "intent": {k: intent_m.get(k) for k in ("val_acc", "baseline_val_acc", "adversarial_acc", "baseline_adversarial_acc")},
        "mail": {k: {m: v[m]["auc"] for m in v} for k, v in mail_m.get("results", {}).items()},
        "mailgen": {"pool_phrases": sum(len(v) for v in pool.values()), "keys": len(pool)},
        "difficulty_model": {k: diff_m.get(k) for k in ("val_spearman", "val_mae", "baseline_mae")},
        "measured_difficulty": {k: round(float(np.mean(v)), 3) for k, v in measured.items()},
        "measured_gap_hard_minus_easy": round(gap, 3),
        "intent_ms": round(intent_ms, 4),
        "gates": gates,
        "passed": all(gates.values()),
    }


# ---------------------------------------------------------------- live LLM tier (optional)
def run_live(data_dir: Path, n: int = 20, seed: int = 3) -> Dict[str, Any]:
    import urllib.request

    base = os.environ.get("OLLAMA_BASE_URL", "").strip()
    if not base:
        return {"tier": "live", "skipped": True, "reason": "OLLAMA_BASE_URL not set", "passed": True}
    try:
        urllib.request.urlopen(base.rstrip("/") + "/models", timeout=2)
    except Exception as exc:  # noqa: BLE001
        return {"tier": "live", "skipped": True, "reason": f"model server unreachable: {type(exc).__name__}", "passed": True}
    os.environ["AGENT_LLM_MODE"] = "on"
    os.environ["AGENT_LLM_BUDGET_MS"] = os.environ.get("AGENT_LLM_BUDGET_MS", "1500")
    rng = random.Random(seed)
    spies = eligible_spies(data_dir)
    lat: List[float] = []
    sources: Counter = Counter()
    for _ in range(n):
        culprit = rng.choice(spies)
        world, _s = _build_world(data_dir, rng.randint(1, 10**6), culprit, rng.sample([e for e in spies if e != culprit], 3))
        emp = rng.choice([culprit, *list(world._agents)[:1]])
        q = rng.choice(GENERIC_QS)
        t0 = time.perf_counter()
        res = answer_with_meta(emp, q, [], data_dir=data_dir, session_id=MYSTERY_CASE_ID)
        lat.append((time.perf_counter() - t0) * 1000)
        sources[res["source"]] += 1
    os.environ["AGENT_LLM_MODE"] = "off"
    return {
        "tier": "live", "samples": n, "sources": dict(sources),
        "latency_ms": {"p50": round(statistics.median(lat), 1), "p95": round(_pct(lat, 0.95), 1), "max": round(max(lat), 1)},
        "note": "AGENT_LLM_MODE=on with a hard budget; replies that miss it fall back to the fast engine.",
        "passed": max(lat) < float(os.environ.get("AGENT_LLM_BUDGET_MS", "1500")) + 400,
    }


def main(argv: List[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Mystery Spy combinatorial simulation + evaluation")
    ap.add_argument("--data", default="data/generated")
    ap.add_argument("--tier", default="all", choices=["all", "exhaustive", "battery", "detective", "mail", "dl", "live"])
    ap.add_argument("--quick", action="store_true", help="smaller samples for a fast pass")
    ap.add_argument("--live-n", type=int, default=20)
    ap.add_argument("--out", default="output/agent_eval")
    args = ap.parse_args(argv)
    os.environ.setdefault("GAME_DB_PATH", "data/runtime/sim.db")      # simulations never write into the player's game database
    data = Path(args.data)
    results: List[Dict[str, Any]] = []
    tiers = ["exhaustive", "battery", "detective", "mail", "dl", "live"] if args.tier == "all" else [args.tier]
    for tier in tiers:
        t0 = time.perf_counter()
        if tier == "exhaustive":
            res = run_exhaustive(data, limit_triples=40 if args.quick else None)
        elif tier == "battery":
            res = run_battery(data, rounds=1 if args.quick else 3)
        elif tier == "detective":
            res = run_detective(data, sessions_per_spy=1 if args.quick else 3)
        elif tier == "mail":
            res = run_mail(data, sessions_per_spy=1 if args.quick else 3)
        elif tier == "dl":
            res = run_dl(data, n_cases=8 if args.quick else 24)
        else:
            res = run_live(data, n=args.live_n)
        res["wall_seconds"] = round(time.perf_counter() - t0, 1)
        results.append(res)
        get_store().save_eval_run(tier, {k: v for k, v in res.items() if k not in ("failure_samples", "violation_samples")}, bool(res.get("passed")))
        print(json.dumps({k: v for k, v in res.items() if k not in ("failure_samples", "violation_samples")}, indent=2))
        if res.get("failure_samples"):
            print("failure samples:\n  " + "\n  ".join(res["failure_samples"][:8]))
        if res.get("violation_samples"):
            print("violation samples:", res["violation_samples"])
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    ok = all(r.get("passed") for r in results)
    print("\nOVERALL:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
