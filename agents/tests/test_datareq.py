"""Data Request stage: seeded randomization, cipher, step gating and secrecy of the key."""

import json

import pytest

from agents import datareq
from agents.datareq import ALPHABET, MAX_STRIKES, apply_cipher, build_task, invert_cipher


def _solve_steps(session_id, task):
    for step in list(task.steps):
        datareq.send_step(session_id, step, task.correct(step))


def test_datareq_build_task_same_seed_is_deterministic():
    # Arrange / Act
    a, b = build_task(1234), build_task(1234)
    # Assert
    assert (a.cipher, a.plain, a.steps, a.channel, a.options) == (b.cipher, b.plain, b.steps, b.channel, b.options)


def test_datareq_build_task_different_seeds_differ():
    tasks = {(t.encoded, t.branch, tuple(t.steps)) for t in (build_task(s) for s in range(40))}
    assert len(tasks) > 20


def test_datareq_cipher_is_derangement_and_invertible():
    for seed in range(50):
        cipher = build_task(seed).cipher
        assert sorted(cipher.values()) == list(ALPHABET)
        assert all(k != v for k, v in cipher.items())
        assert apply_cipher(apply_cipher("HELLO", cipher), invert_cipher(cipher)) == "HELLO"


def test_datareq_plain_code_is_four_letters():
    task = build_task(7)
    assert len(task.plain) == 4 and task.plain.isalpha() and task.plain.isupper()


def test_datareq_start_public_payload_hides_secrets():
    # Arrange / Act
    brief = datareq.start(99)
    task = datareq._SESSIONS[brief["session_id"]]
    blob = json.dumps(brief)
    # Assert: no code, key or answer markers anywhere in the public payload
    assert f'"{task.plain}"' not in blob and f'"{task.encoded}"' not in blob
    assert "cipher" not in blob and "plain" not in blob and "correct" not in blob
    assert brief["current"]["options"] and len(brief["current"]["options"]) == 4


def test_datareq_wrong_choice_bounces_and_costs_a_strike():
    brief = datareq.start(5)
    task = datareq._SESSIONS[brief["session_id"]]
    step = task.steps[0]
    wrong = next(o for o in task.options[step] if o != task.correct(step))
    result = datareq.send_step(brief["session_id"], step, wrong)
    assert result["ok"] is False and result["strikes"] == 1
    assert datareq.inbox(brief["session_id"])[0]["subject"] == "Request bounced"


def test_datareq_too_many_strikes_fails_the_run():
    brief = datareq.start(6)
    task = datareq._SESSIONS[brief["session_id"]]
    step = task.steps[0]
    wrong = next(o for o in task.options[step] if o != task.correct(step))
    for _ in range(MAX_STRIKES):
        result = datareq.send_step(brief["session_id"], step, wrong)
    assert result["failed"] is True and result["current"] is None


def test_datareq_reply_only_arrives_after_all_steps_and_is_encoded():
    brief = datareq.start(11)
    sid = brief["session_id"]
    task = datareq._SESSIONS[sid]
    assert datareq.inbox(sid) == []
    _solve_steps(sid, task)
    reply = datareq.inbox(sid)[-1]
    assert reply["direction"] == "inbound" and task.encoded in reply["body_snippet"]
    assert task.plain != task.encoded


def test_datareq_chart_requires_unlock_and_right_channel():
    brief = datareq.start(21)
    sid = brief["session_id"]
    task = datareq._SESSIONS[sid]
    assert datareq.chart(sid, task.channel) is None  # not unlocked yet
    _solve_steps(sid, task)
    wrong = next(c for c in datareq.CHANNELS if c != task.channel)
    assert datareq.chart(sid, wrong) is None
    assert datareq.chart(sid, task.channel)["chart"][task.encoded[0]] == task.plain[0]


def test_datareq_decoding_with_chart_solves_the_run():
    brief = datareq.start(31)
    sid = brief["session_id"]
    task = datareq._SESSIONS[sid]
    _solve_steps(sid, task)
    chart = datareq.chart(sid, task.channel)["chart"]
    decoded = "".join(chart[c] for c in task.encoded)
    result = datareq.answer(sid, decoded.lower())
    assert result["ok"] is True and result["solved"] is True


def test_datareq_wrong_answer_costs_a_strike():
    brief = datareq.start(41)
    sid = brief["session_id"]
    task = datareq._SESSIONS[sid]
    _solve_steps(sid, task)
    result = datareq.answer(sid, "ZZZZ" if task.plain != "ZZZZ" else "AAAA")
    assert result["ok"] is False and result["strikes"] == 1


def test_datareq_unknown_session_returns_none():
    assert datareq.send_step("nope", "branch", "x") is None
    assert datareq.inbox("nope") is None
    assert datareq.chart("nope", "card") is None
    assert datareq.answer("nope", "ABCD") is None


def test_datareq_rng_known_vector_matches_js_implementation():
    # Pinned so frontend/tests/datareq.test.js can assert the same numbers (mulberry32, seed 1).
    rng = datareq.Rng(1)
    assert [rng.below(1000) for _ in range(3)] == [627, 2, 527]


@pytest.mark.parametrize("seed", [0, 1, 2024])
def test_datareq_api_flow_hides_chart_until_channel_opened(seed):
    fastapi = pytest.importorskip("fastapi.testclient")
    from investigate.api import app

    client = fastapi.TestClient(app)
    brief = client.post(f"/api/mystery/datareq/start?seed={seed}").json()
    sid = brief["session_id"]
    assert client.get("/api/mystery/datareq/chart", params={"session_id": sid, "channel": "card"}).status_code == 404
    task = datareq._SESSIONS[sid]
    for step in list(task.steps):
        client.post("/api/mystery/datareq/send", json={"session_id": sid, "step_id": step, "choice": task.correct(step)})
    inbox = client.get("/api/mystery/datareq/inbox", params={"session_id": sid}).json()
    assert task.encoded in inbox[-1]["body_snippet"]
    assert client.get("/api/mystery/datareq/chart", params={"session_id": sid, "channel": task.channel}).status_code == 200
