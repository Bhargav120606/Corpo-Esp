"""Isolation Forest anomaly detector over daily per-employee features."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from detect.base import Alert
from detect.features import (
    FEATURE_COLUMNS,
    FEATURE_LABELS,
    build_daily_features,
    get_day_event_index,
)
from detect.loader import LogDataset

DEFAULT_CONTAMINATION = 0.01  # Flag top ~1% most anomalous employee-days


def _severity_from_score(score: float) -> str:
    if score > 0.9:
        return "critical"
    if score > 0.75:
        return "high"
    if score > 0.5:
        return "medium"
    return "low"


def explain_employee_day_zscores(
    features: pd.DataFrame,
    row_idx: int,
    top_k: int = 3,
) -> list[tuple[str, float, float]]:
    """Return top_k (feature_name, z_score, raw_value) deviating above employee baseline."""
    row = features.iloc[row_idx]
    emp_id = row["employee_id"]
    emp_hist = features[features["employee_id"] == emp_id]

    global_std = features[FEATURE_COLUMNS].std(ddof=0).replace(0.0, 1.0)
    z_items: list[tuple[str, float, float]] = []

    for col in FEATURE_COLUMNS:
        val = float(row[col])
        emp_mean = float(emp_hist[col].mean())
        emp_std = float(emp_hist[col].std(ddof=0))
        denom = emp_std if emp_std > 1e-6 else float(global_std[col])
        if denom <= 1e-6:
            denom = 1.0
        z = (val - emp_mean) / denom
        if val > 0 and z > 0.5:
            z_items.append((col, z, val))

    z_items.sort(key=lambda x: x[1], reverse=True)
    return z_items[:top_k]


def compute_isolation_scores(
    features: pd.DataFrame,
    seed: int = 42,
    contamination: float = DEFAULT_CONTAMINATION,
) -> np.ndarray:
    """Fit IsolationForest on standardized features and return anomaly scores (higher = more anomalous)."""
    if features.empty:
        return np.array([], dtype=float)

    X = features[FEATURE_COLUMNS].to_numpy(dtype=float)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    model = IsolationForest(
        n_estimators=200,
        contamination=contamination,
        random_state=seed,
    )
    model.fit(X_scaled)
    # decision_function: higher is normal, lower is anomalous -> negate
    return -model.decision_function(X_scaled)


class IsolationForestDetector:
    """Detect anomalous employee-days using scikit-learn IsolationForest."""

    name = "ml_isolation_forest"
    detector_type = "isolation_forest"

    def __init__(self, seed: int = 42, contamination: float = DEFAULT_CONTAMINATION) -> None:
        self.seed = seed
        self.contamination = contamination

    def detect(
        self,
        dataset: LogDataset,
        features: pd.DataFrame | None = None,
    ) -> list[Alert]:
        if features is None:
            features = build_daily_features(dataset)
        if len(features) < 5:
            return []

        raw_scores = compute_isolation_scores(
            features, seed=self.seed, contamination=self.contamination
        )
        threshold = float(np.quantile(raw_scores, 1.0 - self.contamination))
        min_s = float(raw_scores.min())
        max_s = float(raw_scores.max())
        span = max(max_s - min_s, 1e-9)

        day_events = get_day_event_index(dataset)
        alerts: list[Alert] = []

        for idx, raw_s in enumerate(raw_scores):
            if raw_s < threshold:
                continue
            row = features.iloc[idx]
            emp_id = str(row["employee_id"])
            date_str = str(row["date"])

            # Normalize score into [0.60, 0.92] based on relative position above threshold
            rel = (float(raw_s) - threshold) / max(max_s - threshold, 1e-9)
            score = min(0.92, max(0.60, 0.62 + 0.30 * rel))
            # Overall normalized fallback if max_s == threshold
            if max_s <= threshold:
                score = min(0.90, 0.55 + 0.35 * ((float(raw_s) - min_s) / span))

            top_feats = explain_employee_day_zscores(features, idx, top_k=3)
            if top_feats:
                feat_desc = ", ".join(
                    f"{FEATURE_LABELS.get(col, col)} ({val:.0f}, {z:.1f}x std above baseline)"
                    for col, z, val in top_feats
                )
            else:
                feat_desc = "combined multi-channel daily activity"

            ev_ids, first_seen, last_seen = day_events.get(
                (emp_id, date_str), ([], f"{date_str}T00:00:00+05:30", f"{date_str}T23:59:59+05:30")
            )
            if not ev_ids:
                continue

            alerts.append(
                Alert(
                    detector=self.name,
                    detector_type=self.detector_type,
                    severity=_severity_from_score(score),
                    score=score,
                    employee_id=emp_id,
                    event_ids=ev_ids,
                    first_seen=first_seen,
                    last_seen=last_seen,
                    title=f"Anomalous daily behavior for {emp_id} on {date_str} (Isolation Forest)",
                    explanation=(
                        f"Employee {emp_id} had an anomalous activity profile on {date_str} "
                        f"compared to their own history, driven by {feat_desc}."
                    ),
                )
            )
        return alerts
