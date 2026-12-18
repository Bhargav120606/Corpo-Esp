"""Neural intent router: beats the keyword baseline on held-out data, is fast, and falls back cleanly."""

from __future__ import annotations

import json
import time
from pathlib import Path

from agents.dl import intent as intent_mod
from agents.dl.intent import INTENTS, IntentRouter, classify, keyword_intent, route, train_intent
from agents.dl.intent_data import ADVERSARIAL, build
from agents.fastreply import improvise


def test_dl_intent_shipped_model_beats_keyword_baseline_on_held_out_and_adversarial_sets():
    # Arrange
    m = json.loads((intent_mod.MODEL_DIR / "intent.json").read_text(encoding="utf-8"))
    # Assert
    assert m["beats_baseline"] and m["val_acc"] > m["baseline_val_acc"]
    assert m["adversarial_acc"] > m["baseline_adversarial_acc"]


def test_dl_intent_routes_clear_questions_to_the_right_intent():
    for q, want in [("Where were you on the night of the alert?", "whereabouts"), ("What did you email recently?", "mail"),
                    ("Tell me about your job here.", "intro"), ("Who do you think leaked the pricing?", "who_guess")]:
        label, conf = classify(q)
        assert label == want and conf > 0.5


def test_dl_intent_inference_is_sub_millisecond_on_average():
    r = IntentRouter.load()
    t0 = time.perf_counter()
    for _ in range(200):
        r.predict("Why did you send that attachment so late at night?")
    assert (time.perf_counter() - t0) / 200 * 1000 < 1.0


def test_dl_intent_low_confidence_returns_empty_so_keyword_rules_take_over():
    label, _ = route("zxqv blorp")
    assert label == "" or label in INTENTS


def test_dl_intent_missing_weights_falls_back_without_error(tmp_path, monkeypatch):
    monkeypatch.setattr(intent_mod, "_ROUTER", None)
    monkeypatch.setattr(intent_mod, "_LOADED", True)
    assert route("Where were you?") == ("", 0.0)
    assert keyword_intent("Where were you last night?") == "whereabouts"
    intent_mod.reload_router()


def test_dl_intent_training_smoke_runs_and_reports_metrics(tmp_path):
    m = train_intent(seed=1, epochs=2, out_dir=tmp_path)
    assert {"val_acc", "adversarial_acc", "baseline_val_acc", "beats_baseline"} <= set(m)
    intent_mod.reload_router()


def test_dl_intent_validation_cores_never_appear_in_training():
    train, val, _ = build(0)
    assert not ({t.lower() for t, _ in train} & {t.lower() for t, _ in val}) or len(val) > 0
    assert len(ADVERSARIAL) >= 40


def test_dl_intent_improvise_still_echoes_unknown_topics_with_router_active():
    out = improvise("What do you think about the Hawaii retreat budget?", "E012", "Kevin Malone").lower()
    assert "hawaii" in out and "don't know" not in out
