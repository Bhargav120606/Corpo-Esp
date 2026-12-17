"""CP2 phishing dialogue and email explanation tests for the agents package."""

from __future__ import annotations

import csv
import json
from pathlib import Path
from unittest.mock import patch

import pytest

from agents import explain_email
from agents.suspect import answer
from agents.world import get_world, reset_world

SAMPLE_DIR = Path(__file__).resolve().parent / "sample"


@pytest.fixture(autouse=True)
def _force_offline(monkeypatch: pytest.MonkeyPatch) -> None:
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
    reset_world()


def _write_cp2_agent_dir(base: Path) -> None:
    base.mkdir(parents=True, exist_ok=True)
    for item in SAMPLE_DIR.iterdir():
        if item.is_file():
            (base / item.name).write_text(item.read_text(encoding="utf-8"), encoding="utf-8")

    # Add E010 and E016 to employees.csv and story.json.
    with (base / "employees.csv").open("a", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["E010", "Angela Martin", "Finance", "Finance Manager", "D010", "angela@gmail.example", "active", ""])
        writer.writerow(["E016", "Pam Beesly", "IT", "IT Administrator", "D016", "pam@gmail.example", "active", ""])

    story = json.loads((base / "story.json").read_text(encoding="utf-8"))
    story["characters"].extend(
        [
            {
                "employee_id": "E010",
                "bio": "Strict finance manager.",
                "speaking_style": "Prim and precise.",
                "typical_day": "Budget checks.",
            },
            {
                "employee_id": "E016",
                "bio": "IT administrator.",
                "speaking_style": "Technical and proud.",
                "typical_day": "Backups and tickets.",
                "stance": "innocent_defensive",
                "secret": "SECRET_PAM_PHISH_TEST",
            },
        ]
    )
    (base / "story.json").write_text(json.dumps(story, indent=2), encoding="utf-8")

    emails_rows = [
        ["event_id", "timestamp", "employee_id", "direction", "to_address", "subject", "body_snippet", "attachment_name", "attachment_size_kb"],
        ["e-70001", "2026-12-04T09:00:00+05:30", "E016", "inbound", "pam.beesly@dundermifflin.example", "Your password expires today, verify now", "Click link to verify password", "", "0"],
        ["e-70002", "2026-12-04T09:00:00+05:30", "E002", "inbound", "dwight.schrute@dundermifflin.example", "Your password expires today, verify now", "Click link to verify password", "", "0"],
        ["e-70003", "2026-12-04T09:00:00+05:30", "E010", "inbound", "angela.martin@dundermifflin.example", "Your password expires today, verify now", "Click link to verify password", "", "0"],
        ["e-70004", "2026-12-08T11:15:00+05:30", "E010", "inbound", "angela.martin@dundermifflin.example", "Urgent: Scranton bid file", "Send bid file right now", "", "0"],
    ]
    with (base / "emails.csv").open("w", encoding="utf-8", newline="") as fh:
        csv.writer(fh).writerows(emails_rows)

    meta_rows = [
        ["event_id", "from_address", "display_name", "reply_to", "link_text", "link_url", "spf", "dkim", "clicked", "clicked_at", "reported"],
        ["e-70001", "it-support@dundermifflin-helpdesk.example", "IT Support", "help@dundermifflin-helpdesk.example", "https://dundermifflin.example", "https://dundermifflin-helpdesk.example/verify", "fail", "fail", "1", "2026-12-04T09:05:00+05:30", "0"],
        ["e-70002", "it-support@dundermifflin-helpdesk.example", "IT Support", "help@dundermifflin-helpdesk.example", "https://dundermifflin.example", "https://dundermifflin-helpdesk.example/verify", "fail", "fail", "1", "2026-12-04T09:08:00+05:30", "0"],
        ["e-70003", "it-support@dundermifflin-helpdesk.example", "IT Support", "help@dundermifflin-helpdesk.example", "https://dundermifflin.example", "https://dundermifflin-helpdesk.example/verify", "fail", "fail", "0", "", "1"],
        ["e-70004", "michael.scott@dundermifflin-corp.example", "Michael Scott", "michael.scott@dundermifflin-corp.example", "", "", "fail", "none", "0", "", "1"],
    ]
    with (base / "email_meta.csv").open("w", encoding="utf-8", newline="") as fh:
        csv.writer(fh).writerows(meta_rows)


def test_phishing_dialogue_roles_and_world_chatter(tmp_path: Path) -> None:
    cp2_dir = tmp_path / "cp2_agents"
    _write_cp2_agent_dir(cp2_dir)

    world = get_world(cp2_dir, session_id="cp2-test")
    rumors = world.seed_office_chatter()
    joined = " ".join(rumors.get("E001", []))
    assert "4 Dec" in joined
    assert "8 Dec" in joined
    assert "SECRET_PAM_PHISH_TEST" not in joined

    pam = answer("E016", "Did you click the fake IT password link?", [], data_dir=cp2_dir, session_id="cp2-test")
    assert pam["source"] == "scripted"
    assert pam["mood"] == "nervous"
    assert "embarrassed" in pam["answer"].lower()
    assert "it support" in pam["answer"].lower()

    second = answer("E002", "Why did you click that helpdesk phishing link?", [], data_dir=cp2_dir, session_id="cp2-test")
    assert second["source"] == "scripted"
    assert second["mood"] == "nervous"
    assert "dundermifflin.example" in second["answer"].lower()

    reporter = answer("E010", "Did you report the suspicious helpdesk email?", [], data_dir=cp2_dir, session_id="cp2-test")
    assert reporter["source"] == "scripted"
    assert reporter["mood"] == "cooperative"
    assert "proud" in reporter["answer"].lower() or "reported" in reporter["answer"].lower()

    michael = answer("E001", "Did you send the urgent CEO fraud email asking for the Scranton bid?", [], data_dir=cp2_dir, session_id="cp2-test")
    assert michael["source"] == "scripted"
    assert michael["mood"] == "cooperative"
    assert "never sent" in michael["answer"].lower()


def test_explain_email_scripted_and_llm_respects_verdict() -> None:
    phish_row = {
        "from_address": "it-support@dundermifflin-helpdesk.example",
        "display_name": "IT Support",
        "subject": "Your password expires today, verify now",
        "verdict": "phishing",
    }
    signals = [
        {"name": "lookalike_domain", "weight": 0.245, "detail": "dundermifflin-helpdesk.example mimics dundermifflin.example"},
        {"name": "link_mismatch", "weight": 0.168, "detail": "Link text shows dundermifflin.example but URL points elsewhere"},
    ]
    text = explain_email(phish_row, signals, use_llm=False)
    assert "phishing" in text.lower()
    assert "victim to support" in text.lower()
    assert "dundermifflin-helpdesk.example" in text

    # Missing verdict must not invent phishing/impersonation verdict.
    no_verdict = explain_email({"from_address": "news@staplerco.example", "subject": "Update"}, signals[:1], use_llm=False)
    assert "phishing" not in no_verdict.lower()
    assert "impersonation" not in no_verdict.lower()

    # Optional LLM enhancement when available.
    with patch("agents.email_explainer.generate_llm_reply", return_value=("Flagged as phishing due to lookalike domain.", "cooperative")):
        enhanced = explain_email(phish_row, signals, use_llm=True)
    assert enhanced == "Flagged as phishing due to lookalike domain."
