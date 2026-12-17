"""Common detector interface and Alert data structure."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol

import pandas as pd

from detect.loader import LogDataset


@dataclass
class Alert:
    """Normalized alert matching the shared Section 5.2 contract."""

    detector: str
    detector_type: str  # "rule" | "isolation_forest" | "autoencoder"
    severity: str  # "low" | "medium" | "high" | "critical"
    score: float
    employee_id: str
    event_ids: list[str]
    first_seen: str
    last_seen: str
    title: str
    explanation: str
    alert_id: str = field(default="")

    def to_dict(self) -> dict[str, Any]:
        """Serialize alert to the exact JSON schema in Section 5.2."""
        return {
            "alert_id": self.alert_id,
            "detector": self.detector,
            "detector_type": self.detector_type,
            "severity": self.severity,
            "score": round(float(self.score), 4),
            "employee_id": self.employee_id,
            "event_ids": list(self.event_ids),
            "first_seen": self.first_seen,
            "last_seen": self.last_seen,
            "title": self.title,
            "explanation": self.explanation,
        }


class Detector(Protocol):
    """Protocol implemented by all rule and ML detectors."""

    name: str
    detector_type: str

    def detect(
        self,
        dataset: LogDataset,
        features: pd.DataFrame | None = None,
    ) -> list[Alert]:
        """Run detection and return a list of Alert objects."""
        ...
