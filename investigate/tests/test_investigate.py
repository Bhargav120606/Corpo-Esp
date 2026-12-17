"""Unit and integration tests for the investigate package."""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import pytest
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

        r_alerts = client.get("/api/alerts")
        assert r_alerts.status_code == 200
        assert len(r_alerts.json()) == 5
    finally:
        app.state.data_dir = None
        app.state.output_dir = None


def test_eval_and_run_pipeline_endpoints(tmp_path: Path) -> None:
    detect_sample = Path(__file__).resolve().parents[2] / "detect" / "tests" / "sample"
    out_dir = tmp_path / "output"
    repo_root = Path(__file__).resolve().parents[2]
    model_report_path = repo_root / "output" / "model_report.json"
    original_report = (
        model_report_path.read_text(encoding="utf-8") if model_report_path.exists() else None
    )

    app.state.data_dir = str(detect_sample)
    app.state.output_dir = str(out_dir)
    try:
        client = TestClient(app)

        r_run = client.post("/api/run")
        assert r_run.status_code == 200
        run_data = r_run.json()
        assert run_data["alerts"] >= 6
        assert run_data["cases"] >= 1
        assert (out_dir / "alerts.json").exists()
        assert (out_dir / "eval.json").exists()
        assert (out_dir / "cases.json").exists()
        assert (out_dir / "mail_scores.json").exists()
        assert (out_dir / "campaigns.json").exists()

        r_eval = client.get("/api/eval")
        assert r_eval.status_code == 200
        eval_data = r_eval.json()
        assert eval_data["cases_total"] == 1
        assert eval_data["cases_detected"] == 1
        assert eval_data["decoys_flagged"] == 0
        assert eval_data["recall"] == 1.0

        r_alerts = client.get("/api/alerts")
        assert r_alerts.status_code == 200
        assert len(r_alerts.json()) == run_data["alerts"]

        r_verify = client.get("/api/cases/CASE-001/verify")
        assert r_verify.status_code == 200
        assert r_verify.json()["chain_valid"] is True
    finally:
        app.state.data_dir = None
        app.state.output_dir = None
        if original_report is not None:
            model_report_path.write_text(original_report, encoding="utf-8")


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


def test_phase2_classify_key_evidence_and_narratives() -> None:
    from investigate.classify import CASE_TYPE_INSIDER, CASE_TYPE_TAKEOVER, classify_case
    from investigate.correlate import CaseDraft
    from investigate.loader import load_dataset

    cases = build_cases(SAMPLE_DIR, SAMPLE_ALERTS)
    assert cases[0]["case_type"] == CASE_TYPE_INSIDER
    assert cases[0]["chapter_title"].startswith("Case 001:")
    assert "Ryan Howard" in cases[0]["narrative"]
    key_items = [ev for ev in cases[0]["evidence"] if ev["key"]]
    assert 1 <= len(key_items) <= 8

    # Synthetic takeover case: suspicious login alert + exfil alert
    dataset = load_dataset(SAMPLE_DIR)
    takeover_draft = CaseDraft(
        case_id="CASE-099",
        title="Suspicious foreign login and download by E001",
        severity="high",
        employee_ids=["E001"],
        alerts=[
            {
                "alert_id": "A-901",
                "detector": "rule_suspicious_login",
                "severity": "high",
                "score": 0.85,
                "employee_id": "E001",
                "event_ids": ["f-00001"],
                "first_seen": "2026-12-02T14:00:00+05:30",
                "last_seen": "2026-12-02T14:20:00+05:30",
                "title": "6 failed logins followed by foreign login",
            }
        ],
        first_seen="2026-12-02T14:00:00+05:30",
        last_seen="2026-12-02T14:20:00+05:30",
    )
    assert classify_case(takeover_draft, dataset) == CASE_TYPE_TAKEOVER
    takeover_pois = score_persons_of_interest(takeover_draft, dataset, case_type=CASE_TYPE_TAKEOVER)
    # 0.85 * 0.85 - 0.25 = 0.4725 -> 0.47
    assert takeover_pois[0]["confidence"] == 0.47
    assert "taken over" in takeover_pois[0]["reasons"][0].lower()


def test_phase2_story_interrogate_and_accuse_endpoints(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for var in (
        "AZURE_OPENAI_API_KEY",
        "AZURE_OPENAI_ENDPOINT",
        "AZURE_OPENAI_DEPLOYMENT",
        "AZURE_OPENAI_API_VERSION",
        "AWS_BEDROCK_MODEL",
        "BEDROCK_MODEL_ID",
        "USE_AWS_BEDROCK",
        "OLLAMA_MODEL",
        "OLLAMA_BASE_URL",
        "USE_LOCAL_OLLAMA",
        "GROQ_API_KEY",
        "CEREBRAS_API_KEY",
        "GEMINI_API_KEY",
        "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
        "LLM_MODEL",
    ):
        monkeypatch.delenv(var, raising=False)
    from agents.world import reset_world

    reset_world()

    data_dir = tmp_path / "data"
    out_dir = tmp_path / "output"
    shutil.copytree(SAMPLE_DIR, data_dir)
    out_dir.mkdir()
    shutil.copyfile(SAMPLE_ALERTS, out_dir / "alerts.json")
    cases = build_cases(data_dir, out_dir / "alerts.json", out_dir / "cases.json")

    # Add a takeover case to cases.json to test all verdict combinations
    cases.append(
        {
            "case_id": "CASE-004",
            "title": "Account takeover test",
            "case_type": "possible_account_takeover",
            "severity": "high",
            "status": "open",
            "summary": "Takeover summary",
            "first_seen": "2026-12-02T14:00:00+05:30",
            "last_seen": "2026-12-02T14:20:00+05:30",
            "persons_of_interest": [
                {"employee_id": "E001", "name": "Jim Halpert", "confidence": 0.47, "reasons": [], "note": "Lead"}
            ],
            "alert_ids": ["A-901"],
            "timeline": [],
            "evidence": [
                {"evidence_id": "EV-001", "event_id": "f-00001", "source": "file_access", "sha256": "a", "prev_hash": "0" * 64, "summary": "x", "key": True},
                {"evidence_id": "EV-002", "event_id": "f-00002", "source": "file_access", "sha256": "b", "prev_hash": "a", "summary": "y", "key": False},
            ],
        }
    )
    (out_dir / "cases.json").write_text(json.dumps(cases), encoding="utf-8")

    app.state.data_dir = str(data_dir)
    app.state.output_dir = str(out_dir)
    try:
        client = TestClient(app)

        # Missing story.json returns {}
        assert client.get("/api/story").json() == {}

        # Present story.json strips stance and secret
        story_payload = {
            "company": "Dunder Mifflin",
            "characters": [
                {"employee_id": "E007", "bio": "Analyst", "stance": "guilty_evasive", "secret": "Top secret"},
                {"employee_id": "E001", "bio": "Sales", "speaking_style": "Calm"},
            ],
        }
        (data_dir / "story.json").write_text(json.dumps(story_payload), encoding="utf-8")
        story_resp = client.get("/api/story")
        assert story_resp.status_code == 200
        chars = story_resp.json()["characters"]
        assert "stance" not in chars[0]
        assert "secret" not in chars[0]
        assert chars[0]["bio"] == "Analyst"

        # Interrogate returns 200 with metadata when agents is installed
        interrogate_resp = client.post(
            "/api/cases/CASE-001/interrogate",
            json={"employee_id": "E007", "question": "Why at 2 AM?", "history": []},
        )
        assert interrogate_resp.status_code == 200
        interrogate_data = interrogate_resp.json()
        assert interrogate_data["answer"].strip()
        assert interrogate_data["mood"] in {"calm", "nervous", "angry", "cooperative"}
        assert interrogate_data["source"] in {"llm", "scripted"}
        assert interrogate_data["answer_check"] in {"consistent", "nervous_partial", "evasive", "defensive"}
        assert interrogate_data["thought"].strip()
        assert "Top secret" not in interrogate_data["thought"]
        assert "guilty_evasive" not in interrogate_data["thought"]

        # Interrogating an Office coworker in employees.csv (not in CASE-001 POIs/timeline) succeeds
        coworker_resp = client.post(
            "/api/cases/CASE-001/interrogate",
            json={"employee_id": "E002", "question": "Did you notice anything unusual?", "history": []},
        )
        assert coworker_resp.status_code == 200
        coworker_data = coworker_resp.json()
        assert coworker_data["answer"].strip()
        assert coworker_data["mood"] in {"calm", "nervous", "angry", "cooperative"}
        assert coworker_data["source"] in {"llm", "scripted"}
        assert coworker_data["answer_check"] in {"consistent", "nervous_partial", "evasive", "defensive"}
        assert coworker_data["thought"].strip()

        # Unknown employee still returns 400
        unknown_emp = client.post(
            "/api/cases/CASE-001/interrogate",
            json={"employee_id": "E999", "question": "Who are you?", "history": []},
        )
        assert unknown_emp.status_code == 400

        # Public Office thoughts endpoint returns 4 core cast cards (Michael is Main Investigator)
        thoughts_resp = client.get("/api/agents/thoughts", params={"case_id": "CASE-001"})
        assert thoughts_resp.status_code == 200
        thoughts = thoughts_resp.json()
        assert [t["employee_id"] for t in thoughts] == [
            "E002", "E003", "E007", "E016"
        ]
        for card in thoughts:
            assert {"employee_id", "name", "role", "department", "mood", "mission", "quirk", "thought"} <= set(card)
            assert "secret" not in card
            assert "stance" not in card
            assert card["thought"].strip()
            assert "Top secret" not in card["thought"]
            assert "guilty_evasive" not in card["thought"]

        # Interrogate returns 501 (and thoughts returns []) when agents is blocked
        with monkeypatch.context() as blocked:
            blocked.setitem(sys.modules, "agents", None)
            blocked_resp = client.post(
                "/api/cases/CASE-001/interrogate",
                json={"employee_id": "E007", "question": "Why at 2 AM?", "history": []},
            )
            assert blocked_resp.status_code == 501
            assert blocked_resp.json() == {"detail": "AI suspect not installed yet"}

            blocked_thoughts = client.get("/api/agents/thoughts")
            assert blocked_thoughts.status_code == 200
            assert blocked_thoughts.json() == []

        # Question > 300 chars is rejected
        too_long = client.post(
            "/api/cases/CASE-001/interrogate",
            json={"employee_id": "E007", "question": "x" * 301, "history": []},
        )
        assert too_long.status_code == 400

        # Accuse scoring: insider_exfiltration
        key_ids = [ev["evidence_id"] for ev in cases[0]["evidence"] if ev["key"]]
        solved = client.post(
            "/api/cases/CASE-001/accuse",
            json={"employee_id": "E007", "verdict": "accuse", "evidence_ids": key_ids, "verified_chain": True, "interviewed": True},
        )
        assert solved.status_code == 200
        assert solved.json()["score"] == 100
        assert solved.json()["outcome"] == "case_solved"
        assert solved.json()["correct_verdict"] == "accuse"

        need_more = client.post(
            "/api/cases/CASE-001/accuse",
            json={"employee_id": "E007", "verdict": "need_more", "evidence_ids": key_ids, "verified_chain": False, "interviewed": False},
        )
        # No campaigns linked: verdict 16 + evidence 40 = 56
        assert need_more.json()["score"] == 56
        assert need_more.json()["outcome"] == "partly_solved"

        wrong = client.post(
            "/api/cases/CASE-001/accuse",
            json={"employee_id": "E007", "verdict": "clear", "evidence_ids": [], "verified_chain": False, "interviewed": False},
        )
        assert wrong.json()["score"] == 0
        assert wrong.json()["outcome"] == "wrong_call"

        # Accuse scoring: possible_account_takeover
        takeover_clear = client.post(
            "/api/cases/CASE-004/accuse",
            json={"employee_id": "E001", "verdict": "clear", "evidence_ids": ["EV-001"], "verified_chain": True, "interviewed": True},
        )
        assert takeover_clear.json()["score"] == 100
        assert takeover_clear.json()["outcome"] == "case_solved"
        assert takeover_clear.json()["correct_verdict"] == "clear"

        takeover_need_more = client.post(
            "/api/cases/CASE-004/accuse",
            json={"employee_id": "E001", "verdict": "need_more", "evidence_ids": ["EV-001", "EV-002"], "verified_chain": False, "interviewed": False},
        )
        # No campaigns linked: verdict 28 + evidence (40 - 5) = 63
        assert takeover_need_more.json()["score"] == 63
        assert takeover_need_more.json()["outcome"] == "partly_solved"

        takeover_accuse = client.post(
            "/api/cases/CASE-004/accuse",
            json={"employee_id": "E001", "verdict": "accuse", "evidence_ids": [], "verified_chain": False, "interviewed": False},
        )
        assert takeover_accuse.json()["score"] == 0
        assert takeover_accuse.json()["outcome"] == "wrong_call"
    finally:
        app.state.data_dir = None
        app.state.output_dir = None
