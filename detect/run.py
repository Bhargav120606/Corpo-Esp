"""CLI runner that executes all detectors, merges alerts, and writes outputs."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from detect.base import Alert, Detector
from detect.evaluate import evaluate_alerts
from detect.features import build_daily_features
from detect.loader import load_logs
from detect.mail_shield import score_emails
from detect.ml_autoencoder import AutoencoderDetector
from detect.ml_isolation import IsolationForestDetector
from detect.rules import get_rule_detectors

SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def _assign_severity(score: float, rule_ml_agree: bool = False) -> str:
    if rule_ml_agree or score > 0.9:
        return "critical"
    if score > 0.75:
        return "high"
    if score > 0.5:
        return "medium"
    return "low"


def merge_and_rank_alerts(raw_alerts: list[Alert]) -> list[Alert]:
    """Deduplicate identical alerts, promote rule+ML agreements, sort, and number."""
    # 1. Deduplicate exact (employee_id, event_ids_set, detector_type) keeping highest score.
    dedup_map: dict[tuple[str, frozenset[str], str], Alert] = {}
    for alert in raw_alerts:
        key = (alert.employee_id, frozenset(alert.event_ids), alert.detector_type)
        existing = dedup_map.get(key)
        if existing is None or alert.score > existing.score:
            dedup_map[key] = alert

    alerts = list(dedup_map.values())

    # 2. Check rule <-> ML agreement (same employee + overlapping event_ids).
    rule_alerts = [a for a in alerts if a.detector_type == "rule"]
    ml_alerts = [a for a in alerts if a.detector_type in {"isolation_forest", "autoencoder"}]

    agreed_ids: set[int] = set()
    for r in rule_alerts:
        r_ev = set(r.event_ids)
        for m in ml_alerts:
            if r.employee_id == m.employee_id and (r_ev & set(m.event_ids)):
                agreed_ids.add(id(r))
                agreed_ids.add(id(m))

    for a in alerts:
        a.severity = _assign_severity(a.score, rule_ml_agree=(id(a) in agreed_ids))

    # 3. Sort by severity, then first_seen, then score descending.
    alerts.sort(
        key=lambda a: (
            SEVERITY_ORDER.get(a.severity, 99),
            a.first_seen,
            -a.score,
        )
    )

    # 4. Number alerts A-0001, A-0002, ...
    for idx, alert in enumerate(alerts, start=1):
        alert.alert_id = f"A-{idx:04d}"

    return alerts


def run_detection(
    data_dir: str | Path,
    out_path: str | Path,
    eval_out_path: str | Path | None = None,
    seed: int = 42,
    model_report_path: str | Path | None = "output/model_report.json",
    mail_out_path: str | Path | None = None,
) -> tuple[list[dict], dict | None]:
    """Run all rule, ML, and email detectors and write alerts, mail_scores, and eval."""
    dataset = load_logs(data_dir)
    features = build_daily_features(dataset)

    detectors: list[Detector] = [
        *get_rule_detectors(),
        IsolationForestDetector(seed=seed),
        AutoencoderDetector(seed=seed, report_path=model_report_path),
    ]

    raw_alerts: list[Alert] = []
    for detector in detectors:
        raw_alerts.extend(detector.detect(dataset, features=features))

    mail_scores, mail_alerts = score_emails(dataset, seed=seed)
    raw_alerts.extend(mail_alerts)

    ranked = merge_and_rank_alerts(raw_alerts)
    alert_dicts = [a.to_dict() for a in ranked]

    out_file = Path(out_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(alert_dicts, indent=2), encoding="utf-8")

    if mail_out_path is not None:
        mail_file = Path(mail_out_path)
        mail_file.parent.mkdir(parents=True, exist_ok=True)
        mail_file.write_text(json.dumps(mail_scores, indent=2), encoding="utf-8")

    eval_result: dict | None = None
    gt_file = Path(data_dir) / "ground_truth.json"
    if eval_out_path is not None and gt_file.exists():
        eval_result = evaluate_alerts(alert_dicts, gt_file, mail_scores=mail_scores)
        eval_file = Path(eval_out_path)
        eval_file.parent.mkdir(parents=True, exist_ok=True)
        eval_file.write_text(json.dumps(eval_result, indent=2), encoding="utf-8")

    return alert_dicts, eval_result


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Branch Shield Forensics detectors")
    parser.add_argument("--data", required=True, help="Directory containing generated CSVs")
    parser.add_argument("--out", required=True, help="Output path for alerts.json")
    parser.add_argument("--eval-out", default=None, help="Output path for eval.json")
    parser.add_argument(
        "--mail-out",
        default="output/mail_scores.json",
        help="Output path for mail_scores.json",
    )
    parser.add_argument("--seed", type=int, default=42, help="Random seed for ML detectors")
    args = parser.parse_args()

    alerts, eval_res = run_detection(
        data_dir=args.data,
        out_path=args.out,
        eval_out_path=args.eval_out,
        seed=args.seed,
        mail_out_path=args.mail_out,
    )
    print(f"Generated {len(alerts)} alerts -> {args.out}")
    if eval_res is not None:
        print(
            f"Eval: {eval_res['cases_detected']}/{eval_res['cases_total']} cases, "
            f"decoys flagged: {eval_res['decoys_flagged']}/{eval_res['decoys_total']}, "
            f"precision={eval_res['precision']}, recall={eval_res['recall']}, "
            f"mail_recall={eval_res.get('mail_phishing_recall')}, "
            f"mail_decoys={eval_res.get('mail_decoys_flagged')}, "
            f"mail_precision={eval_res.get('mail_precision')}"
        )


if __name__ == "__main__":
    main()
