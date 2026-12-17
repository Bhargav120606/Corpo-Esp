"""Noir detective chapter titles and narratives generated from case evidence."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Dict, List, Tuple

from investigate.classify import CASE_TYPE_TAKEOVER
from investigate.correlate import SEVERITY_RANK, CaseDraft
from investigate.loader import EventRecord, ForensicsDataset, get_employee_name, parse_timestamp

LLM_TIMEOUT_SECONDS = 15


def _dominant_channel(case: CaseDraft, dataset: ForensicsDataset) -> str:
    """Identify the primary log channel from the highest-severity alerts."""
    ranked = sorted(
        case.alerts,
        key=lambda a: (
            -SEVERITY_RANK.get(str(a.get("severity", "low")).lower(), 0),
            -float(a.get("score", 0.0)),
        ),
    )
    for alert in ranked:
        text = f"{alert.get('detector', '')} {alert.get('title', '')}".lower()
        if "usb" in text:
            return "usb"
        if "email" in text:
            return "email"
        if "print" in text:
            return "print"
        if "network" in text or "upload" in text:
            return "network"
        if "download" in text or "file" in text:
            return "file_access"
        for ev_id in alert.get("event_ids", []):
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None:
                return rec.source
    return "other"


def _build_chapter_title(
    case: CaseDraft,
    case_type: str,
    dataset: ForensicsDataset,
    linked_campaigns: List[Dict[str, Any]] | None = None,
) -> str:
    """Generate a chapter title such as 'Case 001: The 2 AM Download'."""
    num = case.case_id.split("-")[-1] if "-" in case.case_id else case.case_id
    prefix = f"Case {num}"

    if case_type == "phishing_victim":
        return f"{prefix}: The Phishing Lure"

    if case_type == CASE_TYPE_TAKEOVER:
        return f"{prefix}: The Compromised Account"

    channel = _dominant_channel(case, dataset)
    hour = parse_timestamp(case.first_seen).hour
    after_hours = hour < 6 or hour >= 22

    subtitles = {
        "file_access": "The 2 AM Download" if after_hours else "The Quiet Download",
        "usb": "The Unregistered USB",
        "email": "The External Leak",
        "print": "The Midnight Print Job" if after_hours else "The Paper Trail",
        "network": "The Shadow Upload",
    }
    subtitle = subtitles.get(channel, "The Paper Trail")
    return f"{prefix}: {subtitle}"


def _collect_case_records(case: CaseDraft, dataset: ForensicsDataset) -> List[EventRecord]:
    seen: set[str] = set()
    records: List[EventRecord] = []
    for alert in case.alerts:
        for ev_id in alert.get("event_ids", []):
            if ev_id in seen:
                continue
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None:
                seen.add(ev_id)
                records.append(rec)
    records.sort(key=lambda r: (r.timestamp, r.event_id))
    return records


def _template_narrative(
    case: CaseDraft,
    case_type: str,
    dataset: ForensicsDataset,
    pois: List[Dict[str, Any]],
    evidence: List[Dict[str, Any]],
) -> str:
    """Build a 4-to-6 sentence noir detective narrative from real case facts."""
    records = _collect_case_records(case, dataset)
    first_dt = parse_timestamp(case.first_seen)
    date_str = first_dt.strftime("%d %B %Y")
    time_str = first_dt.strftime("%H:%M")

    emp_id = case.employee_ids[0] if case.employee_ids else "Unknown"
    emp_name = get_employee_name(dataset, emp_id)
    emp_row = dataset.employees_by_id.get(emp_id, {})
    dept = emp_row.get("department", "Operations")
    role = emp_row.get("role", "staff member")

    sentences: List[str] = []

    # Sentence 1: scene setter
    sentences.append(
        f"On {date_str} at {time_str}, the logs at Dunder Mifflin flagged unusual activity "
        f"on the workstation of {emp_name} ({emp_id}), a {role} in {dept}."
    )

    # Sentence 2: primary file / usb / print detail
    file_recs = [r for r in records if r.source == "file_access"]
    usb_recs = [r for r in records if r.source == "usb"]
    print_recs = [r for r in records if r.source == "print"]
    if file_recs:
        sample_file = file_recs[0].raw_row.get("file_path", "confidential files")
        total_kb = sum(float(r.raw_row.get("size_kb") or 0) for r in file_recs)
        size_str = f"{total_kb / 1024:.1f} MB" if total_kb >= 1024 else f"{int(total_kb)} KB"
        sentences.append(
            f"Over the course of the window, {len(file_recs)} file access event(s) touched "
            f"records such as {sample_file}, totaling {size_str}."
        )
    elif usb_recs:
        serial = usb_recs[0].raw_row.get("usb_serial", "an external drive")
        mb = sum(float(r.raw_row.get("size_mb") or 0) for r in usb_recs)
        sentences.append(
            f"Removable-media logs recorded {mb:.1f} MB copied onto USB device {serial}."
        )
    elif print_recs:
        doc = print_recs[0].raw_row.get("document_name", "confidential documents")
        pages = sum(int(float(r.raw_row.get("pages") or 0)) for r in print_recs)
        sentences.append(
            f"The print spooler logged {pages} page(s) of {doc} leaving the office printer."
        )
    else:
        sentences.append(
            f"Across {len(case.alerts)} correlated alert(s), the trail moved quietly through internal systems."
        )

    # Sentence 3: secondary exfiltration channel
    email_recs = [r for r in records if r.source == "email" and r.raw_row.get("direction", "").lower() == "outbound"]
    net_recs = [r for r in records if r.source == "network"]
    if email_recs:
        recip = email_recs[0].raw_row.get("to_address", "an external address")
        att = email_recs[0].raw_row.get("attachment_name", "").strip()
        att_note = f" carrying {att}" if att else ""
        sentences.append(
            f"Shortly after, outbound mail carried {len(email_recs)} message(s) to {recip}{att_note}."
        )
    elif net_recs:
        domain = net_recs[0].raw_row.get("dst_domain") or net_recs[0].raw_row.get("dst_ip", "an external host")
        mb_out = sum(float(r.raw_row.get("bytes_out") or 0) for r in net_recs) / (1024 * 1024)
        sentences.append(
            f"Network telemetry caught {mb_out:.1f} MB flowing outbound toward {domain}."
        )
    elif usb_recs and file_recs:
        serial = usb_recs[0].raw_row.get("usb_serial", "an external drive")
        mb = sum(float(r.raw_row.get("size_mb") or 0) for r in usb_recs)
        sentences.append(
            f"An unregistered USB drive ({serial}) absorbed {mb:.1f} MB before the terminal went dark."
        )

    # Sentence 4: takeover or resignation / human context
    if case_type == CASE_TYPE_TAKEOVER:
        sentences.append(
            f"Yet login records show failed attempts or unfamiliar access before the transfer, "
            f"raising the possibility that {emp_name}'s credentials were hijacked rather than willingly used."
        )
    elif emp_row.get("status", "").strip().lower() == "resigned":
        rdate = emp_row.get("resignation_date", "")
        sentences.append(
            f"Days later, {emp_name} resigned effective {rdate}, leaving behind more questions than answers."
        )
    else:
        conf_str = f"{pois[0]['confidence']:.2f}" if pois else "0.00"
        sentences.append(
            f"The scoring engine places {emp_name} at confidence {conf_str}, though motive still demands a human ear."
        )

    # Sentence 5: noir closing
    sentences.append(
        f"With {len(evidence)} SHA-256 sealed evidence item(s) on the desk, "
        f"the case file remains open for the investigator's final call."
    )

    return " ".join(sentences)


def _polish_with_llm(template_text: str) -> str:
    """Optionally polish ``template_text`` if an LLM API key is configured.

    Always falls back to ``template_text`` on missing key, error, or timeout.
    """
    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not openai_key:
        return template_text

    payload = {
        "model": "gpt-4o-mini",
        "messages": [
            {
                "role": "system",
                "content": (
                    "Rewrite the following 4-6 sentence forensic case summary in a crisp "
                    "noir detective voice (third person). Keep every name, date, time, "
                    "file name, size, and recipient exact. Do not invent any new facts."
                ),
            },
            {"role": "user", "content": template_text},
        ],
        "temperature": 0.3,
    }
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {openai_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=LLM_TIMEOUT_SECONDS) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            text = data["choices"][0]["message"]["content"].strip()
            return text or template_text
    except (urllib.error.URLError, KeyError, IndexError, ValueError, TimeoutError):
        return template_text


def _build_phishing_paragraph(
    emp_name: str,
    linked_campaigns: List[Dict[str, Any]],
) -> str:
    """Generate a Chapter 2 paragraph framing the phishing recipient as a victim."""
    camp = linked_campaigns[0]
    sender = camp.get("sender", "an external look-alike address")
    subject = camp.get("subject", "a spoofed request")
    first_seen = camp.get("first_seen", "")
    dom_note = camp.get("domain_info", {}).get("note_public", "").strip()
    note_clause = f" Domain records show: {dom_note}." if dom_note else ""
    return (
        f"Chapter 2 traces the entry point back to {first_seen}, when a deceptive email "
        f'from {sender} ("{subject}") landed in {emp_name}\'s inbox.{note_clause} '
        f"{emp_name} clicked the link, making them a victim of social engineering who "
        f"needs support and awareness rather than blame."
    )


def build_narrative(
    case: CaseDraft,
    case_type: str,
    dataset: ForensicsDataset,
    pois: List[Dict[str, Any]],
    evidence: List[Dict[str, Any]],
    linked_campaigns: List[Dict[str, Any]] | None = None,
) -> Tuple[str, str]:
    """Return ``(chapter_title, narrative)`` for ``case``."""
    chapter_title = _build_chapter_title(case, case_type, dataset, linked_campaigns)
    template_text = _template_narrative(case, case_type, dataset, pois, evidence)
    if linked_campaigns:
        emp_id = case.employee_ids[0] if case.employee_ids else "Unknown"
        emp_name = get_employee_name(dataset, emp_id)
        template_text = f"{template_text}\n\n{_build_phishing_paragraph(emp_name, linked_campaigns)}"
    narrative = _polish_with_llm(template_text)
    return chapter_title, narrative
