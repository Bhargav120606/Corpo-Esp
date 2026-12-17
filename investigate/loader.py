"""CSV loader and lookup builder for Branch Shield Forensics."""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional

# Mapping from canonical source name to CSV filename.
# Note: ground_truth.json is intentionally excluded and must never be read.
SOURCE_FILES: Dict[str, str] = {
    "file_access": "file_access.csv",
    "email": "emails.csv",
    "usb": "usb_events.csv",
    "print": "print_logs.csv",
    "login": "logins.csv",
    "network": "network_logs.csv",
}


@dataclass(frozen=True)
class EventRecord:
    """Normalized reference to a single raw CSV event row."""

    event_id: str
    source: str
    timestamp: datetime
    timestamp_str: str
    employee_id: str
    raw_row: Dict[str, str]


@dataclass
class ForensicsDataset:
    """In-memory indexed view of all raw activity CSVs and employee records."""

    employees_by_id: Dict[str, Dict[str, str]] = field(default_factory=dict)
    employee_by_device: Dict[str, str] = field(default_factory=dict)
    events_by_id: Dict[str, EventRecord] = field(default_factory=dict)
    events_by_employee: Dict[str, List[EventRecord]] = field(default_factory=dict)


def parse_timestamp(value: str) -> datetime:
    """Parse an ISO-8601 timestamp string (with timezone offset)."""
    return datetime.fromisoformat(value.strip())


def _read_csv_rows(path: Path) -> List[Dict[str, str]]:
    """Read a UTF-8 CSV file into a list of raw string dicts."""
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8", newline="") as fh:
        return [dict(row) for row in csv.DictReader(fh)]


def load_dataset(data_dir: str | Path) -> ForensicsDataset:
    """Load employees and all activity CSVs from ``data_dir``.

    Never reads ``ground_truth.json``.
    """
    base = Path(data_dir)
    dataset = ForensicsDataset()

    for row in _read_csv_rows(base / "employees.csv"):
        emp_id = row.get("employee_id", "").strip()
        dev_id = row.get("device_id", "").strip()
        if emp_id:
            dataset.employees_by_id[emp_id] = row
        if dev_id and emp_id:
            dataset.employee_by_device[dev_id] = emp_id

    for source, filename in SOURCE_FILES.items():
        for row in _read_csv_rows(base / filename):
            event_id = row.get("event_id", "").strip()
            ts_str = row.get("timestamp", "").strip()
            if not event_id or not ts_str:
                continue

            emp_id = row.get("employee_id", "").strip()
            if not emp_id:
                dev_id = row.get("device_id", "").strip()
                emp_id = dataset.employee_by_device.get(dev_id, "")

            record = EventRecord(
                event_id=event_id,
                source=source,
                timestamp=parse_timestamp(ts_str),
                timestamp_str=ts_str,
                employee_id=emp_id,
                raw_row=row,
            )
            dataset.events_by_id[event_id] = record
            if emp_id:
                dataset.events_by_employee.setdefault(emp_id, []).append(record)

    for events in dataset.events_by_employee.values():
        events.sort(key=lambda ev: (ev.timestamp, ev.event_id))

    return dataset


def get_employee_name(dataset: ForensicsDataset, employee_id: str) -> str:
    """Return an employee's full name, falling back to ``employee_id``."""
    emp = dataset.employees_by_id.get(employee_id)
    if emp and emp.get("name"):
        return emp["name"].strip()
    return employee_id


def get_event(dataset: ForensicsDataset, event_id: str) -> Optional[EventRecord]:
    """Look up a single ``EventRecord`` by ``event_id``."""
    return dataset.events_by_id.get(event_id)
