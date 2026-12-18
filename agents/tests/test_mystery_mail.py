"""Mystery Spy persona mail: randomization, anti-giveaway, Shield scoring, and in-voice answers."""

from __future__ import annotations

from pathlib import Path

import pytest

from agents import suspect
from agents.mystery import (
    MYSTERY_CASE_ID,
    _build_session,
    get_mystery_mail,
    get_session,
    inspect_mystery_mail,
    reshuffle_mystery_case,
)
from agents.mystery_mail import in_leak_window, is_mail_question

DATA = Path("data/generated")
FORBIDDEN = {"role", "roles", "culprit", "culprit_id", "stance", "key"}


@pytest.fixture(autouse=True)
def _llm_off(monkeypatch):
    monkeypatch.delenv("AGENT_LLM_MODE", raising=False)


def test_mystery_mail_same_seed_is_deterministic():
    # Arrange / Act
    a = _build_session(DATA, 11, culprit_id="E006", decoy_ids=["E021", "E030", "E028"])
    b = _build_session(DATA, 11, culprit_id="E006", decoy_ids=["E021", "E030", "E028"])
    # Assert
    assert a.mails.records == b.mails.records


def test_mystery_mail_different_seeds_change_the_mails():
    a = _build_session(DATA, 11, culprit_id="E006", decoy_ids=["E021", "E030", "E028"])
    b = _build_session(DATA, 12, culprit_id="E006", decoy_ids=["E021", "E030", "E028"])
    assert [r["subject"] + r["timestamp"] for r in a.mails.records] != [r["subject"] + r["timestamp"] for r in b.mails.records]


@pytest.mark.parametrize("culprit", ["E002", "E010", "E016", "E030"])
def test_mystery_mail_spy_sends_suspicious_mail_inside_leak_window(culprit):
    # Arrange
    others = [e for e in ("E003", "E004", "E005", "E006") if e != culprit][:3]
    # Act
    sess = _build_session(DATA, 5, culprit_id=culprit, decoy_ids=others)
    spy = [r for r in sess.mails.records if sess.mails.roles[r["event_id"]] == "spy"]
    # Assert
    assert 2 <= len(spy) <= 4 and all(r["employee_id"] == culprit for r in spy)
    assert any(in_leak_window(r["timestamp"], sess.method) for r in spy)
    assert not any(in_leak_window(r["timestamp"], sess.method) for r in sess.mails.records if sess.mails.roles[r["event_id"]] != "spy")


def test_mystery_mail_michael_never_sends_mail():
    for seed in range(1, 40):
        sess = _build_session(DATA, seed)
        assert all(r["employee_id"] != "E001" for r in sess.mails.records)


def test_mystery_mail_public_records_carry_no_role_or_culprit_flag():
    sess = _build_session(DATA, 3)
    public = get_mystery_mail(DATA)
    assert not any(FORBIDDEN & set(row) for row in public)
    assert not any(FORBIDDEN & set(row) for row in sess.mails.public())


def test_mystery_mail_shield_scores_every_mail_with_real_verdicts():
    reshuffle_mystery_case(DATA, seed=9)
    rows = get_mystery_mail(DATA)
    assert rows and all(0.0 <= r["risk"] <= 1.0 for r in rows)
    assert {r["verdict"] for r in rows} <= {"safe", "suspicious", "phishing", "impersonation"}
    assert any(r["verdict"] != "safe" for r in rows)


def test_mystery_mail_inspect_returns_headers_and_signals_and_unknown_id_is_none():
    reshuffle_mystery_case(DATA, seed=9)
    first = get_mystery_mail(DATA)[0]
    detail = inspect_mystery_mail(first["event_id"], DATA)
    assert detail["headers"]["from_address"] == first["from_address"]
    assert "signals" in detail and "domain_info" in detail
    assert inspect_mystery_mail("m-mail-999", DATA) is None


def test_mystery_mail_concealer_and_spy_risk_bands_overlap():
    # Arrange: sample sessions, compare each concealer's riskiest mail with the spy's.
    reshuffle_mystery_case(DATA, seed=21)
    spy_max, conceal_max = [], []
    from agents.mystery import _personal_map
    from agents.mystery_mail import score_with_shield
    for seed in range(30, 50):
        sess = _build_session(DATA, seed)
        scores = score_with_shield(sess.mails, sess.directory, _personal_map(DATA))
        by = {}
        for r in sess.mails.records:
            by[r["employee_id"]] = max(by.get(r["employee_id"], 0.0), scores[r["event_id"]]["risk"])
        spy_max.append(by[sess.culprit_id])
        conceal_max += [by[d] for d, st in sess.decoy_stances.items() if st == "innocent_concealing"]
    # Assert: bands overlap (the min of one is below the max of the other, and vice versa)
    assert min(spy_max) < max(conceal_max) and min(conceal_max) < max(spy_max)


@pytest.mark.parametrize("text,expected", [
    ("What did you email recently?", True),
    ("Why did you send that attachment?", True),
    ("Where were you last night?", False),
    ("Do you like the coffee machine?", False),
])
def test_mystery_mail_question_detection(text, expected):
    assert is_mail_question(text) is expected


def test_mystery_mail_characters_answer_from_their_own_mail_in_milliseconds():
    # Arrange
    import time
    reshuffle_mystery_case(DATA, seed=3)
    sess = get_session(DATA)
    # Act / Assert: every cast member replies fast, in text, without stance names or "I don't know"
    for poi in sess.case["persons_of_interest"]:
        t0 = time.perf_counter()
        res = suspect.answer_with_meta(poi["employee_id"], "What did you email recently?", [], DATA, MYSTERY_CASE_ID)
        assert (time.perf_counter() - t0) * 1000 < 50
        low = res["answer"].lower()
        assert res["answer"].strip() and "i don't know" not in low
        assert "guilty" not in low and "innocent_" not in low


def test_mystery_mail_innocent_never_confesses_to_leak_when_asked_about_mail():
    reshuffle_mystery_case(DATA, seed=3)
    sess = get_session(DATA)
    for poi in sess.case["persons_of_interest"]:
        if poi["employee_id"] == sess.culprit_id:
            continue
        hist = []
        for q in ("What did you email recently?", "Why did you send that attachment so late at night?", "Did you mail PaperPlex the pricing?"):
            res = suspect.answer_with_meta(poi["employee_id"], q, hist, DATA, MYSTERY_CASE_ID)
            hist += [{"role": "investigator", "text": q}, {"role": "suspect", "text": res["answer"]}]
            assert "i leaked" not in res["answer"].lower() and "it was me" not in res["answer"].lower()
