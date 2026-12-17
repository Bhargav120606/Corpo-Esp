"""Case classification (insider exfiltration vs. possible account takeover)."""

from __future__ import annotations

from typing import Any, Dict, List

from investigate.correlate import CaseDraft
from investigate.loader import EventRecord, ForensicsDataset

CASE_TYPE_INSIDER = "insider_exfiltration"
CASE_TYPE_TAKEOVER = "possible_account_takeover"
CASE_TYPE_OTHER = "other"

MIN_FAILED_LOGINS_FOR_TAKEOVER = 3
_LOGIN_KEYWORDS = ("login", "brute", "takeover", "credential", "impossible_travel", "foreign")
_EXFIL_SOURCES = {"file_access", "email", "usb", "print", "network"}
_EXFIL_KEYWORDS = ("download", "exfil", "email", "usb", "print", "upload", "transfer", "copy")


def _has_suspicious_login_alert(alerts: List[Dict[str, Any]]) -> bool:
    for alert in alerts:
        text = " ".join(
            [
                str(alert.get("detector", "")),
                str(alert.get("title", "")),
                str(alert.get("explanation", "")),
            ]
        ).lower()
        if any(kw in text for kw in _LOGIN_KEYWORDS):
            return True
    return False


def _has_failed_then_success_login(events: List[EventRecord]) -> bool:
    """Detect >=3 failed logins followed by a successful login in timeline."""
    login_events = [ev for ev in events if ev.source == "login"]
    failed_streak = 0
    seen_locations: set[str] = set()
    for ev in login_events:
        ok = ev.raw_row.get("success", "").strip().lower() == "true"
        loc = ev.raw_row.get("location", "").strip().lower()
        if not ok:
            failed_streak += 1
            if loc:
                seen_locations.add(loc)
        else:
            if failed_streak >= MIN_FAILED_LOGINS_FOR_TAKEOVER:
                return True
            if loc and seen_locations and loc not in seen_locations and failed_streak >= 1:
                return True
            failed_streak = 0
            if loc:
                seen_locations.add(loc)
    return False


def _has_lookalike_inbound_email(alerts: List[Dict[str, Any]], events: List[EventRecord]) -> bool:
    """Detect inbound phishing / look-alike email indicators before exfiltration."""
    for alert in alerts:
        text = " ".join(
            [
                str(alert.get("detector", "")),
                str(alert.get("title", "")),
                str(alert.get("explanation", "")),
            ]
        ).lower()
        if "lookalike" in text or "look-alike" in text or "phish" in text:
            return True
    for ev in events:
        if ev.source == "email" and ev.raw_row.get("direction", "").strip().lower() == "inbound":
            subj = ev.raw_row.get("subject", "").lower()
            body = ev.raw_row.get("body_snippet", "").lower()
            if any(w in subj or w in body for w in ("verify password", "reset credentials", "urgent login", "look-alike")):
                return True
    return False


def _has_exfil_signal(alerts: List[Dict[str, Any]], dataset: ForensicsDataset) -> bool:
    for alert in alerts:
        for ev_id in alert.get("event_ids", []):
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None and rec.source in _EXFIL_SOURCES:
                return True
        text = " ".join(
            [
                str(alert.get("detector", "")),
                str(alert.get("title", "")),
                str(alert.get("explanation", "")),
            ]
        ).lower()
        if any(kw in text for kw in _EXFIL_KEYWORDS):
            return True
    return False


def classify_case(
    case: CaseDraft,
    dataset: ForensicsDataset,
    timeline_records: List[EventRecord] | None = None,
) -> str:
    """Classify a case from its alerts and raw events only.

    Never reads ``ground_truth.json`` or ``story.json``.
    """
    if timeline_records is None:
        timeline_records = []
        for emp_id in case.employee_ids:
            timeline_records.extend(dataset.events_by_employee.get(emp_id, []))

    has_exfil = _has_exfil_signal(case.alerts, dataset)
    suspicious_login = _has_suspicious_login_alert(case.alerts) or _has_failed_then_success_login(
        timeline_records
    )
    lookalike_inbound = _has_lookalike_inbound_email(case.alerts, timeline_records)

    if (suspicious_login or lookalike_inbound) and has_exfil:
        return CASE_TYPE_TAKEOVER

    if has_exfil:
        return CASE_TYPE_INSIDER

    return CASE_TYPE_OTHER
