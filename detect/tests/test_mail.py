"""Unit and end-to-end tests for CP2 phishing and impersonation email detection."""

from __future__ import annotations

import csv
import json
import shutil
from pathlib import Path

from detect.loader import load_logs
from detect.mail_rules import (
    COMPANY_DOMAIN,
    build_employee_directory,
    check_display_name_mismatch,
    check_link_mismatch,
    check_lookalike_domain,
)
from detect.mail_shield import score_emails
from detect.run import run_detection

SAMPLE_DIR = Path(__file__).parent / "sample"


def _write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, str]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def _build_cp2_dataset(base_dir: Path) -> None:
    shutil.copytree(SAMPLE_DIR, base_dir)

    # Ensure E001 (Michael Scott), E016 (Meera Joshi), and E010 (Angela Martin) exist in employees.csv.
    emp_path = base_dir / "employees.csv"
    with emp_path.open("r", encoding="utf-8", newline="") as fh:
        emp_rows = list(csv.DictReader(fh))
        emp_fields = list(emp_rows[0].keys())

    existing_ids = {r["employee_id"] for r in emp_rows}
    extra_emps = [
        {
            "employee_id": "E001",
            "name": "Michael Scott",
            "department": "Sales",
            "role": "Sales Manager",
            "device_id": "D001",
            "personal_email": "michael@gmail.example",
            "status": "active",
            "resignation_date": "",
        },
        {
            "employee_id": "E010",
            "name": "Angela Martin",
            "department": "Finance",
            "role": "Finance Manager",
            "device_id": "D010",
            "personal_email": "angela@gmail.example",
            "status": "active",
            "resignation_date": "",
        },
        {
            "employee_id": "E016",
            "name": "Meera Joshi",
            "department": "IT",
            "role": "IT Administrator",
            "device_id": "D016",
            "personal_email": "meera@gmail.example",
            "status": "active",
            "resignation_date": "",
        },
    ]
    for row in extra_emps:
        if row["employee_id"] not in existing_ids:
            emp_rows.append(row)
    _write_csv(emp_path, emp_fields, emp_rows)

    # Build normal baseline + campaign P-1 (8 recipients) + CEO fraud P-2 + 3 decoys.
    email_path = base_dir / "emails.csv"
    with email_path.open("r", encoding="utf-8", newline="") as fh:
        email_rows = list(csv.DictReader(fh))
        email_fields = list(email_rows[0].keys())

    meta_fields = [
        "event_id",
        "from_address",
        "display_name",
        "reply_to",
        "link_text",
        "link_url",
        "spf",
        "dkim",
        "clicked",
        "clicked_at",
        "reported",
    ]
    meta_rows: list[dict[str, str]] = []
    for row in email_rows:
        direction = row["direction"].lower()
        meta_rows.append(
            {
                "event_id": row["event_id"],
                "from_address": "orders@staplerco.example" if direction == "inbound" else f"emp@{COMPANY_DOMAIN}",
                "display_name": "StaplerCo Orders" if direction == "inbound" else "Staff",
                "reply_to": "",
                "link_text": "",
                "link_url": "",
                "spf": "pass",
                "dkim": "pass",
                "clicked": "0",
                "clicked_at": "",
                "reported": "0",
            }
        )

    # Add 4 regular baseline vendor emails from staplerco.example so it is established/trusted.
    for idx in range(4):
        eid = f"e-9000{idx}"
        email_rows.append(
            {
                "event_id": eid,
                "timestamp": f"2026-11-2{idx}T10:00:00+05:30",
                "employee_id": "E002",
                "direction": "inbound",
                "to_address": f"dwight.schrute@{COMPANY_DOMAIN}",
                "subject": f"Order confirmation #{idx + 1}",
                "body_snippet": "From orders@staplerco.example: shipment confirmed.",
                "attachment_name": "",
                "attachment_size_kb": "0",
            }
        )
        meta_rows.append(
            {
                "event_id": eid,
                "from_address": "orders@staplerco.example",
                "display_name": "StaplerCo Orders",
                "reply_to": "orders@staplerco.example",
                "link_text": "",
                "link_url": "",
                "spf": "pass",
                "dkim": "pass",
                "clicked": "0",
                "clicked_at": "",
                "reported": "0",
            }
        )

    # Campaign P-1: 8 phishing emails on 4 Dec 09:00.
    p1_targets = ["E016", "E004", "E001", "E002", "E003", "E005", "E010", "E012"]
    # Sample only has E001..E005, E010, E016; map all 8 to existing employees in sample.
    p1_targets = ["E016", "E002", "E001", "E003", "E004", "E005", "E010", "E016"]
    p1_ids: list[str] = []
    for idx, emp_id in enumerate(p1_targets):
        eid = f"e-9100{idx}"
        p1_ids.append(eid)
        email_rows.append(
            {
                "event_id": eid,
                "timestamp": "2026-12-04T09:00:00+05:30",
                "employee_id": emp_id,
                "direction": "inbound",
                "to_address": f"staff{idx}@{COMPANY_DOMAIN}",
                "subject": "Your password expires today, verify now",
                "body_snippet": "IT Support: your corporate password expires today. Click the link to verify now.",
                "attachment_name": "",
                "attachment_size_kb": "0",
            }
        )
        clicked = "1" if idx in {0, 1} else "0"
        reported = "1" if idx == 6 else "0"
        meta_rows.append(
            {
                "event_id": eid,
                "from_address": "it-support@dundermifflin-helpdesk.example",
                "display_name": "IT Support",
                "reply_to": "help@dundermifflin-helpdesk.example",
                "link_text": "https://dundermifflin.example/password-reset",
                "link_url": "https://dundermifflin-helpdesk.example/verify",
                "spf": "fail",
                "dkim": "fail",
                "clicked": clicked,
                "clicked_at": "2026-12-04T09:04:00+05:30" if clicked == "1" else "",
                "reported": reported,
            }
        )

    # P-2: CEO fraud on 8 Dec to Finance E010.
    p2_id = "e-92001"
    email_rows.append(
        {
            "event_id": p2_id,
            "timestamp": "2026-12-08T11:15:00+05:30",
            "employee_id": "E010",
            "direction": "inbound",
            "to_address": f"angela.martin@{COMPANY_DOMAIN}",
            "subject": "Urgent: send Scranton bid file immediately",
            "body_snippet": "Stepping into a meeting, send the confidential Scranton bid file right now.",
            "attachment_name": "",
            "attachment_size_kb": "0",
        }
    )
    meta_rows.append(
        {
            "event_id": p2_id,
            "from_address": "michael.scott@dundermifflin-corp.example",
            "display_name": "Michael Scott",
            "reply_to": "michael.scott@dundermifflin-corp.example",
            "link_text": "",
            "link_url": "",
            "spf": "fail",
            "dkim": "none",
            "clicked": "0",
            "clicked_at": "",
            "reported": "1",
        }
    )

    # Decoy D1: real internal IT maintenance notice with urgency words, SPF pass.
    d1_id = "e-93001"
    email_rows.append(
        {
            "event_id": d1_id,
            "timestamp": "2026-12-05T16:00:00+05:30",
            "employee_id": "E002",
            "direction": "inbound",
            "to_address": f"dwight.schrute@{COMPANY_DOMAIN}",
            "subject": "Urgent: IT maintenance window tonight",
            "body_snippet": "Server patching begins at 23:00 immediately after backups. No login needed.",
            "attachment_name": "",
            "attachment_size_kb": "0",
        }
    )
    meta_rows.append(
        {
            "event_id": d1_id,
            "from_address": f"it-support@{COMPANY_DOMAIN}",
            "display_name": "IT Support",
            "reply_to": f"it-support@{COMPANY_DOMAIN}",
            "link_text": "",
            "link_url": "",
            "spf": "pass",
            "dkim": "pass",
            "clicked": "0",
            "clicked_at": "",
            "reported": "0",
        }
    )

    # Decoy D2: real vendor newsletter from news@staplerco.example with Limited time offer.
    d2_id = "e-93002"
    email_rows.append(
        {
            "event_id": d2_id,
            "timestamp": "2026-12-06T10:30:00+05:30",
            "employee_id": "E003",
            "direction": "inbound",
            "to_address": f"jim.halpert@{COMPANY_DOMAIN}",
            "subject": "StaplerCo Winter Catalog: Limited time offer",
            "body_snippet": "Limited time offer on bulk copy paper and desk organizers through Friday.",
            "attachment_name": "",
            "attachment_size_kb": "0",
        }
    )
    meta_rows.append(
        {
            "event_id": d2_id,
            "from_address": "news@staplerco.example",
            "display_name": "StaplerCo Newsletter",
            "reply_to": "news@staplerco.example",
            "link_text": "https://staplerco.example/deals",
            "link_url": "https://staplerco.example/deals",
            "spf": "pass",
            "dkim": "pass",
            "clicked": "0",
            "clicked_at": "",
            "reported": "0",
        }
    )

    # Decoy D3: real forwarded email from Michael using nickname "Mike Scott" with correct address.
    d3_id = "e-93003"
    email_rows.append(
        {
            "event_id": d3_id,
            "timestamp": "2026-12-07T14:00:00+05:30",
            "employee_id": "E003",
            "direction": "inbound",
            "to_address": f"jim.halpert@{COMPANY_DOMAIN}",
            "subject": "Fwd: client meeting notes",
            "body_snippet": "Sharing notes from the school district call.",
            "attachment_name": "",
            "attachment_size_kb": "0",
        }
    )
    meta_rows.append(
        {
            "event_id": d3_id,
            "from_address": f"michael.scott@{COMPANY_DOMAIN}",
            "display_name": "Mike Scott",
            "reply_to": f"michael.scott@{COMPANY_DOMAIN}",
            "link_text": "",
            "link_url": "",
            "spf": "pass",
            "dkim": "pass",
            "clicked": "0",
            "clicked_at": "",
            "reported": "0",
        }
    )

    _write_csv(email_path, email_fields, email_rows)
    _write_csv(base_dir / "email_meta.csv", meta_fields, meta_rows)

    _write_csv(
        base_dir / "domains.csv",
        ["domain", "registered_date", "registrar", "note_public"],
        [
            {"domain": COMPANY_DOMAIN, "registered_date": "2018-04-12", "registrar": "ExampleReg", "note_public": "Company domain"},
            {"domain": "staplerco.example", "registered_date": "2019-09-01", "registrar": "ExampleReg", "note_public": "Established office vendor"},
            {"domain": "dundermifflin-helpdesk.example", "registered_date": "2026-12-01", "registrar": "QuickDomain", "note_public": "Registered 1 Dec 2026"},
            {"domain": "dundermifflin-corp.example", "registered_date": "2026-12-07", "registrar": "QuickDomain", "note_public": "Registered 7 Dec 2026"},
        ],
    )

    gt_path = base_dir / "ground_truth.json"
    gt = json.loads(gt_path.read_text(encoding="utf-8"))
    gt.extend(
        [
            {
                "case_id": "P-1",
                "is_decoy": False,
                "story_role": "phishing_campaign",
                "email_event_ids": p1_ids,
                "clicked_employee_ids": ["E016", "E002"],
            },
            {
                "case_id": "P-2",
                "is_decoy": False,
                "story_role": "impersonation",
                "email_event_ids": [p2_id],
            },
            {"case_id": "P-D1", "is_decoy": True, "story_role": "phishing_decoy", "email_event_ids": [d1_id]},
            {"case_id": "P-D2", "is_decoy": True, "story_role": "phishing_decoy", "email_event_ids": [d2_id]},
            {"case_id": "P-D3", "is_decoy": True, "story_role": "phishing_decoy", "email_event_ids": [d3_id]},
        ]
    )
    gt_path.write_text(json.dumps(gt, indent=2), encoding="utf-8")


def test_lookalike_and_homoglyph_detection() -> None:
    trusted = {COMPANY_DOMAIN, "staplerco.example"}
    assert check_lookalike_domain("dundermifflin-helpdesk.example", trusted) is not None
    assert check_lookalike_domain("dundermifflin-corp.example", trusted) is not None
    assert check_lookalike_domain("dunderrnifftin.example", trusted) is not None
    assert check_lookalike_domain("dundermiff1in.example", trusted) is not None
    assert check_lookalike_domain("staplerco-billing.example", trusted) is not None
    assert check_lookalike_domain(COMPANY_DOMAIN, trusted) is None
    assert check_lookalike_domain("staplerco.example", trusted) is None


def test_display_name_mismatch_and_nickname_safety(tmp_path: Path) -> None:
    cp2_dir = tmp_path / "cp2"
    _build_cp2_dataset(cp2_dir)
    dataset = load_logs(cp2_dir)
    directory = build_employee_directory(dataset)

    # CEO fraud: Michael Scott on lookalike domain -> flagged.
    bad = check_display_name_mismatch("Michael Scott", f"michael.scott@dundermifflin-corp.example", directory)
    assert bad is not None and bad.name == "display_name_mismatch"

    # Nickname with real company address -> NOT flagged.
    ok_nick = check_display_name_mismatch("Mike Scott", f"michael.scott@{COMPANY_DOMAIN}", directory)
    assert ok_nick is None


def test_link_mismatch_detection() -> None:
    sig = check_link_mismatch("https://dundermifflin.example/reset", "https://dundermifflin-helpdesk.example/verify")
    assert sig is not None and sig.name == "link_mismatch"
    assert check_link_mismatch("https://staplerco.example/deals", "https://staplerco.example/deals") is None


def test_end_to_end_cp2_recall_decoys_and_determinism(tmp_path: Path) -> None:
    cp2_dir = tmp_path / "cp2"
    _build_cp2_dataset(cp2_dir)

    alerts_1 = tmp_path / "alerts1.json"
    eval_1 = tmp_path / "eval1.json"
    mail_1 = tmp_path / "mail1.json"
    report_1 = tmp_path / "report1.json"
    a1, e1 = run_detection(cp2_dir, alerts_1, eval_out_path=eval_1, seed=42, model_report_path=report_1, mail_out_path=mail_1)

    alerts_2 = tmp_path / "alerts2.json"
    eval_2 = tmp_path / "eval2.json"
    mail_2 = tmp_path / "mail2.json"
    report_2 = tmp_path / "report2.json"
    a2, e2 = run_detection(cp2_dir, alerts_2, eval_out_path=eval_2, seed=42, model_report_path=report_2, mail_out_path=mail_2)

    assert a1 == a2
    assert mail_1.read_text(encoding="utf-8") == mail_2.read_text(encoding="utf-8")

    assert e1 is not None
    assert e1["recall"] == 1.0
    assert e1["mail_phishing_recall"] == 1.0
    assert e1["mail_decoys_flagged"] == 0
    assert e1["mail_precision"] == 1.0

    scores_by_id = {row["event_id"]: row for row in json.loads(mail_1.read_text(encoding="utf-8"))}
    for idx in range(8):
        assert scores_by_id[f"e-9100{idx}"]["verdict"] == "phishing"
    assert scores_by_id["e-92001"]["verdict"] == "impersonation"
    assert scores_by_id["e-93001"]["verdict"] == "safe"
    assert scores_by_id["e-93002"]["verdict"] == "safe"
    assert scores_by_id["e-93003"]["verdict"] == "safe"

    mail_alerts = [a for a in a1 if a.get("detector_type") == "email_shield"]
    assert len(mail_alerts) == 9
    assert all(a.get("category") in {"phishing", "impersonation"} for a in mail_alerts)
    assert all(a.get("signals") for a in mail_alerts)


def test_score_emails_on_cp1_sample_without_email_meta() -> None:
    dataset = load_logs(SAMPLE_DIR)
    scores, alerts = score_emails(dataset, seed=42)
    assert len(scores) == len(dataset.emails)
    assert all(row["verdict"] == "safe" for row in scores)
    assert alerts == []
