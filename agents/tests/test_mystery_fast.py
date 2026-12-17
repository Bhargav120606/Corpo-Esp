"""Regression tests for the persona KB, fast reply engine and Mystery Spy randomization."""

from __future__ import annotations

import statistics
import time
from pathlib import Path

import pytest

from agents.fastreply import improvise, truthful_alibi
from agents.mystery import (
    MYSTERY_CASE_ID,
    _build_session,
    eligible_spies,
    get_session,
    reshuffle_mystery_case,
)
from agents.persona_kb import NAMES, PERSONAS, SPY_ELIGIBLE
from agents.suspect import answer_with_meta
from agents.world import get_world, reset_world

DATA = Path(__file__).resolve().parents[2] / "data" / "generated"
LLM_ENV = ("OLLAMA_MODEL", "OLLAMA_BASE_URL", "USE_LOCAL_OLLAMA", "USE_AWS_BEDROCK", "AGENT_LLM_MODE")


@pytest.fixture(autouse=True)
def _offline(monkeypatch: pytest.MonkeyPatch):
    for var in LLM_ENV:
        monkeypatch.delenv(var, raising=False)
    yield
    reset_world()


def test_persona_kb_covers_all_thirty_employees_with_required_fields() -> None:
    # Arrange / Act
    ids = set(PERSONAS)

    # Assert
    assert ids == set(NAMES) and len(ids) == 30
    for eid, p in PERSONAS.items():
        assert p.tic and p.role_line and p.facts, eid
        if eid != "E001":
            assert p.motive != "n/a" and p.secret_line != "n/a" and p.blame, eid


def test_mystery_spy_eligibility_excludes_michael_and_covers_other_twenty_nine() -> None:
    # Arrange / Act
    spies = eligible_spies(DATA)

    # Assert
    assert "E001" not in spies and "E001" not in SPY_ELIGIBLE
    assert len(spies) == 29
    with pytest.raises(ValueError):
        _build_session(DATA, seed=1, culprit_id="E001")


def test_mystery_spy_every_employee_can_be_the_culprit_without_public_leaks() -> None:
    # Arrange
    spies = eligible_spies(DATA)

    # Act / Assert
    for culprit in spies:
        case = _build_session(DATA, seed=3, culprit_id=culprit).case
        ids = [p["employee_id"] for p in case["persons_of_interest"]]
        assert culprit in ids and "E001" not in ids
        assert not {"culprit_id", "secret", "stance"} & set(case)


def test_mystery_spy_poi_confidence_and_position_do_not_point_at_the_culprit() -> None:
    # Arrange: many sessions with a fixed culprit
    top_conf = 0
    first_pos = 0
    n = 200

    # Act
    for seed in range(n):
        sess = _build_session(DATA, seed=seed, culprit_id="E012")
        pois = sess.case["persons_of_interest"]
        top_conf += max(pois, key=lambda p: p["confidence"])["employee_id"] == "E012"
        first_pos += pois[0]["employee_id"] == "E012"

    # Assert: roughly 1 in 4, never always
    assert 0.12 < top_conf / n < 0.40
    assert 0.12 < first_pos / n < 0.40


def test_mystery_spy_generic_words_do_not_count_as_log_confrontations() -> None:
    # Arrange
    sess = _build_session(DATA, seed=9, culprit_id="E012")

    # Act
    kws = {k for evs in sess.events_by_emp.values() for e in evs for k in e.keywords}

    # Assert
    assert "paperplex" not in kws and "confidential" not in kws


def test_fast_engine_unknown_topic_is_improvised_from_the_question_not_dont_know() -> None:
    # Arrange
    q = "What do you think about the Hawaii retreat budget?"

    # Act
    out = improvise(q, "E012", "Kevin Malone").lower()

    # Assert
    assert "hawaii" in out and "retreat" in out
    assert "don't know" not in out and "don't recall" not in out


def test_fast_engine_uses_what_the_character_knows_about_a_mentioned_coworker() -> None:
    # Arrange / Act
    out = improvise("Tell me about Angela.", "E012", "Kevin Malone").lower()

    # Assert
    assert "angela" in out and "scolds" in out


def test_fast_engine_truthful_alibi_only_cites_the_persons_real_log_lines() -> None:
    # Arrange
    sess = _build_session(DATA, seed=4, culprit_id="E012")
    decoy = next(e for e in sess.events_by_emp if e != "E012")

    # Act
    alibi = truthful_alibi(sess.events_by_emp[decoy])

    # Assert
    assert any(ev.description in alibi for ev in sess.events_by_emp[decoy])


def test_mystery_spy_culprit_confesses_after_two_confrontations_and_innocents_never_do() -> None:
    # Arrange
    reshuffle_mystery_case(DATA, seed=21, culprit_id="E025", decoy_ids=["E009", "E011", "E003"])
    sess = get_session(DATA)
    world = get_world(DATA, session_id=MYSTERY_CASE_ID)

    # Act
    for emp in ("E025", "E009", "E011", "E003"):
        rows = [t for t in sess.case["timeline"] if t["employee_id"] == emp]
        hist = []
        for row in (rows * 2)[:2]:
            q = f"Explain {row['description']}"
            res = answer_with_meta(emp, q, hist, data_dir=DATA, session_id=MYSTERY_CASE_ID)
            hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": res["answer"]}]

    # Assert
    assert world.get_agent("E025").caught
    assert not any(world.get_agent(e).caught for e in ("E009", "E011", "E003"))


def test_mystery_spy_red_herring_admits_only_its_own_unrelated_secret() -> None:
    # Arrange: find the concealing decoy
    reshuffle_mystery_case(DATA, seed=22, culprit_id="E005", decoy_ids=["E010", "E003", "E012"])
    sess = get_session(DATA)
    conceal = next(e for e, st in sess.decoy_stances.items() if st == "innocent_concealing")
    secret_kw = PERSONAS[conceal].secret_kw[0]

    # Act
    hist = []
    last = ""
    for _ in range(4):
        q = f"Tell me about {secret_kw}."
        last = answer_with_meta(conceal, q, hist, data_dir=DATA, session_id=MYSTERY_CASE_ID)["answer"]
        hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": last}]

    # Assert
    assert "never gave paperplex anything" in last.lower() or "private" in last.lower()
    assert not get_world(DATA, session_id=MYSTERY_CASE_ID).get_agent(conceal).caught


def test_fast_engine_reply_latency_stays_in_single_digit_milliseconds() -> None:
    # Arrange
    reshuffle_mystery_case(DATA, seed=30, culprit_id="E007", decoy_ids=["E009", "E011", "E003"])
    get_world(DATA, session_id=MYSTERY_CASE_ID).get_agent("E007")
    samples = []

    # Act
    for q in ["How was your week?", "Who do you think did it?", "Where were you that night?", "Do you like jello?"] * 10:
        t0 = time.perf_counter()
        answer_with_meta("E007", q, [], data_dir=DATA, session_id=MYSTERY_CASE_ID)
        samples.append((time.perf_counter() - t0) * 1000)

    # Assert: threshold is generous for slow CI; measured p95 is about 1 ms
    assert statistics.median(samples) < 10
    assert max(samples) < 50
