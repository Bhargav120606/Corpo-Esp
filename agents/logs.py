"""Compact, prioritized per-employee log loader for AI suspect personas.

Intentionally never reads ``ground_truth.json``.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List

import pandas as pd

MAX_SUMMARY_LINES = 40


@dataclass(frozen=True)
class EmployeeEvent:
    """Normalized single activity event for an employee."""

    priority: int
    date: str
    time: str
    source: str
    description: str
    keywords: tuple[str, ...]

    def to_line(self) -> str:
        return f"{self.date} {self.time} [{self.source}] {self.description}"


def _read_csv_if_exists(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame()
    return pd.read_csv(path, dtype=str).fillna("")


def _split_dt(ts: str) -> tuple[str, str]:
    if "T" in ts:
        date_part, rest = ts.split("T", 1)
        return date_part, rest[:5]
    return ts[:10], ts[11:16]


def _is_after_hours(time_hhmm: str) -> bool:
    try:
        hour = int(time_hhmm.split(":")[0])
    except (ValueError, IndexError):
        return False
    return hour < 7 or hour >= 20


def load_employee_info(employee_id: str, data_dir: Path) -> Dict[str, str]:
    """Return basic employee row from ``employees.csv``."""
    df = _read_csv_if_exists(data_dir / "employees.csv")
    if df.empty:
        return {"employee_id": employee_id, "name": employee_id, "department": "", "role": "", "personal_email": ""}
    match = df[df["employee_id"].str.strip() == employee_id]
    if match.empty:
        return {"employee_id": employee_id, "name": employee_id, "department": "", "role": "", "personal_email": ""}
    row = match.iloc[0]
    return {k: str(row.get(k, "")).strip() for k in row.index}


def load_employee_events(employee_id: str, data_dir: Path, limit: int = MAX_SUMMARY_LINES) -> List[EmployeeEvent]:
    """Load and prioritize up to ``limit`` events belonging to ``employee_id``."""
    emp = load_employee_info(employee_id, data_dir)
    device_id = emp.get("device_id", "")
    personal_email = emp.get("personal_email", "").lower()

    events: List[EmployeeEvent] = []

    # 1. File access
    fa = _read_csv_if_exists(data_dir / "file_access.csv")
    if not fa.empty:
        sub = fa[(fa["employee_id"] == employee_id) | ((fa["employee_id"] == "") & (fa["device_id"] == device_id))]
        for _, row in sub.iterrows():
            date_s, time_s = _split_dt(row["timestamp"])
            sens = row["sensitivity"].lower()
            action = row["action"].lower()
            fpath = row["file_path"]
            prio = 10 if sens == "confidential" else (4 if action in {"download", "copy"} else 1)
            if _is_after_hours(time_s):
                prio += 5
            fname = Path(fpath).name.lower()
            events.append(
                EmployeeEvent(
                    priority=prio,
                    date=date_s,
                    time=time_s,
                    source="file_access",
                    description=f"{action} {fpath} ({sens}, {row['size_kb']} KB)",
                    keywords=(fpath.lower(), fname, sens, action, time_s),
                )
            )

    # 2. Emails
    em = _read_csv_if_exists(data_dir / "emails.csv")
    if not em.empty:
        sub = em[em["employee_id"] == employee_id]
        for _, row in sub.iterrows():
            date_s, time_s = _split_dt(row["timestamp"])
            to_addr = row["to_address"]
            att = row["attachment_name"]
            subj = row["subject"]
            is_ext = "@" in to_addr and not to_addr.lower().endswith("@dundermifflin.example")
            is_personal = bool(personal_email and to_addr.lower() == personal_email)
            prio = 12 if (is_personal or (is_ext and att)) else (8 if (is_ext or att) else 2)
            if "paperplex" in (to_addr + subj + row["body_snippet"]).lower():
                prio += 10
            att_note = f", attachment={att}" if att else ""
            events.append(
                EmployeeEvent(
                    priority=prio,
                    date=date_s,
                    time=time_s,
                    source="email",
                    description=f"{row['direction']} to {to_addr}: {subj}{att_note}",
                    keywords=(to_addr.lower(), att.lower(), subj.lower(), "email", time_s),
                )
            )

    # 3. USB events
    usb = _read_csv_if_exists(data_dir / "usb_events.csv")
    if not usb.empty:
        sub = usb[(usb["employee_id"] == employee_id) | ((usb["employee_id"] == "") & (usb["device_id"] == device_id))]
        for _, row in sub.iterrows():
            date_s, time_s = _split_dt(row["timestamp"])
            reg = row["registered"].lower() == "true"
            prio = 14 if not reg else 7
            if _is_after_hours(time_s):
                prio += 4
            events.append(
                EmployeeEvent(
                    priority=prio,
                    date=date_s,
                    time=time_s,
                    source="usb",
                    description=f"{row['action']} usb={row['usb_serial']} (registered={row['registered']}, files={row['files_copied']}, {row['size_mb']} MB)",
                    keywords=("usb", row["usb_serial"].lower(), time_s),
                )
            )

    # 4. Print logs
    pr = _read_csv_if_exists(data_dir / "print_logs.csv")
    if not pr.empty:
        sub = pr[pr["employee_id"] == employee_id]
        for _, row in sub.iterrows():
            date_s, time_s = _split_dt(row["timestamp"])
            sens = row["sensitivity"].lower()
            prio = 11 if sens == "confidential" else 3
            if _is_after_hours(time_s):
                prio += 4
            doc = row["document_name"]
            events.append(
                EmployeeEvent(
                    priority=prio,
                    date=date_s,
                    time=time_s,
                    source="print",
                    description=f"printed {doc} ({row['pages']} pages, {sens})",
                    keywords=("print", doc.lower(), sens, time_s),
                )
            )

    # 5. Logins
    lg = _read_csv_if_exists(data_dir / "logins.csv")
    if not lg.empty:
        sub = lg[(lg["employee_id"] == employee_id) | ((lg["employee_id"] == "") & (lg["device_id"] == device_id))]
        for _, row in sub.iterrows():
            date_s, time_s = _split_dt(row["timestamp"])
            ok = row["success"].lower() == "true"
            loc = row["location"]
            prio = 9 if (not ok or _is_after_hours(time_s) or "remote" in loc.lower()) else 1
            events.append(
                EmployeeEvent(
                    priority=prio,
                    date=date_s,
                    time=time_s,
                    source="login",
                    description=f"login success={row['success']} ip={row['ip']} location={loc}",
                    keywords=("login", row["ip"].lower(), loc.lower(), time_s),
                )
            )

    # 6. Network logs (mapped via device_id)
    net = _read_csv_if_exists(data_dir / "network_logs.csv")
    if not net.empty and device_id:
        sub = net[net["device_id"] == device_id]
        for _, row in sub.iterrows():
            date_s, time_s = _split_dt(row["timestamp"])
            domain = row["dst_domain"]
            bytes_out = int(float(row["bytes_out"] or 0))
            prio = 10 if (bytes_out >= 1_000_000 or _is_after_hours(time_s)) else 2
            events.append(
                EmployeeEvent(
                    priority=prio,
                    date=date_s,
                    time=time_s,
                    source="network",
                    description=f"{row['protocol']}:{row['port']} -> {domain} ({bytes_out} B)",
                    keywords=("network", domain.lower(), time_s),
                )
            )

    # Keep highest priority first, then chronological for readability
    events.sort(key=lambda e: (-e.priority, e.date, e.time))
    selected = events[:limit]
    selected.sort(key=lambda e: (e.date, e.time))
    return selected
