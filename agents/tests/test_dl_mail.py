"""Neural mail classifier + ensemble: quality gates recorded at training time, interface parity, Shield integration."""

from __future__ import annotations

import json

from agents.dl import mail_cnn
from agents.dl.mail_cnn import EnsembleMailClassifier, NeuralMailClassifier
from detect.mail_ml import MailTextClassifier, load_best_classifier


def test_dl_mail_shipped_ensemble_beats_tfidf_on_unseen_mystery_mail():
    m = json.loads((mail_cnn.MODEL_DIR / "mail_cnn.json").read_text(encoding="utf-8"))
    r = m["results"]
    assert m["beats_baseline"]
    assert r["mystery_unseen"]["ensemble"]["auc"] > r["mystery_unseen"]["tfidf"]["auc"]
    assert r["paraphrase"]["ensemble"]["auc"] >= r["paraphrase"]["tfidf"]["auc"]


def test_dl_mail_neural_scores_secretive_exfil_above_benign_work_mail():
    nn = NeuralMailClassifier.load()
    exfil = nn.predict_proba("Quick one", "Pricing sheet attached, confidential, do not forward this to anyone.")
    benign = nn.predict_proba("Lunch on Friday?", "Hey team, anyone up for lunch at 12:30 this Friday?")
    assert exfil > 0.5 > benign


def test_dl_mail_ensemble_has_the_same_interface_as_the_tfidf_classifier():
    clf = load_best_classifier(42)
    assert isinstance(clf, EnsembleMailClassifier)
    p = clf.predict_proba("Urgent", "Verify your password now")
    sig = clf.make_signal("Urgent", "Verify your password now")
    assert 0.0 <= p <= 1.0 and sig.name == "text_model" and sig.weight >= 0.0
    assert hasattr(MailTextClassifier, "predict_proba") and clf.predict_proba("", "") == 0.0


def test_dl_mail_inference_is_fast():
    import time
    nn = NeuralMailClassifier.load()
    t0 = time.perf_counter()
    for _ in range(100):
        nn.predict_proba("Re: sample sheet", "Confidential pricing figures attached, keep this quiet.")
    assert (time.perf_counter() - t0) / 100 * 1000 < 2.0


def test_dl_mail_missing_weights_returns_plain_tfidf(tmp_path, monkeypatch):
    monkeypatch.setattr(mail_cnn, "MODEL_DIR", tmp_path)
    assert isinstance(load_best_classifier(42), MailTextClassifier)
