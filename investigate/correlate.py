"""Alert correlation into investigation cases."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Dict, List

from investigate.loader import parse_timestamp

CORRELATION_WINDOW_HOURS = 48

SEVERITY_RANK: Dict[str, int] = {
    "critical": 4,
    "high": 3,
    "medium": 2,
    "low": 1,
}


@dataclass
class CaseDraft:
    """Intermediate correlated case before timeline, scoring, and evidence."""

    case_id: str
    title: str
    severity: str
    employee_ids: List[str]
    alerts: List[Dict[str, Any]]
    first_seen: str
    last_seen: str


def _max_severity(alerts: List[Dict[str, Any]]) -> str:
    """Return the highest severity among ``alerts``."""
    return max(
        (str(a.get("severity", "low")).lower() for a in alerts),
        key=lambda sev: SEVERITY_RANK.get(sev, 0),
        default="low",
    )


def _build_case_title(alerts: List[Dict[str, Any]], employee_id: str) -> str:
    """Generate a concise human-readable title from the case's alert titles."""
    ranked = sorted(
        alerts,
        key=lambda a: (
            -SEVERITY_RANK.get(str(a.get("severity", "low")).lower(), 0),
            -float(a.get("score", 0.0)),
            str(a.get("first_seen", "")),
        ),
    )

    seen_titles: List[str] = []
    for alert in ranked:
        raw_title = str(alert.get("title", "")).strip().rstrip(".")
        if raw_title and raw_title not in seen_titles:
            seen_titles.append(raw_title)
        if len(seen_titles) == 2:
            break

    if not seen_titles:
        base = "Suspicious activity"
    elif len(seen_titles) == 1:
        base = seen_titles[0]
    else:
        second = seen_titles[1]
        if len(second) > 1 and second[0].isupper() and not second[:2].isupper():
            second = second[0].lower() + second[1:]
        base = f"{seen_titles[0]} and {second}"

    if employee_id and employee_id not in base:
        return f"{base} by {employee_id}"
    return base


def correlate_alerts(
    alerts: List[Dict[str, Any]],
    window_hours: int = CORRELATION_WINDOW_HOURS,
) -> List[CaseDraft]:
    """Group alerts by employee_id and merge those within ``window_hours``.

    Cases are ordered by severity (critical first), then first_seen ascending,
    and numbered CASE-001, CASE-002, ...
    """
    if not alerts:
        return []

    by_employee: Dict[str, List[Dict[str, Any]]] = {}
    for alert in alerts:
        emp_id = str(alert.get("employee_id", "")).strip()
        by_employee.setdefault(emp_id, []).append(alert)

    gap = timedelta(hours=window_hours)
    clusters: List[Dict[str, Any]] = []

    for emp_id, emp_alerts in by_employee.items():
        sorted_alerts = sorted(
            emp_alerts,
            key=lambda a: (
                parse_timestamp(str(a["first_seen"])),
                parse_timestamp(str(a["last_seen"])),
                str(a.get("alert_id", "")),
            ),
        )

        current_group: List[Dict[str, Any]] = []
        group_first_dt: datetime | None = None
        group_last_dt: datetime | None = None
        group_first_str = ""
        group_last_str = ""

        for alert in sorted_alerts:
            a_first_str = str(alert["first_seen"])
            a_last_str = str(alert["last_seen"])
            a_first_dt = parse_timestamp(a_first_str)
            a_last_dt = parse_timestamp(a_last_str)

            if not current_group:
                current_group = [alert]
                group_first_dt = a_first_dt
                group_last_dt = a_last_dt
                group_first_str = a_first_str
                group_last_str = a_last_str
                continue

            assert group_last_dt is not None and group_first_dt is not None
            if a_first_dt - group_last_dt <= gap:
                current_group.append(alert)
                if a_first_dt < group_first_dt:
                    group_first_dt = a_first_dt
                    group_first_str = a_first_str
                if a_last_dt > group_last_dt:
                    group_last_dt = a_last_dt
                    group_last_str = a_last_str
            else:
                clusters.append(
                    {
                        "employee_id": emp_id,
                        "alerts": current_group,
                        "severity": _max_severity(current_group),
                        "first_dt": group_first_dt,
                        "first_seen": group_first_str,
                        "last_seen": group_last_str,
                    }
                )
                current_group = [alert]
                group_first_dt = a_first_dt
                group_last_dt = a_last_dt
                group_first_str = a_first_str
                group_last_str = a_last_str

        if current_group:
            clusters.append(
                {
                    "employee_id": emp_id,
                    "alerts": current_group,
                    "severity": _max_severity(current_group),
                    "first_dt": group_first_dt,
                    "first_seen": group_first_str,
                    "last_seen": group_last_str,
                }
            )

    clusters.sort(
        key=lambda c: (
            -SEVERITY_RANK.get(c["severity"], 0),
            c["first_dt"],
            c["employee_id"],
        )
    )

    cases: List[CaseDraft] = []
    for idx, cluster in enumerate(clusters, start=1):
        emp_id = cluster["employee_id"]
        cases.append(
            CaseDraft(
                case_id=f"CASE-{idx:03d}",
                title=_build_case_title(cluster["alerts"], emp_id),
                severity=cluster["severity"],
                employee_ids=[emp_id] if emp_id else [],
                alerts=cluster["alerts"],
                first_seen=cluster["first_seen"],
                last_seen=cluster["last_seen"],
            )
        )

    return cases
