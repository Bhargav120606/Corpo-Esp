"""Evaluate detection alerts against ground_truth.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def _is_email_gt_entry(item: dict[str, Any]) -> bool:
    case_id = str(item.get("case_id", ""))
    return case_id.startswith("P-") or "email_event_ids" in item


def _gt_email_ids(item: dict[str, Any]) -> set[str]:
    ids = item.get("email_event_ids")
    if ids is None:
        ids = item.get("event_ids", [])
    return {str(eid) for eid in ids if eid}


def evaluate_alerts(
    alerts: list[dict[str, Any]],
    ground_truth_path: str | Path,
    mail_scores: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute CP1 leak metrics and CP2 mail phishing/impersonation metrics."""
    gt_items: list[dict[str, Any]] = json.loads(
        Path(ground_truth_path).read_text(encoding="utf-8")
    )

    leak_gt = [item for item in gt_items if not _is_email_gt_entry(item)]
    mail_gt = [item for item in gt_items if _is_email_gt_entry(item)]

    leak_alerts = [a for a in alerts if a.get("detector_type") != "email_shield"]
    real_cases = [c for c in leak_gt if not c.get("is_decoy", False)]
    decoys = [c for c in leak_gt if c.get("is_decoy", False)]

    cases_detected = 0
    for case in real_cases:
        culprit = case.get("culprit_employee_id")
        case_events = set(case.get("event_ids", []))
        hit = any(
            a.get("employee_id") == culprit and bool(set(a.get("event_ids", [])) & case_events)
            for a in leak_alerts
        )
        if hit:
            cases_detected += 1

    decoys_flagged = 0
    for decoy in decoys:
        decoy_events = set(decoy.get("event_ids", []))
        hit = any(
            a.get("severity") in {"high", "critical"}
            and bool(set(a.get("event_ids", [])) & decoy_events)
            for a in leak_alerts
        )
        if hit:
            decoys_flagged += 1

    high_crit = [a for a in leak_alerts if a.get("severity") in {"high", "critical"}]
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
        "email_shield": {"alerts": 0},
    }
    for a in alerts:
        dtype = a.get("detector_type", "unknown")
        if dtype not in by_detector:
            by_detector[dtype] = {"alerts": 0}
        by_detector[dtype]["alerts"] += 1

    # CP2 email phishing and impersonation evaluation.
    mail_real = [item for item in mail_gt if not item.get("is_decoy", False)]
    mail_decoys = [item for item in mail_gt if item.get("is_decoy", False)]

    if mail_scores is not None:
        flagged_mail_ids = {
            str(entry.get("event_id"))
            for entry in mail_scores
            if entry.get("verdict") in {"phishing", "impersonation"}
        }
    else:
        flagged_mail_ids = {
            str(eid)
            for a in alerts
            if a.get("detector_type") == "email_shield"
            for eid in a.get("event_ids", [])
        }

    expected_mail_ids: set[str] = set()
    for item in mail_real:
        expected_mail_ids |= _gt_email_ids(item)

    if expected_mail_ids:
        mail_phishing_recall = round(len(flagged_mail_ids & expected_mail_ids) / len(expected_mail_ids), 4)
    else:
        mail_phishing_recall = 1.0

    mail_decoys_flagged = 0
    for decoy in mail_decoys:
        if flagged_mail_ids & _gt_email_ids(decoy):
            mail_decoys_flagged += 1

    if flagged_mail_ids:
        if expected_mail_ids:
            mail_precision = round(len(flagged_mail_ids & expected_mail_ids) / len(flagged_mail_ids), 4)
        else:
            mail_precision = 0.0
    else:
        mail_precision = 1.0 if not expected_mail_ids else 0.0

    return {
        "cases_total": len(real_cases),
        "cases_detected": cases_detected,
        "decoys_total": len(decoys),
        "decoys_flagged": decoys_flagged,
        "precision": precision,
        "recall": recall,
        "mail_phishing_recall": mail_phishing_recall,
        "mail_decoys_flagged": mail_decoys_flagged,
        "mail_precision": mail_precision,
        "by_detector": by_detector,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate alerts against ground_truth.json")
    parser.add_argument("--ground-truth", required=True, help="Path to ground_truth.json")
    parser.add_argument("--alerts", required=True, help="Path to alerts.json")
    parser.add_argument("--out", required=True, help="Path to write eval.json")
    parser.add_argument("--mail-scores", default=None, help="Optional path to mail_scores.json")
    args = parser.parse_args()

    alerts = json.loads(Path(args.alerts).read_text(encoding="utf-8"))
    mail_scores = (
        json.loads(Path(args.mail_scores).read_text(encoding="utf-8"))
        if args.mail_scores and Path(args.mail_scores).exists()
        else None
    )
    result = evaluate_alerts(alerts, args.ground_truth, mail_scores=mail_scores)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
