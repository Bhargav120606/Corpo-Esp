"""Runtime TF-IDF + LogisticRegression text risk model for email subjects and snippets."""

from __future__ import annotations

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion

from detect.mail_corpus import build_synthetic_corpus
from detect.mail_rules import MailSignal


class MailTextClassifier:
    """Word + character n-gram TF-IDF logistic model trained on synthetic templates."""

    def __init__(self, seed: int = 42) -> None:
        self.seed = seed
        self._vectorizer = FeatureUnion(
            [
                ("word", TfidfVectorizer(ngram_range=(1, 2), lowercase=True, min_df=1)),
                ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), lowercase=True, min_df=1)),
            ]
        )
        self._model = LogisticRegression(random_state=seed, max_iter=1000)
        self._fit_corpus()

    def _fit_corpus(self) -> None:
        texts, labels = build_synthetic_corpus()
        X = self._vectorizer.fit_transform(texts)
        self._model.fit(X, labels)

    def predict_proba(self, subject: str, body_snippet: str) -> float:
        """Return probability in [0.0, 1.0] that the email text is phishing or impersonation."""
        text = f"{subject or ''} {body_snippet or ''}".strip()
        if not text:
            return 0.0
        X = self._vectorizer.transform([text])
        prob = float(self._model.predict_proba(X)[0, 1])
        return round(min(1.0, max(0.0, prob)), 4)

    def make_signal(self, subject: str, body_snippet: str, blend_weight: float = 0.3) -> MailSignal:
        """Score text and return a transparent ``text_model`` signal."""
        prob = self.predict_proba(subject, body_snippet)
        return MailSignal(
            name="text_model",
            weight=round(prob * blend_weight, 4),
            detail=f"TF-IDF text classifier phishing probability {prob:.2f}",
        )


def load_best_classifier(seed: int = 42):
    """Neural + TF-IDF ensemble when trained weights exist (they are only saved if they beat TF-IDF), else TF-IDF alone."""
    base = MailTextClassifier(seed=seed)
    try:
        from agents.dl.mail_cnn import EnsembleMailClassifier, NeuralMailClassifier
    except ImportError:
        return base
    neural = NeuralMailClassifier.load()
    return EnsembleMailClassifier(neural, base) if neural is not None else base
