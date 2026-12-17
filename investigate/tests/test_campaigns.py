"""Tests for Checkpoint 2 campaigns, case linking, mail API, and containment scoring."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from investigate.api import app
from investigate.build import build_cases
from investigate.evidence import verify_chain


def _write_cp2_fixture(data_dir: Path, out_dir: Path) -> None:
    data_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    # Employees (E016 Meera Joshi + 7 others + E012 Finance for CEO fraud)
    employees = [
        "employee_id,name,department,role,device_id,personal_email,status,resignation_date",
        "E001,Jim Halpert,Sales,Account Executive,D001,jim@gmail.com,active,",
        "E002,Dwight Schrute,Sales,ARM,D002,dwight@farm.net,active,",
        "E003,Pam Beesly,Operations,Office Admin,D003,pam@gmail.com,active,",
        "E004,Stanley Hudson,Sales,Sales Rep,D004,stanley@gmail.com,active,",
        "E005,Phyllis Vance,Sales,Sales Rep,D005,phyllis@gmail.com,active,",
        "E006,Kevin Malone,Finance,Accountant,D006,kevin@gmail.com,active,",
        "E012,Angela Martin,Finance,Senior Accountant,D012,angela@gmail.com,active,",
        "E016,Meera Joshi,Sales,Sales Coordinator,D016,meera.joshi@gmail.com,active,",
    ]
    (data_dir / "employees.csv").write_text("\n".join(employees) + "\n", encoding="utf-8")

    # Domains
    domains = [
        "domain,registered_date,registrar,note_public",
        "dundermifflin.example,2020-01-10,CorpRegistrar,Official company domain",
        "dundermifflin-helpdesk.example,2026-12-01,QuickReg,Registered 3 days before the lost bid",
        "dundermifflin-corp.example,2026-12-01,QuickReg,Registered 3 days before the lost bid",
    ]
    (data_dir / "domains.csv").write_text("\n".join(domains) + "\n", encoding="utf-8")

    # Emails: 8 phishing emails on 2026-12-04 09:00 + 1 CEO fraud on 2026-12-08
    email_rows = [
        "event_id,timestamp,employee_id,direction,to_address,subject,body_snippet,attachment_name,attachment_size_kb"
    ]
    meta_rows = [
        "event_id,from_address,display_name,reply_to,link_text,link_url,spf,dkim,clicked,clicked_at,reported"
    ]
    mail_scores = []

    targets = ["E001", "E002", "E003", "E004", "E005", "E006", "E012", "E016"]
    for idx, emp_id in enumerate(targets, start=1):
        ev_id = f"e-1000{idx}"
        email_rows.append(
            f"{ev_id},2026-12-04T09:00:0{idx}+05:30,{emp_id},inbound,{emp_id.lower()}@dundermifflin.example,Your password expires today,Verify now,,0"
        )
        clicked = "1" if emp_id in {"E016", "E004"} else "0"
        clicked_at = (
            "2026-12-04T09:14:00+05:30"
            if emp_id == "E016"
            else ("2026-12-04T09:25:00+05:30" if emp_id == "E004" else "")
        )
        reported = "1" if emp_id == "E003" else "0"
        meta_rows.append(
            f"{ev_id},it-support@dundermifflin-helpdesk.example,IT Support,it-support@dundermifflin-helpdesk.example,dundermifflin.example,https://dundermifflin-helpdesk.example/login,fail,fail,{clicked},{clicked_at},{reported}"
        )
        mail_scores.append(
            {
                "event_id": ev_id,
                "risk": 0.93,
                "verdict": "phishing",
                "signals": [
                    {"name": "lookalike_domain", "weight": 0.4, "detail": "dundermifflin-helpdesk.example mimics dundermifflin.example"},
                    {"name": "link_mismatch", "weight": 0.3, "detail": "link text differs from url"},
                ],
            }
        )

    # CEO fraud on 2026-12-08
    email_rows.append(
        "e-20001,2026-12-08T11:00:00+05:30,E012,inbound,angela.martin@dundermifflin.example,Urgent Scranton Bid,Send the bid file now,,0"
    )
    meta_rows.append(
        "e-20001,michael.scott@dundermifflin-corp.example,Michael Scott,michael.scott@dundermifflin-corp.example,,,fail,fail,0,,1"
    )
    mail_scores.append(
        {
            "event_id": "e-20001",
            "risk": 0.89,
            "verdict": "impersonation",
            "signals": [{"name": "executive_impersonation", "weight": 0.5, "detail": "Look-alike domain for Michael Scott"}],
        }
    )

    (data_dir / "emails.csv").write_text("\n".join(email_rows) + "\n", encoding="utf-8")
    (data_dir / "email_meta.csv").write_text("\n".join(meta_rows) + "\n", encoding="utf-8")
    (out_dir / "mail_scores.json").write_text(json.dumps(mail_scores, indent=2), encoding="utf-8")

    # E016 takeover logins (failed foreign logins -> success) and 885 MB network exfiltration
    logins = [
        "event_id,timestamp,employee_id,device_id,ip,success,location",
        "l-10001,2026-12-04T22:01:00+05:30,E016,D016,185.220.101.4,false,Frankfurt",
        "l-10002,2026-12-04T22:02:00+05:30,E016,D016,185.220.101.4,false,Frankfurt",
        "l-10003,2026-12-04T22:03:00+05:30,E016,D016,185.220.101.4,false,Frankfurt",
        "l-10004,2026-12-04T22:05:00+05:30,E016,D016,185.220.101.4,true,Frankfurt",
    ]
    (data_dir / "logins.csv").write_text("\n".join(logins) + "\n", encoding="utf-8")

    net_bytes = 885 * 1024 * 1024
    network = [
        "event_id,timestamp,device_id,src_ip,dst_ip,dst_domain,bytes_out,protocol,port",
        f"n-10001,2026-12-04T22:18:00+05:30,D016,185.220.101.4,198.51.100.9,paperplex-drop.example,{net_bytes},HTTPS,443",
    ]
    (data_dir / "network_logs.csv").write_text("\n".join(network) + "\n", encoding="utf-8")

    # Empty optional CSVs
    (data_dir / "file_access.csv").write_text("event_id,timestamp,employee_id,device_id,file_path,sensitivity,action,size_kb\n", encoding="utf-8")
    (data_dir / "usb_events.csv").write_text("event_id,timestamp,employee_id,device_id,usb_serial,action,files_copied,size_mb,registered\n", encoding="utf-8")
    (data_dir / "print_logs.csv").write_text("event_id,timestamp,employee_id,document_name,pages,sensitivity\n", encoding="utf-8")

    alerts = [
        {
            "alert_id": "A-1001",
            "detector": "rule_suspicious_login",
            "detector_type": "rule",
            "severity": "critical",
            "score": 0.91,
            "employee_id": "E016",
            "event_ids": ["l-10001", "l-10002", "l-10003", "l-10004"],
            "first_seen": "2026-12-04T22:01:00+05:30",
            "last_seen": "2026-12-04T22:05:00+05:30",
            "title": "3 failed foreign logins followed by success for E016",
            "explanation": "Account login from Frankfurt after failed attempts.",
        },
        {
            "alert_id": "A-1002",
            "detector": "rule_network_exfil",
            "detector_type": "rule",
            "severity": "critical",
            "score": 0.94,
            "employee_id": "E016",
            "event_ids": ["n-10001"],
            "first_seen": "2026-12-04T22:18:00+05:30",
            "last_seen": "2026-12-04T22:18:00+05:30",
            "title": "885 MB outbound upload to paperplex-drop.example",
            "explanation": "Large transfer after foreign login.",
        },
    ]
    (out_dir / "alerts.json").write_text(json.dumps(alerts, indent=2), encoding="utf-8")


def test_campaigns_linking_timeline_chain_and_scoring(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    out_dir = tmp_path / "output"
    _write_cp2_fixture(data_dir, out_dir)

    cases = build_cases(
        data_dir,
        out_dir / "alerts.json",
        out_dir / "cases.json",
        mail_scores_path=out_dir / "mail_scores.json",
        campaigns_out=out_dir / "campaigns.json",
    )
    campaigns = json.loads((out_dir / "campaigns.json").read_text(encoding="utf-8"))
    assert len(campaigns) == 2

    camp1, camp2 = campaigns[0], campaigns[1]
    assert camp1["campaign_id"] == "CAMP-001"
    assert camp1["kind"] == "phishing_campaign"
    assert camp1["stats"] == {"sent": 8, "clicked": 2, "reported": 1}
    assert camp1["domain_info"]["registered_date"] == "2026-12-01"
    assert camp2["campaign_id"] == "CAMP-002"
    assert camp2["kind"] == "impersonation"

    # E016 takeover case linked to CAMP-001, plus E004 victim case created
    e016_case = next(c for c in cases if c["persons_of_interest"][0]["employee_id"] == "E016")
    assert e016_case["case_type"] == "possible_account_takeover"
    assert e016_case["campaign_ids"] == ["CAMP-001"]
    assert e016_case["case_id"] in camp1["linked_case_ids"]
    assert "victim" in e016_case["narrative"].lower()

    # Timeline order: phishing_email -> phishing_click -> failed logins -> success -> 885 MB out
    kinds_and_sources = [(t.get("kind", t["source"]), t["event_id"]) for t in e016_case["timeline"]]
    assert kinds_and_sources[0] == ("phishing_email", "e-10008")
    assert kinds_and_sources[1] == ("phishing_click", "e-10008")
    assert kinds_and_sources[2] == ("login", "l-10001")
    assert kinds_and_sources[-1] == ("network", "n-10001")

    # Evidence chain verifies and includes lure as key (<= 8)
    assert verify_chain(e016_case, data_dir)["chain_valid"] is True
    lure_ev = next(ev for ev in e016_case["evidence"] if ev["event_id"] == "e-10008")
    assert lure_ev["key"] is True
    assert sum(1 for ev in e016_case["evidence"] if ev["key"]) <= 8

    # E004 victim case created with low severity and no blame
    e004_case = next(c for c in cases if c["persons_of_interest"][0]["employee_id"] == "E004")
    assert e004_case["case_type"] == "phishing_victim"
    assert e004_case["severity"] == "low"

    app.state.data_dir = str(data_dir)
    app.state.output_dir = str(out_dir)
    try:
        client = TestClient(app)

        # Mail list and inspect
        mail_list = client.get("/api/mail?verdict=phishing")
        assert mail_list.status_code == 200
        assert len(mail_list.json()) == 8

        inspect_resp = client.get("/api/mail/e-10008/inspect")
        assert inspect_resp.status_code == 200
        inspected = inspect_resp.json()
        assert inspected["headers"]["spf"] == "fail"
        assert inspected["link"]["link_text"] == "dundermifflin.example"
        assert "CAMP-001" in inspected["linked_campaign_ids"]
        assert e016_case["case_id"] in inspected["linked_case_ids"]

        # Accuse before quarantine -> contained=False, 0/15 containment points
        key_ids = [ev["evidence_id"] for ev in e016_case["evidence"] if ev["key"]]
        before_q = client.post(
            f"/api/cases/{e016_case['case_id']}/accuse",
            json={
                "employee_id": "E016",
                "verdict": "clear",
                "evidence_ids": key_ids,
                "verified_chain": True,
                "interviewed": True,
            },
        )
        assert before_q.status_code == 200
        assert before_q.json()["contained"] is False
        assert before_q.json()["breakdown"]["contained"] == 0
        assert before_q.json()["score"] == 85

        # Quarantine is idempotent and persists
        q1 = client.post("/api/campaigns/CAMP-001/quarantine")
        q2 = client.post("/api/campaigns/CAMP-001/quarantine")
        assert q1.status_code == 200 and q1.json()["quarantined"] is True
        assert q2.status_code == 200 and q2.json()["quarantined"] is True
        assert "CAMP-001" in json.loads((out_dir / "quarantine.json").read_text(encoding="utf-8"))

        # Warn persists
        warn_resp = client.post("/api/campaigns/CAMP-001/warn", json={"employee_ids": ["E016", "E004"]})
        assert warn_resp.status_code == 200
        assert warn_resp.json()["total_warned"] == 2

        # Accuse after quarantine -> contained=True, 15/15 containment points -> 100
        after_q = client.post(
            f"/api/cases/{e016_case['case_id']}/accuse",
            json={
                "employee_id": "E016",
                "verdict": "clear",
                "evidence_ids": key_ids,
                "verified_chain": True,
                "interviewed": True,
            },
        )
        assert after_q.status_code == 200
        assert after_q.json()["contained"] is True
        assert after_q.json()["breakdown"]["contained"] == 15
        assert after_q.json()["score"] == 100
    finally:
        app.state.data_dir = None
        app.state.output_dir = None


def test_missing_optional_cp2_files_do_not_crash(tmp_path: Path) -> None:
    empty_data = tmp_path / "empty_data"
    empty_out = tmp_path / "empty_out"
    empty_data.mkdir()
    empty_out.mkdir()

    app.state.data_dir = str(empty_data)
    app.state.output_dir = str(empty_out)
    try:
        client = TestClient(app)
        assert client.get("/api/mail").status_code == 200
        assert client.get("/api/mail").json() == []
        assert client.get("/api/campaigns").status_code == 200
        assert client.get("/api/campaigns").json() == []
        assert client.get("/api/story").status_code == 200
        assert client.get("/api/story").json() == {}
    finally:
        app.state.data_dir = None
        app.state.output_dir = None
