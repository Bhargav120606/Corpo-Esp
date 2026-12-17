"""Unit tests for the detect package using a deterministic sample dataset."""

from __future__ import annotations

import json
from pathlib import Path

from detect.evaluate import evaluate_alerts
from detect.features import FEATURE_COLUMNS, build_daily_features
from detect.loader import load_logs
from detect.ml_autoencoder import AutoencoderDetector
from detect.ml_isolation import IsolationForestDetector
from detect.rules import (
    AfterHoursDownloadRule,
    AfterHoursPrintRule,
    ExfilNetworkRule,
    ExternalConfidentialEmailRule,
    SuspiciousLoginRule,
    UsbConfidentialCopyRule,
)
from detect.run import run_detection

SAMPLE_DIR = Path(__file__).parent / "sample"


def test_loader_and_features() -> None:
    dataset = load_logs(SAMPLE_DIR)
    assert len(dataset.employees) == 5
    assert "employee_id" in dataset.network_logs.columns
    assert not dataset.network_logs["employee_id"].isna().any()

    features = build_daily_features(dataset)
    assert not features.empty
    for col in FEATURE_COLUMNS:
        assert col in features.columns

    e003_leak = features[(features["employee_id"] == "E003") & (features["date"] == "2026-12-03")]
    assert len(e003_leak) == 1
    assert e003_leak.iloc[0]["confidential_downloads"] >= 50
    assert e003_leak.iloc[0]["usb_mb_copied"] > 200


def test_all_rules_fire_on_leak_and_ignore_normal() -> None:
    dataset = load_logs(SAMPLE_DIR)

    for rule_cls in (
        AfterHoursDownloadRule,
        ExternalConfidentialEmailRule,
        UsbConfidentialCopyRule,
        AfterHoursPrintRule,
        ExfilNetworkRule,
        SuspiciousLoginRule,
    ):
        alerts = rule_cls().detect(dataset)
        assert len(alerts) >= 1, f"{rule_cls.__name__} failed to fire on sample leak"
        assert all(a.employee_id == "E003" for a in alerts), (
            f"{rule_cls.__name__} fired false positive on normal employee"
        )
        assert all(len(a.event_ids) > 0 for a in alerts)


def test_ml_detectors_and_end_to_end_run(tmp_path: Path) -> None:
    dataset = load_logs(SAMPLE_DIR)
    features = build_daily_features(dataset)

    iso_alerts = IsolationForestDetector(seed=42, contamination=0.07).detect(dataset, features)
    assert any(a.employee_id == "E003" for a in iso_alerts)

    report_file = tmp_path / "model_report.json"
    ae_alerts = AutoencoderDetector(
        seed=42, contamination=0.07, epochs=30, report_path=report_file
    ).detect(dataset, features)
    assert any(a.employee_id == "E003" for a in ae_alerts)
    assert report_file.exists()

    alerts_out = tmp_path / "alerts.json"
    eval_out = tmp_path / "eval.json"
    alerts, eval_res = run_detection(
        data_dir=SAMPLE_DIR,
        out_path=alerts_out,
        eval_out_path=eval_out,
        seed=42,
        model_report_path=report_file,
    )
    assert alerts_out.exists()
    assert eval_out.exists()
    assert len(alerts) >= 6
    assert alerts[0]["alert_id"] == "A-0001"
    assert alerts[0]["severity"] == "critical"

    assert eval_res is not None
    assert eval_res["cases_total"] == 1
    assert eval_res["cases_detected"] == 1
    assert eval_res["decoys_total"] == 1
    assert eval_res["decoys_flagged"] == 0

    re_eval = evaluate_alerts(json.loads(alerts_out.read_text(encoding="utf-8")), SAMPLE_DIR / "ground_truth.json")
    assert re_eval["recall"] == 1.0
