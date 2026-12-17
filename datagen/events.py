"""Event buffer: collects raw events, then assigns globally unique IDs in time order."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

PREFIX = {"file_access": "f", "email": "e", "usb": "u", "print": "p", "login": "l", "network": "n"}
FILES = {
    "file_access": "file_access.csv", "email": "emails.csv", "usb": "usb_events.csv",
    "print": "print_logs.csv", "login": "logins.csv", "network": "network_logs.csv",
}
COLUMNS = {
    "file_access": ["event_id", "timestamp", "employee_id", "device_id", "file_path", "sensitivity", "action", "size_kb"],
    "email": ["event_id", "timestamp", "employee_id", "direction", "to_address", "subject", "body_snippet", "attachment_name", "attachment_size_kb"],
    "usb": ["event_id", "timestamp", "employee_id", "device_id", "usb_serial", "action", "files_copied", "size_mb", "registered"],
    "print": ["event_id", "timestamp", "employee_id", "document_name", "pages", "sensitivity"],
    "login": ["event_id", "timestamp", "employee_id", "device_id", "ip", "success", "location"],
    "network": ["event_id", "timestamp", "device_id", "src_ip", "dst_ip", "dst_domain", "bytes_out", "protocol", "port"],
}


@dataclass
class Event:
    source: str
    ts: datetime
    fields: dict
    tag: str | None = None  # ground-truth case tag, never written to CSV
    event_id: str = ""


@dataclass
class EventLog:
    events: list[Event] = field(default_factory=list)

    def add(self, source: str, ts: datetime, tag: str | None = None, **fields) -> None:
        self.events.append(Event(source, ts, fields, tag))

    def finalize(self) -> None:
        """Sort by time and assign IDs: prefix + 5-digit counter, unique across all sources."""
        self.events.sort(key=lambda e: (e.ts, e.source))
        for n, ev in enumerate(self.events, start=1):
            ev.event_id = f"{PREFIX[ev.source]}-{n:05d}"

    def rows(self, source: str) -> list[dict]:
        out = []
        for ev in self.events:
            if ev.source != source:
                continue
            row = {"event_id": ev.event_id, "timestamp": ev.ts.isoformat()}
            row.update(ev.fields)
            out.append(row)
        return out

    def ids_for(self, tag: str) -> list[str]:
        return [e.event_id for e in self.events if e.tag == tag]
