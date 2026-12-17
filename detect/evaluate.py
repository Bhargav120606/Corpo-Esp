"""Evaluate detection alerts against ground_truth.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def evaluate_alerts(
    alerts: list[dict[str, Any]],
    ground_truth_path: str | Path,
) -> dict[str, Any]:
    """Compute precision, recall, decoy false-positives, and per-detector counts."""
    gt_items: list[dict[str, Any]] = json.loads(
        Path(ground_truth_path).read_text(encoding="utf-8")
    )

    real_cases = [c for c in gt_items if not c.get("is_decoy", False)]
    decoys = [c for c in gt_items if c.get("is_decoy", False)]

    cases_detected = 0
    for case in real_cases:
        culprit = case.get("culprit_employee_id")
        case_events = set(case.get("event_ids", []))
        hit = any(
            a.get("employee_id") == culprit and bool(set(a.get("event_ids", [])) & case_events)
            for a in alerts
        )
        if hit:
            cases_detected += 1

    decoys_flagged = 0
    for decoy in decoys:
        decoy_events = set(decoy.get("event_ids", []))
        hit = any(
            a.get("severity") in {"high", "critical"}
            and bool(set(a.get("event_ids", [])) & decoy_events)
            for a in alerts
        )
        if hit:
            decoys_flagged += 1

    high_crit = [a for a in alerts if a.get("severity") in {"high", "critical"}]
    if high_crit:
        tp = 0
        for a in high_crit:
            a_events = set(a.get("event_ids", []))
            a_emp = a.get("employee_id")
            belongs = any(
                a_emp == c.get("culprit_employee_id")
                and bool(a_events & set(c.get("event_ids", [])))
                for c in real_cases
            )
            if belongs:
                tp += 1
        precision = round(tp / len(high_crit), 4)
    else:
        precision = 1.0 if not real_cases else 0.0

    recall = round(cases_detected / len(real_cases), 4) if real_cases else 1.0

    by_detector: dict[str, dict[str, int]] = {
        "rule": {"alerts": 0},
        "isolation_forest": {"alerts": 0},
        "autoencoder": {"alerts": 0},
    }
    for a in alerts:
        dtype = a.get("detector_type", "unknown")
        if dtype not in by_detector:
            by_detector[dtype] = {"alerts": 0}
        by_detector[dtype]["alerts"] += 1

    return {
        "cases_total": len(real_cases),
        "cases_detected": cases_detected,
        "decoys_total": len(decoys),
        "decoys_flagged": decoys_flagged,
        "precision": precision,
        "recall": recall,
        "by_detector": by_detector,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate alerts against ground_truth.json")
    parser.add_argument("--ground-truth", required=True, help="Path to ground_truth.json")
    parser.add_argument("--alerts", required=True, help="Path to alerts.json")
    parser.add_argument("--out", required=True, help="Path to write eval.json")
    args = parser.parse_args()

    alerts = json.loads(Path(args.alerts).read_text(encoding="utf-8"))
    result = evaluate_alerts(alerts, args.ground_truth)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
