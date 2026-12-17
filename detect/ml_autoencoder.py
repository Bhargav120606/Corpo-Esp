"""Deep learning Autoencoder anomaly detector (PyTorch CPU with MLPRegressor fallback)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

from detect.base import Alert
from detect.features import (
    FEATURE_COLUMNS,
    FEATURE_LABELS,
    build_daily_features,
    get_day_event_index,
)
from detect.loader import LogDataset
from detect.ml_isolation import compute_isolation_scores, explain_employee_day_zscores

DEFAULT_CONTAMINATION = 0.01  # Top 1% reconstruction error
DEFAULT_NORMAL_FRACTION = 0.90  # Train on lowest 90% by Isolation Forest score
DEFAULT_EPOCHS = 60


def _severity_from_score(score: float) -> str:
    if score > 0.9:
        return "critical"
    if score > 0.75:
        return "high"
    if score > 0.5:
        return "medium"
    return "low"


def _train_pytorch_autoencoder(
    X_train: np.ndarray,
    X_all: np.ndarray,
    seed: int,
    epochs: int = DEFAULT_EPOCHS,
) -> tuple[np.ndarray, float, str]:
    """Train a small PyTorch CPU autoencoder and return per-row feature squared errors."""
    import torch
    import torch.nn as nn

    torch.manual_seed(seed)
    np.random.seed(seed)

    input_dim = X_train.shape[1]

    class TabularAutoencoder(nn.Module):
        def __init__(self, dim: int) -> None:
            super().__init__()
            self.encoder = nn.Sequential(
                nn.Linear(dim, 16),
                nn.ReLU(),
                nn.Linear(16, 6),
                nn.ReLU(),
            )
            self.decoder = nn.Sequential(
                nn.Linear(6, 16),
                nn.ReLU(),
                nn.Linear(16, dim),
            )

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return self.decoder(self.encoder(x))

    model = TabularAutoencoder(input_dim)
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    criterion = nn.MSELoss()

    train_tensor = torch.tensor(X_train, dtype=torch.float32)
    all_tensor = torch.tensor(X_all, dtype=torch.float32)

    final_loss = 0.0
    model.train()
    for _ in range(epochs):
        optimizer.zero_grad()
        recon = model(train_tensor)
        loss = criterion(recon, train_tensor)
        loss.backward()
        optimizer.step()
        final_loss = float(loss.item())

    model.eval()
    with torch.no_grad():
        all_recon = model(all_tensor).numpy()

    sq_errors = (X_all - all_recon) ** 2
    return sq_errors, final_loss, "pytorch_cpu"


def _train_sklearn_autoencoder(
    X_train: np.ndarray,
    X_all: np.ndarray,
    seed: int,
    epochs: int = 200,
) -> tuple[np.ndarray, float, str]:
    """Fallback autoencoder using scikit-learn MLPRegressor."""
    from sklearn.neural_network import MLPRegressor

    mlp = MLPRegressor(
        hidden_layer_sizes=(16, 6, 16),
        activation="relu",
        max_iter=epochs,
        random_state=seed,
    )
    mlp.fit(X_train, X_train)
    all_recon = mlp.predict(X_all)
    sq_errors = (X_all - all_recon) ** 2
    final_loss = float(mlp.loss_)
    return sq_errors, final_loss, "sklearn_mlp_fallback"


class AutoencoderDetector:
    """Detect anomalous employee-days via Autoencoder reconstruction error."""

    name = "ml_autoencoder"
    detector_type = "autoencoder"

    def __init__(
        self,
        seed: int = 42,
        contamination: float = DEFAULT_CONTAMINATION,
        normal_fraction: float = DEFAULT_NORMAL_FRACTION,
        epochs: int = DEFAULT_EPOCHS,
        report_path: str | Path | None = "output/model_report.json",
    ) -> None:
        self.seed = seed
        self.contamination = contamination
        self.normal_fraction = normal_fraction
        self.epochs = epochs
        self.report_path = Path(report_path) if report_path is not None else None

    def detect(
        self,
        dataset: LogDataset,
        features: pd.DataFrame | None = None,
    ) -> list[Alert]:
        if features is None:
            features = build_daily_features(dataset)
        if len(features) < 10:
            return []

        iso_scores = compute_isolation_scores(features, seed=self.seed)
        cutoff = float(np.quantile(iso_scores, self.normal_fraction))
        normal_mask = iso_scores <= cutoff
        if int(normal_mask.sum()) < 5:
            normal_mask = np.ones(len(features), dtype=bool)

        X_raw = features[FEATURE_COLUMNS].to_numpy(dtype=float)
        scaler = StandardScaler()
        scaler.fit(X_raw[normal_mask])
        X_all = scaler.transform(X_raw)
        X_train = X_all[normal_mask]

        try:
            sq_errors, final_loss, backend = _train_pytorch_autoencoder(
                X_train, X_all, seed=self.seed, epochs=self.epochs
            )
            epochs_ran = self.epochs
        except ImportError:
            sq_errors, final_loss, backend = _train_sklearn_autoencoder(
                X_train, X_all, seed=self.seed
            )
            epochs_ran = 200

        mse_per_row = sq_errors.mean(axis=1)
        threshold = float(np.quantile(mse_per_row, 1.0 - self.contamination))
        max_err = float(mse_per_row.max())

        flagged_indices = [i for i, err in enumerate(mse_per_row) if err >= threshold]

        if self.report_path is not None:
            self.report_path.parent.mkdir(parents=True, exist_ok=True)
            report = {
                "backend": backend,
                "architecture": f"{len(FEATURE_COLUMNS)}-16-6-16-{len(FEATURE_COLUMNS)}",
                "epochs": epochs_ran,
                "seed": self.seed,
                "total_rows": int(len(features)),
                "train_rows": int(normal_mask.sum()),
                "final_loss": round(final_loss, 6),
                "threshold": round(threshold, 6),
                "flagged_rows": len(flagged_indices),
            }
            self.report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

        day_events = get_day_event_index(dataset)
        alerts: list[Alert] = []

        for idx in flagged_indices:
            err = float(mse_per_row[idx])
            row = features.iloc[idx]
            emp_id = str(row["employee_id"])
            date_str = str(row["date"])

            rel = (err - threshold) / max(max_err - threshold, 1e-9)
            score = min(0.92, max(0.60, 0.62 + 0.30 * rel))

            # Combine reconstruction error per feature with employee baseline z-scores
            z_feats = explain_employee_day_zscores(features, idx, top_k=3)
            if z_feats:
                feat_desc = ", ".join(
                    f"{FEATURE_LABELS.get(col, col)} ({val:.0f}, {z:.1f}x std)"
                    for col, z, val in z_feats
                )
            else:
                top_err_idx = np.argsort(sq_errors[idx])[::-1][:3]
                feat_desc = ", ".join(
                    FEATURE_LABELS.get(FEATURE_COLUMNS[i], FEATURE_COLUMNS[i])
                    for i in top_err_idx
                )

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
                    title=f"Anomalous daily pattern for {emp_id} on {date_str} (Autoencoder)",
                    explanation=(
                        f"Autoencoder reconstruction error ({err:.2f} vs threshold {threshold:.2f}) "
                        f"flagged employee {emp_id} on {date_str}, driven by {feat_desc}."
                    ),
                )
            )
        return alerts
