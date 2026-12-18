"""Keep tests off the real game database: every test run uses a fresh in-memory SQLite store."""

import pytest

from agents.store import reset_store


@pytest.fixture(autouse=True)
def _memory_db(monkeypatch):
    monkeypatch.setenv("GAME_DB_PATH", ":memory:")
    reset_store()
    yield
    reset_store()
