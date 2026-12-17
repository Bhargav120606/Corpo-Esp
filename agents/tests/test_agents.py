"""Unit and integration tests for the AI suspect agents package."""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List

import pytest

from agents.llm import _trim_history
from agents.logs import MAX_SUMMARY_LINES, load_employee_events, load_employee_info
from agents.suspect import _load_character, answer, build_persona_prompt

SAMPLE_DIR = Path(__file__).resolve().parent / "sample"
GENERATED_DIR = Path(__file__).resolve().parents[2] / "data" / "generated"


@pytest.fixture(autouse=True)
def _force_offline(monkeypatch: pytest.MonkeyPatch) -> None:
    """Ensure tests run deterministically in scripted mode without hitting live APIs."""
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)


def test_each_stance_behaves_differently() -> None:
    q = "Tell me about your activity on the client files."
    r_coop = answer("E001", q, [], data_dir=SAMPLE_DIR)
    r_def = answer("E002", q, [], data_dir=SAMPLE_DIR)
    r_evasive = answer("E007", q, [], data_dir=SAMPLE_DIR)
    r_excuse = answer("E008", q, [], data_dir=SAMPLE_DIR)

    for res in (r_coop, r_def, r_evasive, r_excuse):
        assert res["source"] == "scripted"
        assert res["mood"] in {"calm", "nervous", "angry", "cooperative"}
        assert isinstance(res["answer"], str) and len(res["answer"]) > 0

    assert r_coop["mood"] == "cooperative"
    assert r_def["mood"] == "angry"
    assert r_evasive["mood"] == "calm"
    assert r_excuse["mood"] == "calm"
    assert len({r_coop["answer"], r_def["answer"], r_evasive["answer"], r_excuse["answer"]}) == 4


def test_guilty_evasive_changes_on_detail_and_confesses_after_two_hits() -> None:
    # Generic question -> deflects calmly
    generic = answer("E007", "How was your week?", [], data_dir=SAMPLE_DIR)
    assert generic["mood"] == "calm"
    assert "don't recall" in generic["answer"].lower()

    # Single matching detail -> partial nervous admission
    detail_q = "Why did you download clients_2026.xlsx at 2 AM?"
    partial = answer("E007", detail_q, [], data_dir=SAMPLE_DIR)
    assert partial["mood"] == "nervous"
    assert partial["answer"] != generic["answer"]

    # Two prior matching detail turns in history -> full admission on next detail
    history: List[Dict[str, str]] = [
        {"role": "investigator", "text": "Why did you download clients_2026.xlsx?"},
        {"role": "suspect", "text": partial["answer"]},
        {"role": "investigator", "text": "What about the USB copy on USB-9911?"},
        {"role": "suspect", "text": "Maybe I checked something quickly."},
    ]
    full = answer("E007", "Explain the email to karthik.personal@gmail.example.", history, data_dir=SAMPLE_DIR)
    assert full["mood"] == "nervous"
    assert "terrible call" in full["answer"].lower() or "panicked" in full["answer"].lower()


def test_persona_prompt_never_contains_another_employees_secret() -> None:
    emp_info = load_employee_info("E007", SAMPLE_DIR)
    char = _load_character("E007", SAMPLE_DIR)
    events = load_employee_events("E007", SAMPLE_DIR)

    prompt = build_persona_prompt("E007", char, emp_info, events)
    assert "SECRET_E007_EVASIVE_ONLY" in prompt
    assert "SECRET_E001_COOP_ONLY" not in prompt
    assert "SECRET_E002_DEF_ONLY" not in prompt
    assert "SECRET_E008_EXCUSE_ONLY" not in prompt
    assert len(events) <= MAX_SUMMARY_LINES


def test_trim_history_keeps_last_six_turns() -> None:
    history = [{"role": "investigator" if i % 2 == 0 else "suspect", "text": f"turn-{i}"} for i in range(10)]
    trimmed = _trim_history(history)
    assert len(trimmed) == 6
    assert trimmed[0]["content"] == "turn-4"
    assert trimmed[-1]["content"] == "turn-9"


def test_answer_works_against_generated_story_data() -> None:
    if not (GENERATED_DIR / "story.json").exists():
        pytest.skip("data/generated/story.json not present")
    res = answer("E007", "Why did you download confidential files at 02:10?", [], data_dir=GENERATED_DIR)
    assert res["source"] == "scripted"
    assert res["mood"] in {"calm", "nervous", "angry", "cooperative"}
    assert len(res["answer"]) > 0
