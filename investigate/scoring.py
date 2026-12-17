"""Confidence scoring and plain-language reasoning for persons of interest."""

from __future__ import annotations

from datetime import date
from typing import Any, Dict, List, Set

from investigate.correlate import CaseDraft
from investigate.loader import EventRecord, ForensicsDataset, get_employee_name, parse_timestamp

# Named scoring weights (kept at top of module for transparency).
SEVERITY_WEIGHTS: Dict[str, float] = {
    "critical": 1.00,
    "high": 0.85,
    "medium": 0.65,
    "low": 0.45,
}
EXTRA_CHANNEL_BONUS = 0.10
EXTRA_CHANNEL_CAP = 0.30
RESIGNATION_WINDOW_DAYS = 14
RESIGNATION_BONUS = 0.15
AFTER_HOURS_BONUS = 0.10
SINGLE_LOW_ALERT_PENALTY = 0.20
TAKEOVER_CONFIDENCE_PENALTY = 0.25

WORK_HOUR_START = 9
WORK_HOUR_END = 18

HUMAN_REVIEW_NOTE = "Lead for human review, not a verdict."


def _is_after_hours(record: EventRecord) -> bool:
    """Return True if the event occurred outside 09:00-18:00 or on a weekend."""
    dt = record.timestamp
    if dt.weekday() >= 5:
        return True
    return dt.hour < WORK_HOUR_START or dt.hour >= WORK_HOUR_END


def _collect_employee_events(
    alerts: List[Dict[str, Any]],
    dataset: ForensicsDataset,
    employee_id: str,
) -> List[EventRecord]:
    """Collect unique EventRecords referenced by ``alerts`` for ``employee_id``."""
    seen: Set[str] = set()
    records: List[EventRecord] = []
    for alert in alerts:
        for ev_id in alert.get("event_ids", []):
            if ev_id in seen:
                continue
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None and rec.employee_id == employee_id:
                seen.add(ev_id)
                records.append(rec)
    return records


def _build_reasons(
    emp_alerts: List[Dict[str, Any]],
    events: List[EventRecord],
    dataset: ForensicsDataset,
    employee_id: str,
    resign_days: int | None,
    after_hours_count: int,
) -> List[str]:
    """Generate plain-language reasons referencing real numbers from the events."""
    reasons: List[str] = []

    file_events = [e for e in events if e.source == "file_access"]
    if file_events:
        conf_count = sum(
            1 for e in file_events if e.raw_row.get("sensitivity", "").lower() == "confidential"
        )
        total_kb = sum(float(e.raw_row.get("size_kb") or 0) for e in file_events)
        size_str = f"{total_kb / 1024:.1f} MB" if total_kb >= 1024 else f"{int(total_kb)} KB"
        reasons.append(
            f"Accessed {len(file_events)} file(s) ({conf_count} confidential, {size_str} total)"
        )

    usb_events = [e for e in events if e.source == "usb"]
    if usb_events:
        copied = sum(int(float(e.raw_row.get("files_copied") or 0)) for e in usb_events)
        mb = sum(float(e.raw_row.get("size_mb") or 0) for e in usb_events)
        unreg = sum(1 for e in usb_events if e.raw_row.get("registered", "").lower() != "true")
        reg_note = "unregistered" if unreg > 0 else "registered"
        reasons.append(f"Copied {copied} file(s) ({mb:.1f} MB) to {reg_note} USB device")

    email_events = [e for e in events if e.source == "email"]
    if email_events:
        outbound = [e for e in email_events if e.raw_row.get("direction", "").lower() == "outbound"]
        att_count = sum(1 for e in email_events if e.raw_row.get("attachment_name", "").strip())
        reasons.append(
            f"Sent {len(outbound)} outbound email(s) with {att_count} attachment(s)"
        )

    print_events = [e for e in events if e.source == "print"]
    if print_events:
        pages = sum(int(float(e.raw_row.get("pages") or 0)) for e in print_events)
        reasons.append(f"Printed {pages} page(s) across {len(print_events)} print job(s)")

    net_events = [e for e in events if e.source == "network"]
    if net_events:
        bytes_out = sum(float(e.raw_row.get("bytes_out") or 0) for e in net_events)
        domains = sorted({e.raw_row.get("dst_domain", "") for e in net_events if e.raw_row.get("dst_domain")})
        mb_out = bytes_out / (1024 * 1024)
        dom_str = ", ".join(domains[:2]) if domains else "external host"
        reasons.append(f"Transferred {mb_out:.1f} MB over network to {dom_str}")

    if after_hours_count > 0 and events:
        reasons.append(
            f"{after_hours_count} of {len(events)} alert-linked event(s) occurred outside working hours"
        )

    if resign_days is not None:
        emp = dataset.employees_by_id.get(employee_id, {})
        rdate = emp.get("resignation_date", "")
        if resign_days >= 0:
            reasons.append(f"Resigned on {rdate} ({resign_days} day(s) after case activity)")
        else:
            reasons.append(f"Resigned on {rdate} ({abs(resign_days)} day(s) before case activity)")

    if not reasons:
        reasons.append(f"Triggered {len(emp_alerts)} alert(s) in this case")

    return reasons


def score_persons_of_interest(
    case: CaseDraft,
    dataset: ForensicsDataset,
    case_type: str = "insider_exfiltration",
) -> List[Dict[str, Any]]:
    """Compute confidence scores and reasons for each employee in ``case``."""
    case_start_date = parse_timestamp(case.first_seen).date()
    case_end_date = parse_timestamp(case.last_seen).date()

    pois: List[Dict[str, Any]] = []
    for emp_id in case.employee_ids:
        emp_alerts = [a for a in case.alerts if a.get("employee_id") == emp_id]
        if not emp_alerts:
            continue

        base = max(
            float(a.get("score", 0.0)) * SEVERITY_WEIGHTS.get(str(a.get("severity", "low")).lower(), 0.45)
            for a in emp_alerts
        )

        events = _collect_employee_events(emp_alerts, dataset, emp_id)
        channels = {ev.source for ev in events}
        extra_channels = max(0, len(channels) - 1)
        channel_bonus = min(EXTRA_CHANNEL_CAP, extra_channels * EXTRA_CHANNEL_BONUS)

        resign_bonus = 0.0
        resign_days: int | None = None
        emp_row = dataset.employees_by_id.get(emp_id, {})
        if emp_row.get("status", "").strip().lower() == "resigned":
            rdate_str = emp_row.get("resignation_date", "").strip()
            if rdate_str:
                try:
                    rdate = date.fromisoformat(rdate_str[:10])
                    if abs((rdate - case_end_date).days) <= RESIGNATION_WINDOW_DAYS or abs(
                        (rdate - case_start_date).days
                    ) <= RESIGNATION_WINDOW_DAYS:
                        resign_bonus = RESIGNATION_BONUS
                        resign_days = (rdate - case_end_date).days
                except ValueError:
                    pass

        after_hours_count = sum(1 for ev in events if _is_after_hours(ev))
        after_hours_bonus = (
            AFTER_HOURS_BONUS if events and after_hours_count > (len(events) / 2.0) else 0.0
        )

        low_penalty = (
            SINGLE_LOW_ALERT_PENALTY
            if len(emp_alerts) == 1 and str(emp_alerts[0].get("severity", "")).lower() == "low"
            else 0.0
        )
        takeover_penalty = TAKEOVER_CONFIDENCE_PENALTY if case_type == "possible_account_takeover" else 0.0

        raw_score = base + channel_bonus + resign_bonus + after_hours_bonus - low_penalty - takeover_penalty
        confidence = round(min(1.0, max(0.0, raw_score)), 2)

        reasons = _build_reasons(
            emp_alerts=emp_alerts,
            events=events,
            dataset=dataset,
            employee_id=emp_id,
            resign_days=resign_days,
            after_hours_count=after_hours_count,
        )
        if case_type == "possible_account_takeover":
            reasons.insert(
                0,
                "Account may have been taken over (suspicious login or phishing activity preceded exfiltration)",
            )

        pois.append(
            {
                "employee_id": emp_id,
                "name": get_employee_name(dataset, emp_id),
                "confidence": confidence,
                "reasons": reasons,
                "note": HUMAN_REVIEW_NOTE,
            }
        )

    pois.sort(key=lambda p: (-p["confidence"], p["employee_id"]))
    return pois
