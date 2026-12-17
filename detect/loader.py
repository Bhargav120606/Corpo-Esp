"""Load synthetic activity log CSVs into normalized pandas DataFrames."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

EMAIL_META_COLUMNS = [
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

DOMAIN_COLUMNS = ["domain", "registered_date", "registrar", "note_public"]


def _parse_bool_series(series: pd.Series) -> pd.Series:
    """Convert a string or boolean series into strict booleans."""
    if series.dtype == bool:
        return series
    return (
        series.astype(str)
        .str.strip()
        .str.lower()
        .map({"true": True, "1": True, "yes": True, "false": False, "0": False, "no": False})
        .fillna(False)
        .astype(bool)
    )


def _parse_timestamps(series: pd.Series) -> pd.Series:
    """Parse ISO 8601 timestamps while preserving local offset (+05:30)."""
    if series.empty:
        return pd.to_datetime(series)
    return pd.to_datetime(series, format="ISO8601")


@dataclass(frozen=True)
class LogDataset:
    """Container for all loaded activity log DataFrames."""

    employees: pd.DataFrame
    file_access: pd.DataFrame
    emails: pd.DataFrame
    usb_events: pd.DataFrame
    print_logs: pd.DataFrame
    logins: pd.DataFrame
    network_logs: pd.DataFrame
    email_meta: pd.DataFrame = field(default_factory=lambda: pd.DataFrame(columns=EMAIL_META_COLUMNS))
    domains: pd.DataFrame = field(default_factory=lambda: pd.DataFrame(columns=DOMAIN_COLUMNS))


def load_logs(data_dir: str | Path) -> LogDataset:
    """Load all activity CSVs from ``data_dir`` and map devices to employees.

    Note: Intentionally never reads ``ground_truth.json``.
    """
    base = Path(data_dir)

    employees = pd.read_csv(base / "employees.csv", dtype=str).fillna("")
    device_to_emp: dict[str, str] = dict(
        zip(employees["device_id"].str.strip(), employees["employee_id"].str.strip())
    )

    file_access = pd.read_csv(base / "file_access.csv")
    if not file_access.empty:
        file_access["timestamp"] = _parse_timestamps(file_access["timestamp"])
        file_access["size_kb"] = pd.to_numeric(file_access["size_kb"], errors="coerce").fillna(0.0)
        if "employee_id" not in file_access.columns:
            file_access["employee_id"] = file_access["device_id"].map(device_to_emp)
        else:
            file_access["employee_id"] = file_access["employee_id"].fillna(
                file_access["device_id"].map(device_to_emp)
            )

    emails = pd.read_csv(base / "emails.csv")
    if not emails.empty:
        emails["timestamp"] = _parse_timestamps(emails["timestamp"])
        emails["attachment_name"] = emails["attachment_name"].fillna("").astype(str)
        emails["attachment_size_kb"] = pd.to_numeric(
            emails["attachment_size_kb"], errors="coerce"
        ).fillna(0.0)
        emails["to_address"] = emails["to_address"].fillna("").astype(str)
        emails["subject"] = emails["subject"].fillna("").astype(str)
        emails["body_snippet"] = emails["body_snippet"].fillna("").astype(str)

    usb_events = pd.read_csv(base / "usb_events.csv")
    if not usb_events.empty:
        usb_events["timestamp"] = _parse_timestamps(usb_events["timestamp"])
        usb_events["registered"] = _parse_bool_series(usb_events["registered"])
        usb_events["files_copied"] = pd.to_numeric(
            usb_events["files_copied"], errors="coerce"
        ).fillna(0)
        usb_events["size_mb"] = pd.to_numeric(usb_events["size_mb"], errors="coerce").fillna(0.0)
        if "employee_id" not in usb_events.columns:
            usb_events["employee_id"] = usb_events["device_id"].map(device_to_emp)
        else:
            usb_events["employee_id"] = usb_events["employee_id"].fillna(
                usb_events["device_id"].map(device_to_emp)
            )

    print_logs = pd.read_csv(base / "print_logs.csv")
    if not print_logs.empty:
        print_logs["timestamp"] = _parse_timestamps(print_logs["timestamp"])
        print_logs["pages"] = pd.to_numeric(print_logs["pages"], errors="coerce").fillna(0)

    logins = pd.read_csv(base / "logins.csv")
    if not logins.empty:
        logins["timestamp"] = _parse_timestamps(logins["timestamp"])
        logins["success"] = _parse_bool_series(logins["success"])
        if "employee_id" not in logins.columns:
            logins["employee_id"] = logins["device_id"].map(device_to_emp)
        else:
            logins["employee_id"] = logins["employee_id"].fillna(
                logins["device_id"].map(device_to_emp)
            )

    network_logs = pd.read_csv(base / "network_logs.csv")
    if not network_logs.empty:
        network_logs["timestamp"] = _parse_timestamps(network_logs["timestamp"])
        network_logs["bytes_out"] = pd.to_numeric(
            network_logs["bytes_out"], errors="coerce"
        ).fillna(0.0)
        network_logs["dst_domain"] = network_logs["dst_domain"].fillna("").astype(str)
        network_logs["employee_id"] = network_logs["device_id"].map(device_to_emp).fillna("UNKNOWN")

    email_meta_path = base / "email_meta.csv"
    if email_meta_path.exists():
        email_meta = pd.read_csv(email_meta_path, dtype=str).fillna("")
        for col in EMAIL_META_COLUMNS:
            if col not in email_meta.columns:
                email_meta[col] = ""
    else:
        email_meta = pd.DataFrame(columns=EMAIL_META_COLUMNS)

    domains_path = base / "domains.csv"
    if domains_path.exists():
        domains = pd.read_csv(domains_path, dtype=str).fillna("")
        for col in DOMAIN_COLUMNS:
            if col not in domains.columns:
                domains[col] = ""
    else:
        domains = pd.DataFrame(columns=DOMAIN_COLUMNS)

    return LogDataset(
        employees=employees,
        file_access=file_access,
        emails=emails,
        usb_events=usb_events,
        print_logs=print_logs,
        logins=logins,
        network_logs=network_logs,
        email_meta=email_meta,
        domains=domains,
    )
