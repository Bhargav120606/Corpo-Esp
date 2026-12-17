"""Timeline construction across all log sources for an investigation case."""

from __future__ import annotations

from datetime import timedelta
from typing import Any, Callable, Dict, List

from investigate.correlate import CaseDraft
from investigate.loader import EventRecord, ForensicsDataset, parse_timestamp

CONTEXT_WINDOW_HOURS = 24


def _format_kb(kb_str: str) -> str:
    """Format a kilobyte string as KB or MB."""
    try:
        kb = float(kb_str)
    except (TypeError, ValueError):
        return f"{kb_str} KB"
    if kb >= 1024:
        return f"{kb / 1024:.1f} MB"
    if kb.is_integer():
        return f"{int(kb)} KB"
    return f"{kb:.1f} KB"


def _format_bytes(bytes_str: str) -> str:
    """Format a byte count string as B, KB, or MB."""
    try:
        num = float(bytes_str)
    except (TypeError, ValueError):
        return f"{bytes_str} B"
    if num >= 1024 * 1024:
        return f"{num / (1024 * 1024):.1f} MB"
    if num >= 1024:
        return f"{num / 1024:.1f} KB"
    return f"{int(num)} B"


def _fmt_file_access(row: Dict[str, str]) -> str:
    verbs = {"open": "Opened", "download": "Downloaded", "copy": "Copied", "delete": "Deleted"}
    action = row.get("action", "accessed").strip().lower()
    verb = verbs.get(action, action.capitalize())
    path = row.get("file_path", "unknown")
    sens = row.get("sensitivity", "unknown")
    size = _format_kb(row.get("size_kb", "0"))
    return f"{verb} {path} ({sens}, {size})"


def _fmt_email(row: Dict[str, str]) -> str:
    direction = row.get("direction", "outbound").strip().lower()
    to_addr = row.get("to_address", "unknown")
    subject = row.get("subject", "")
    att = row.get("attachment_name", "").strip()
    att_kb = row.get("attachment_size_kb", "").strip()
    base = f"Email ({direction}) to {to_addr}"
    if subject:
        base += f' "{subject}"'
    if att:
        size_part = f", {_format_kb(att_kb)}" if att_kb else ""
        base += f" [attachment: {att}{size_part}]"
    return base


def _fmt_usb(row: Dict[str, str]) -> str:
    action = row.get("action", "copy").strip().lower()
    serial = row.get("usb_serial", "unknown")
    reg = "registered" if row.get("registered", "").strip().lower() == "true" else "unregistered"
    if action == "insert":
        return f"Inserted {reg} USB {serial}"
    files = row.get("files_copied", "0")
    size_mb = row.get("size_mb", "0")
    return f"Copied {files} files ({size_mb} MB) to {reg} USB {serial}"


def _fmt_print(row: Dict[str, str]) -> str:
    doc = row.get("document_name", "unknown")
    pages = row.get("pages", "0")
    sens = row.get("sensitivity", "unknown")
    return f"Printed {doc} ({pages} pages, {sens})"


def _fmt_login(row: Dict[str, str]) -> str:
    ok = row.get("success", "").strip().lower() == "true"
    status = "Successful" if ok else "Failed"
    ip = row.get("ip", "unknown")
    loc = row.get("location", "unknown")
    return f"{status} login from {ip} ({loc})"


def _fmt_network(row: Dict[str, str]) -> str:
    proto = row.get("protocol", "TCP")
    port = row.get("port", "")
    domain = row.get("dst_domain") or row.get("dst_ip", "unknown")
    vol = _format_bytes(row.get("bytes_out", "0"))
    port_str = f":{port}" if port else ""
    return f"Network {proto}{port_str} to {domain} ({vol} out)"


_FORMATTERS: Dict[str, Callable[[Dict[str, str]], str]] = {
    "file_access": _fmt_file_access,
    "email": _fmt_email,
    "usb": _fmt_usb,
    "print": _fmt_print,
    "login": _fmt_login,
    "network": _fmt_network,
}


def describe_event(record: EventRecord) -> str:
    """Return a human-readable description for any ``EventRecord``."""
    formatter = _FORMATTERS.get(record.source)
    if formatter:
        return formatter(record.raw_row)
    return f"{record.source} event {record.event_id}"


def build_timeline(
    case: CaseDraft,
    dataset: ForensicsDataset,
    context_hours: int = CONTEXT_WINDOW_HOURS,
) -> List[Dict[str, str]]:
    """Build a sorted timeline for ``case``.

    Includes every raw event referenced by the case's alerts, plus all events
    for the case's employees across all six sources within ``context_hours``
    before ``first_seen`` and after ``last_seen``.
    """
    window = timedelta(hours=context_hours)
    start_dt = parse_timestamp(case.first_seen) - window
    end_dt = parse_timestamp(case.last_seen) + window

    collected: Dict[str, EventRecord] = {}

    for alert in case.alerts:
        for ev_id in alert.get("event_ids", []):
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None:
                collected[rec.event_id] = rec

    for emp_id in case.employee_ids:
        for rec in dataset.events_by_employee.get(emp_id, []):
            if start_dt <= rec.timestamp <= end_dt:
                collected[rec.event_id] = rec

    ordered = sorted(collected.values(), key=lambda r: (r.timestamp, r.event_id))
    return [
        {
            "timestamp": rec.timestamp_str,
            "source": rec.source,
            "event_id": rec.event_id,
            "employee_id": rec.employee_id,
            "description": describe_event(rec),
        }
        for rec in ordered
    ]
