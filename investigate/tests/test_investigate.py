"""Unit and integration tests for the investigate package."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from fastapi.testclient import TestClient

from investigate.api import app
from investigate.build import build_cases
from investigate.correlate import correlate_alerts
from investigate.evidence import GENESIS_HASH, build_evidence_chain, verify_chain
from investigate.loader import load_dataset
from investigate.report import render_case_report
from investigate.scoring import HUMAN_REVIEW_NOTE, score_persons_of_interest
from investigate.timeline import build_timeline

SAMPLE_DIR = Path(__file__).resolve().parent / "sample"
SAMPLE_ALERTS = SAMPLE_DIR / "alerts.json"


def test_loader_resolves_employees_and_network_devices() -> None:
    dataset = load_dataset(SAMPLE_DIR)
    assert "E007" in dataset.employees_by_id
    assert dataset.employee_by_device["D007"] == "E007"
    net_event = dataset.events_by_id["n-00001"]
    assert net_event.source == "network"
    assert net_event.employee_id == "E007"


def test_correlate_merges_within_48h_and_orders_by_severity() -> None:
    with SAMPLE_ALERTS.open("r", encoding="utf-8") as fh:
        alerts = json.load(fh)

    cases = correlate_alerts(alerts)
    assert len(cases) == 3
    assert [c.case_id for c in cases] == ["CASE-001", "CASE-002", "CASE-003"]
    assert cases[0].severity == "critical"
    assert cases[0].employee_ids == ["E007"]
    assert len(cases[0].alerts) == 3
    assert cases[1].severity == "medium"
    assert cases[2].severity == "low"


def test_correlate_splits_alerts_over_48h_apart() -> None:
    alerts = [
        {
            "alert_id": "A-1",
            "severity": "high",
            "score": 0.8,
            "employee_id": "E001",
            "event_ids": ["f-00001"],
            "first_seen": "2026-12-01T10:00:00+05:30",
            "last_seen": "2026-12-01T11:00:00+05:30",
            "title": "First alert",
        },
        {
            "alert_id": "A-2",
            "severity": "medium",
            "score": 0.6,
            "employee_id": "E001",
            "event_ids": ["f-00001"],
            "first_seen": "2026-12-04T10:00:00+05:30",
            "last_seen": "2026-12-04T10:00:00+05:30",
            "title": "Second alert",
        },
    ]
    cases = correlate_alerts(alerts)
    assert len(cases) == 2
    assert cases[0].case_id == "CASE-001"
    assert cases[0].severity == "high"
    assert cases[1].case_id == "CASE-002"
    assert cases[1].severity == "medium"


def test_timeline_includes_context_across_sources() -> None:
    dataset = load_dataset(SAMPLE_DIR)
    with SAMPLE_ALERTS.open("r", encoding="utf-8") as fh:
        alerts = json.load(fh)
    cases = correlate_alerts(alerts)
    timeline = build_timeline(cases[0], dataset)

    sources = {item["source"] for item in timeline}
    assert {"file_access", "email", "usb", "print", "login", "network"} <= sources
    timestamps = [item["timestamp"] for item in timeline]
    assert timestamps == sorted(timestamps)


def test_scoring_weights_and_low_penalty() -> None:
    dataset = load_dataset(SAMPLE_DIR)
    with SAMPLE_ALERTS.open("r", encoding="utf-8") as fh:
        alerts = json.load(fh)
    cases = correlate_alerts(alerts)

    e007_pois = score_persons_of_interest(cases[0], dataset)
    assert len(e007_pois) == 1
    assert e007_pois[0]["employee_id"] == "E007"
    assert e007_pois[0]["confidence"] == 1.0
    assert e007_pois[0]["note"] == HUMAN_REVIEW_NOTE
    assert any("Resigned" in r for r in e007_pois[0]["reasons"])

    e002_pois = score_persons_of_interest(cases[2], dataset)
    assert len(e002_pois) == 1
    # 0.42 * 0.45 - 0.20 = -0.011 -> clamped to 0.0
    assert e002_pois[0]["confidence"] == 0.0


def test_evidence_chain_valid_and_detects_single_byte_tampering(tmp_path: Path) -> None:
    data_copy = tmp_path / "data"
    shutil.copytree(SAMPLE_DIR, data_copy)

    dataset = load_dataset(data_copy)
    with SAMPLE_ALERTS.open("r", encoding="utf-8") as fh:
        alerts = json.load(fh)
    cases = correlate_alerts(alerts)
    chain = build_evidence_chain(cases[0], dataset)

    assert len(chain) == 8
    assert chain[0]["prev_hash"] == GENESIS_HASH
    assert chain[1]["prev_hash"] == chain[0]["sha256"]

    case_obj = {"case_id": cases[0].case_id, "evidence": chain}
    ok = verify_chain(case_obj, data_copy)
    assert ok == {"case_id": "CASE-001", "chain_valid": True, "checked": 8}

    # Tamper with a single byte in an evidence-linked row of file_access.csv (2150 -> 2151).
    fa_path = data_copy / "file_access.csv"
    original = fa_path.read_text(encoding="utf-8")
    tampered = original.replace("download,2150", "download,2151", 1)
    assert tampered != original
    fa_path.write_text(tampered, encoding="utf-8")

    bad = verify_chain(case_obj, data_copy)
    assert bad["chain_valid"] is False
    assert bad["checked"] == 8


def test_build_cases_and_api_endpoints(tmp_path: Path) -> None:
    out_dir = tmp_path / "output"
    out_dir.mkdir()
    cases_path = out_dir / "cases.json"
    shutil.copyfile(SAMPLE_ALERTS, out_dir / "alerts.json")

    cases = build_cases(SAMPLE_DIR, out_dir / "alerts.json", cases_path)
    assert len(cases) == 3
    report_md = render_case_report(cases[0])
    assert "# CASE-001:" in report_md
    assert "## Recommended next steps for the investigator" in report_md

    app.state.data_dir = str(SAMPLE_DIR)
    app.state.output_dir = str(out_dir)
    try:
        client = TestClient(app)

        r_health = client.get("/api/health")
        assert r_health.status_code == 200
        assert r_health.json() == {"status": "ok"}

        r_cases = client.get("/api/cases")
        assert r_cases.status_code == 200
        summaries = r_cases.json()
        assert len(summaries) == 3
        assert summaries[0]["case_id"] == "CASE-001"
        assert summaries[0]["top_person"]["employee_id"] == "E007"
        assert summaries[0]["alert_count"] == 3

        r_detail = client.get("/api/cases/CASE-001")
        assert r_detail.status_code == 200
        assert r_detail.json()["case_id"] == "CASE-001"

        r_report = client.get("/api/cases/CASE-001/report")
        assert r_report.status_code == 200
        assert "text/markdown" in r_report.headers["content-type"]
        assert "CASE-001" in r_report.text

        r_verify = client.get("/api/cases/CASE-001/verify")
        assert r_verify.status_code == 200
        assert r_verify.json() == {"case_id": "CASE-001", "chain_valid": True, "checked": 8}

        r_missing = client.get("/api/cases/CASE-999")
        assert r_missing.status_code == 404
    finally:
        app.state.data_dir = None
        app.state.output_dir = None


def test_multi_submitter_auth_and_case_comments(tmp_path: Path) -> None:
    out_dir = tmp_path / "output"
    out_dir.mkdir()
    shutil.copyfile(SAMPLE_ALERTS, out_dir / "alerts.json")
    build_cases(SAMPLE_DIR, out_dir / "alerts.json", out_dir / "cases.json")

    app.state.data_dir = str(SAMPLE_DIR)
    app.state.output_dir = str(out_dir)
    try:
        client = TestClient(app)

        # Unauthenticated comment is rejected
        unauth = client.post("/api/cases/CASE-001/comments", json={"body": "Unauthorized note"})
        assert unauth.status_code == 401

        # Multiple default submitters are available
        submitters = client.get("/api/auth/submitters")
        assert submitters.status_code == 200
        usernames = {s["username"] for s in submitters.json()}
        assert {"alton", "surya", "bhargav", "advait"} <= usernames

        # Submitter 1 (alton) logs in and comments
        login_alton = client.post("/api/auth/login", json={"username": "alton", "password": "shield-alton"})
        assert login_alton.status_code == 200
        alton_token = login_alton.json()["token"]
        c1 = client.post(
            "/api/cases/CASE-001/comments",
            json={"body": "Verified USB serial mismatch."},
            headers={"Authorization": f"Bearer {alton_token}"},
        )
        assert c1.status_code == 201
        assert c1.json()["author_username"] == "alton"

        # Submitter 2 (new submitter pam) registers and comments
        reg_pam = client.post(
            "/api/auth/register",
            json={"username": "pam", "display_name": "Pam Beesly", "role": "Compliance Reviewer", "password": "secret-pam"},
        )
        assert reg_pam.status_code == 201
        pam_token = reg_pam.json()["token"]
        c2 = client.post(
            "/api/cases/CASE-001/comments",
            json={"body": "Escalated to HR for exit interview."},
            headers={"Authorization": f"Bearer {pam_token}"},
        )
        assert c2.status_code == 201
        assert c2.json()["author_username"] == "pam"

        # Both comments appear on the case
        comments = client.get("/api/cases/CASE-001/comments")
        assert comments.status_code == 200
        assert [c["author_username"] for c in comments.json()] == ["alton", "pam"]

        # Alton cannot delete Pam's comment, Pam can delete her own
        forbidden = client.delete(
            f"/api/cases/CASE-001/comments/{c2.json()['comment_id']}",
            headers={"Authorization": f"Bearer {alton_token}"},
        )
        assert forbidden.status_code == 403

        deleted = client.delete(
            f"/api/cases/CASE-001/comments/{c2.json()['comment_id']}",
            headers={"Authorization": f"Bearer {pam_token}"},
        )
        assert deleted.status_code == 200

        # Logout revokes token
        out = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {pam_token}"})
        assert out.status_code == 200
        me_after = client.get("/api/auth/me", headers={"Authorization": f"Bearer {pam_token}"})
        assert me_after.status_code == 401
    finally:
        app.state.data_dir = None
        app.state.output_dir = None
