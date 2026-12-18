"""Learned difficulty model + sampler: accuracy gate, fairness of the spy marginal, API/engine wiring."""

from __future__ import annotations

import json
import random
from collections import Counter
from pathlib import Path

import numpy as np
import pytest

from agents.dl import difficulty as dmod
from agents.dl.difficulty import auto_target, features, get_model, pick_case
from agents.mystery import _build_session, eligible_spies, get_session, reshuffle_mystery_case

DATA = Path("data/generated")


def test_dl_difficulty_shipped_model_ranks_held_out_sessions_and_beats_mean_baseline():
    m = json.loads((dmod.MODEL_DIR / "difficulty.json").read_text(encoding="utf-8"))
    assert m["beats_baseline"] and m["val_spearman"] >= 0.5 and m["val_mae"] < m["baseline_mae"]


def test_dl_difficulty_features_have_the_expected_shape_and_are_finite():
    f = features(_build_session(DATA, 7))
    assert f.shape == (dmod.N_FEATURES,) and np.isfinite(f).all()


def test_dl_difficulty_hard_cases_are_predicted_harder_than_easy_cases_for_the_same_spy():
    model = get_model()
    rng_e, rng_h = random.Random(1), random.Random(1)       # same spy draw, different difficulty target
    easy = [model.predict(features(_build_session(DATA, s, culprit_id=c, decoy_ids=d))) for s, c, d, _ in (pick_case(DATA, "easy", rng_e) for _ in range(8))]
    hard = [model.predict(features(_build_session(DATA, s, culprit_id=c, decoy_ids=d))) for s, c, d, _ in (pick_case(DATA, "hard", rng_h) for _ in range(8))]
    assert np.mean(hard) > np.mean(easy)


def test_dl_difficulty_spy_marginal_stays_uniform_and_michael_never_chosen():
    rng = random.Random(5)
    spies = eligible_spies(DATA)
    picks = Counter(pick_case(DATA, "hard", rng, candidates=4)[1] for _ in range(580))
    assert "E001" not in picks and len(picks) >= 27
    assert max(picks.values()) / 580 < 0.08            # uniform would be 1/29 = 0.034


def test_dl_difficulty_reshuffle_with_difficulty_records_it_and_builds_a_valid_case():
    case = reshuffle_mystery_case(DATA, difficulty="hard")
    sess = get_session(DATA)
    assert sess.difficulty is not None and len(case["persons_of_interest"]) == 4 and sess.culprit_id != "E001"


def test_dl_difficulty_without_argument_keeps_the_original_uniform_behaviour():
    reshuffle_mystery_case(DATA, seed=5)
    assert get_session(DATA).difficulty is None


@pytest.mark.parametrize("rate,expected", [(None, "normal"), (0.9, "hard"), (0.1, "easy"), (0.5, "normal")])
def test_dl_difficulty_auto_target_adapts_to_recent_win_rate(rate, expected):
    assert auto_target(rate) == expected


def test_dl_difficulty_missing_model_falls_back_to_a_plain_random_case(monkeypatch):
    monkeypatch.setattr(dmod, "_MODEL", None)
    monkeypatch.setattr(dmod, "_LOADED", True)
    seed, culprit, decoys, pred = pick_case(DATA, "hard")
    assert culprit != "E001" and len(decoys) == 3 and pred == 0.5
    dmod._LOADED = False
