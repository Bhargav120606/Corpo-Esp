"""Neural mail generator: pooled phrases pass the hard validators, feed mystery mail, and never break restore."""

from __future__ import annotations

from pathlib import Path

from agents import mystery, mystery_mail
from agents.dl import mailgen
from agents.dl.mailgen import load_pool, validate
from agents.mystery import _build_session, get_session, reshuffle_mystery_case
from agents.store import reset_store

DATA = Path("data/generated")


def test_dl_mailgen_every_pooled_phrase_passes_its_role_validator():
    pool = load_pool()
    assert pool and sum(len(v) for v in pool.values()) >= 100
    for key, phrases in pool.items():
        role = key.split("|")[0]
        if role == "bystander":
            role = "decoy"
        assert all(validate(role, p) for p in phrases), key


def test_dl_mailgen_pool_phrases_never_contain_addresses_names_or_filenames():
    for phrases in load_pool().values():
        for p in phrases:
            assert "@" not in p and not any(c.isdigit() for c in p) and ".zip" not in p.lower()


def test_dl_mailgen_decoy_pool_has_no_secrecy_or_pricing_wording():
    for p in load_pool()["decoy|*"]:
        assert not any(k in p.lower() for k in ("confidential", "pricing", "paperplex", "forward", "quiet"))


def test_dl_mailgen_validator_rejects_bad_phrases():
    assert not validate("spy", "Call Dwight about it.")
    assert not validate("decoy", "Pricing figures attached, confidential, do not forward it.")
    assert not validate("concealer", "Keep it quiet, confidential, nothing else.")          # concealer must mention the {kw} topic
    assert not validate("spy", "Pricing numbers attached, confidential, email me at a@b.example.")


def test_dl_mailgen_mystery_mail_uses_the_pool_and_stays_deterministic():
    pool_texts = {p.replace("{kw}", "") for v in load_pool().values() for p in v}
    used = 0
    for seed in range(1, 25):
        a, b = _build_session(DATA, seed), _build_session(DATA, seed)
        assert a.mails.records == b.mails.records
        used += sum(1 for r in a.mails.records if any(r["body_snippet"].startswith(t[:25]) for t in pool_texts if t))
    assert used > 0


def test_dl_mailgen_without_a_pool_the_template_banks_are_used(monkeypatch):
    monkeypatch.setattr(mystery_mail, "_POOL", {})
    sess = _build_session(DATA, 4)
    assert sess.mails.records and all(r["body_snippet"] for r in sess.mails.records)


def test_dl_mailgen_restored_session_shows_stored_mails_when_pool_version_changed(tmp_path, monkeypatch):
    db = str(tmp_path / "g.db")
    monkeypatch.setenv("GAME_DB_PATH", db)
    mystery._MYSTERY_STORE.clear()
    reset_store()
    reshuffle_mystery_case(DATA, seed=31)
    seen = [dict(r) for r in get_session(DATA).mails.records]
    mystery._MYSTERY_STORE.clear()
    reset_store()
    monkeypatch.setattr(mystery, "pool_version", lambda: "changed-pool")
    mystery.get_mystery_case(DATA)
    restored = get_session(DATA).mails.records
    assert [(r["event_id"], r["subject"], r["body_snippet"], r["timestamp"]) for r in restored] == \
           [(r["event_id"], r["subject"], r["body_snippet"], r["timestamp"]) for r in seen]
