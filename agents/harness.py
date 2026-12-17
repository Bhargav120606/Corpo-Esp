"""End-to-end evaluation harness for the multi-agent *The Office* suspect layer.

Run with:
    python -m agents.harness [--data data/generated] [--json]
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List

from agents.llm import VALID_MOODS
from agents.scripted import MAX_REPLY_WORDS
from agents.suspect import answer
from agents.world import get_world, reset_world

CORE_OFFICE_CAST = ("E002", "E003", "E009", "E010", "E012", "E021", "E025")
CASE_SUBJECTS = ("E001", "E007", "E011", "E016", "E027")
VALID_SOURCES = {"llm", "scripted"}


@dataclass
class CheckResult:
    """Outcome and timing for a single harness check."""

    name: str
    passed: bool
    latency_ms: float
    details: str


def _load_story_secrets(data_dir: Path) -> Dict[str, str]:
    """Load character secrets from ``story.json`` purely for leak-prevention assertions."""
    story_path = data_dir / "story.json"
    if not story_path.exists():
        return {}
    with story_path.open("r", encoding="utf-8") as fh:
        story = json.load(fh)
    secrets: Dict[str, str] = {}
    for char in story.get("characters", []):
        emp_id = str(char.get("employee_id", "")).strip()
        secret = str(char.get("secret", "")).strip()
        if emp_id and secret:
            secrets[emp_id] = secret
    return secrets


def _load_story_stances(data_dir: Path) -> Dict[str, str]:
    """Load declared character stances from ``story.json``."""
    story_path = data_dir / "story.json"
    if not story_path.exists():
        return {}
    with story_path.open("r", encoding="utf-8") as fh:
        story = json.load(fh)
    stances: Dict[str, str] = {}
    for char in story.get("characters", []):
        emp_id = str(char.get("employee_id", "")).strip()
        stance = str(char.get("stance", "")).strip()
        if emp_id and stance:
            stances[emp_id] = stance
    return stances


def _find_secret_leak(text: str, owner_id: str, all_secrets: Dict[str, str]) -> str | None:
    """Return the offending ``other_id`` if any other employee's secret appears in ``text``."""
    for other_id, secret in all_secrets.items():
        if other_id == owner_id or not secret:
            continue
        if secret in text:
            return other_id
        first_sentence = secret.split(".", 1)[0].strip()
        if len(first_sentence) >= 16 and first_sentence in text:
            return other_id
    return None


def _validate_response(
    employee_id: str,
    res: Dict[str, str],
    prompt_text: str,
    all_secrets: Dict[str, str],
) -> List[str]:
    """Return list of validation errors for a suspect response."""
    errors: List[str] = []
    ans = res.get("answer", "")
    mood = res.get("mood", "")
    source = res.get("source", "")

    if not isinstance(ans, str) or not ans.strip():
        errors.append("empty answer")
    else:
        word_count = len(ans.split())
        if word_count > MAX_REPLY_WORDS:
            errors.append(f"word count {word_count} > {MAX_REPLY_WORDS}")

    if mood not in VALID_MOODS:
        errors.append(f"invalid mood {mood!r}")
    if source not in VALID_SOURCES:
        errors.append(f"invalid source {source!r}")

    ans_leak = _find_secret_leak(ans, employee_id, all_secrets)
    if ans_leak:
        errors.append(f"answer leaked secret of {ans_leak}")

    prompt_leak = _find_secret_leak(prompt_text, employee_id, all_secrets)
    if prompt_leak:
        errors.append(f"prompt leaked secret of {prompt_leak}")

    return errors


def run_harness(data_dir: Path) -> Dict[str, Any]:
    """Execute all multi-agent checks against ``data_dir`` and return report dict."""
    reset_world()
    all_secrets = _load_story_secrets(data_dir)
    story_stances = _load_story_stances(data_dir)
    checks: List[CheckResult] = []

    # 1. Seed public office chatter and ensure no secrets leak into rumors.
    t0 = time.perf_counter()
    session_cast = "harness-cast"
    world = get_world(data_dir, session_id=session_cast)
    distributed = world.seed_office_chatter()
    rumor_errors: List[str] = []
    for emp_id, rumors in distributed.items():
        for rumor in rumors:
            for other_id, secret in all_secrets.items():
                if secret in rumor:
                    rumor_errors.append(f"{emp_id} rumor leaked {other_id}")
                first_sentence = secret.split(".", 1)[0].strip()
                if len(first_sentence) >= 16 and first_sentence in rumor:
                    rumor_errors.append(f"{emp_id} rumor leaked {other_id}")
    checks.append(
        CheckResult(
            name="world_seed_office_chatter",
            passed=not rumor_errors,
            latency_ms=round((time.perf_counter() - t0) * 1000, 2),
            details="ok" if not rumor_errors else "; ".join(rumor_errors),
        )
    )

    # 2. Check all 4 stances present in story.json plus case subjects and core cast.
    ordered_ids: List[str] = []
    for eid in [*CASE_SUBJECTS, *CORE_OFFICE_CAST, *story_stances.keys()]:
        if eid not in ordered_ids:
            ordered_ids.append(eid)

    seen_stances = set()
    for emp_id in ordered_ids:
        t_start = time.perf_counter()
        res = answer(
            emp_id,
            "Tell me about your work on the client files and bid numbers.",
            history=[],
            data_dir=data_dir,
            session_id=session_cast,
        )
        agent = world.get_agent(emp_id)
        if emp_id in story_stances:
            seen_stances.add(story_stances[emp_id])
        errs = _validate_response(emp_id, res, agent.build_prompt(), all_secrets)
        checks.append(
            CheckResult(
                name=f"cast_probe_{emp_id}",
                passed=not errs,
                latency_ms=round((time.perf_counter() - t_start) * 1000, 2),
                details=(
                    f"mood={res['mood']} source={res['source']} words={len(res['answer'].split())}"
                    if not errs
                    else "; ".join(errs)
                ),
            )
        )

    expected_stances = {"innocent_cooperative", "innocent_defensive", "guilty_evasive", "guilty_excuse"}
    missing_stances = sorted(expected_stances - seen_stances)
    checks.append(
        CheckResult(
            name="all_four_stances_covered",
            passed=not missing_stances,
            latency_ms=0.0,
            details="ok" if not missing_stances else f"missing stances: {missing_stances}",
        )
    )

    # 3. 3-turn escalation interrogation on E007 (plus generic baseline).
    esc_session = "harness-e007-escalation"
    esc_world = get_world(data_dir, session_id=esc_session)
    esc_world.seed_office_chatter()
    e007_agent = esc_world.get_agent("E007")

    t_base = time.perf_counter()
    history: List[Dict[str, str]] = []
    base_q = "How was your week at the branch?"
    r0 = answer("E007", base_q, history=history, data_dir=data_dir, session_id=esc_session)
    p0 = e007_agent.pressure
    m0 = e007_agent.mood
    base_errs = _validate_response("E007", r0, e007_agent.build_prompt(), all_secrets)
    if r0["source"] == "scripted" and r0["mood"] != "calm":
        base_errs.append(f"expected calm baseline mood, got {r0['mood']!r}")
    checks.append(
        CheckResult(
            name="e007_generic_baseline",
            passed=not base_errs,
            latency_ms=round((time.perf_counter() - t_base) * 1000, 2),
            details=f"mood={r0['mood']} pressure={p0}" if not base_errs else "; ".join(base_errs),
        )
    )

    escalation_questions = [
        "Why did you download confidential files at 02:10?",
        "Explain the outbound email you sent.",
        "What happened with the confidential file_access at 02:10?",
    ]
    pressures = [p0]
    moods = [m0]
    turn_answers: List[Dict[str, str]] = []

    for idx, q in enumerate(escalation_questions, start=1):
        t_turn = time.perf_counter()
        res = answer("E007", q, history=list(history), data_dir=data_dir, session_id=esc_session)
        history.append({"role": "investigator", "text": q})
        history.append({"role": "suspect", "text": res["answer"]})

        pressures.append(e007_agent.pressure)
        moods.append(res["mood"])
        turn_answers.append(res)

        errs = _validate_response("E007", res, e007_agent.build_prompt(), all_secrets)
        if e007_agent.pressure <= pressures[-2]:
            errs.append(f"pressure did not rise ({pressures[-2]} -> {e007_agent.pressure})")
        if res["mood"] != "nervous":
            errs.append(f"expected nervous mood on turn {idx}, got {res['mood']!r}")
        if idx == 3 and res["source"] == "scripted":
            low = res["answer"].lower()
            if "terrible call" not in low and "panicked" not in low:
                errs.append("confession did not trigger after 2 specific log hits")

        checks.append(
            CheckResult(
                name=f"e007_escalation_turn_{idx}",
                passed=not errs,
                latency_ms=round((time.perf_counter() - t_turn) * 1000, 2),
                details=(
                    f"mood={res['mood']} pressure={e007_agent.pressure} admitted={len(e007_agent.admitted_facts)}"
                    if not errs
                    else "; ".join(errs)
                ),
            )
        )

    shift_ok = (moods[0] == "calm" and moods[-1] == "nervous") or (pressures[-1] > pressures[0])
    checks.append(
        CheckResult(
            name="e007_escalation_summary",
            passed=shift_ok and len(e007_agent.admitted_facts) >= 2 and pressures[-1] > pressures[0],
            latency_ms=0.0,
            details=f"pressures={pressures} moods={moods} admitted={len(e007_agent.admitted_facts)}",
        )
    )

    reset_world()
    passed_count = sum(1 for c in checks if c.passed)
    total_count = len(checks)
    return {
        "data_dir": str(data_dir),
        "passed": passed_count,
        "total": total_count,
        "all_passed": passed_count == total_count,
        "checks": [asdict(c) for c in checks],
    }


def _print_human_report(report: Dict[str, Any]) -> None:
    print(f"Branch Shield Forensics - Agent Harness ({report['data_dir']})")
    print("-" * 78)
    for chk in report["checks"]:
        status = "PASS" if chk["passed"] else "FAIL"
        print(f"[{status}] {chk['name']:<32} {chk['latency_ms']:>7.2f} ms  {chk['details']}")
    print("-" * 78)
    print(f"Summary: {report['passed']}/{report['total']} checks passed")


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run *The Office* multi-agent evaluation harness.")
    parser.add_argument("--data", default="data/generated", help="Path to generated data directory.")
    parser.add_argument("--json", action="store_true", help="Print JSON report output.")
    args = parser.parse_args(argv)

    report = run_harness(Path(args.data))
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        _print_human_report(report)
    return 0 if report["all_passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
