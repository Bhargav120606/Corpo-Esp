"""SQLite store: persistence, restore after restart, privacy of unfinished sessions, async transcript writes."""

from __future__ import annotations

from pathlib import Path

from agents import mystery
from agents.mystery import evaluate_mystery_accusation, get_mystery_case, get_session, reshuffle_mystery_case
from agents.store import Store, get_store, reset_store

DATA = Path("data/generated")


def _fresh_process(monkeypatch, db_path: str) -> None:
    """Simulate a restart: drop in-memory session registries and reopen the database."""
    mystery._MYSTERY_STORE.clear()
    reset_store()
    monkeypatch.setenv("GAME_DB_PATH", db_path)


def test_store_session_restored_after_restart_with_same_spy_and_mails(tmp_path, monkeypatch):
    # Arrange
    db = str(tmp_path / "game.db")
    _fresh_process(monkeypatch, db)
    reshuffle_mystery_case(DATA, seed=77)
    before = get_session(DATA)
    spy, mails = before.culprit_id, [dict(r) for r in before.mails.records]
    # Act
    _fresh_process(monkeypatch, db)
    get_mystery_case(DATA)
    after = get_session(DATA)
    # Assert
    assert after.culprit_id == spy and after.seed == 77
    assert after.mails.records == mails
    assert after.pk == before.pk


def test_store_restore_with_explicit_culprit_rebuilds_identical_case(tmp_path, monkeypatch):
    db = str(tmp_path / "g.db")
    _fresh_process(monkeypatch, db)
    reshuffle_mystery_case(DATA, seed=9, culprit_id="E016", decoy_ids=["E003", "E004", "E005"])
    case_before = get_session(DATA).case
    _fresh_process(monkeypatch, db)
    get_mystery_case(DATA)
    assert get_session(DATA).case == case_before


def test_store_history_hides_spy_until_the_case_has_an_outcome():
    reshuffle_mystery_case(DATA, seed=5)
    st = get_store()
    assert "spy" not in st.public_history()[0]
    sess = get_session(DATA)
    evaluate_mystery_accusation(sess.culprit_id, "accuse", [], False, True, DATA)
    done = st.public_history()[0]
    assert done["spy"] == sess.culprit_id and done["outcome"] != "in_progress"


def test_store_transcripts_are_written_off_the_hot_path_and_readable_after_flush():
    from agents import suspect
    reshuffle_mystery_case(DATA, seed=5)
    sess = get_session(DATA)
    emp = sess.case["persons_of_interest"][0]["employee_id"]
    suspect.answer_with_meta(emp, "Where were you that night?", [], DATA, "CASE-MYSTERY")
    suspect.answer_with_meta(emp, "What did you email?", [], DATA, "CASE-MYSTERY")
    get_store().flush()
    rows = get_store().transcripts(sess.pk, emp)
    assert [r["turn"] for r in rows] == [1, 2] and all(r["answer"] for r in rows)


def test_store_phrase_pool_ignores_duplicates_and_filters_by_role():
    st = Store(":memory:")
    n = st.add_phrases([("spy", "bluster", "body", "a b c"), ("spy", "bluster", "body", "a b c"), ("decoy", "bluster", "body", "x")])
    assert n == 2 and st.get_phrases("spy", "bluster", "body") == ["a b c"]


def test_store_disabled_mode_is_a_noop(monkeypatch):
    monkeypatch.setenv("GAME_DB_PATH", "off")
    reset_store()
    st = get_store()
    assert not st.enabled and st.public_history() == [] and st.get_phrases("spy", "x", "y") == []
