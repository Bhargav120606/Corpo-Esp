"""Markdown investigation report generator for Branch Shield Forensics."""

from __future__ import annotations

from typing import Any, Dict, List


def _esc(value: Any) -> str:
    """Escape pipe characters for Markdown table cells."""
    return str(value).replace("|", "\\|").replace("\n", " ")


def _short_hash(hex_str: str, length: int = 12) -> str:
    """Return a shortened hash prefix for display in Markdown tables."""
    if not hex_str:
        return ""
    if len(hex_str) <= length:
        return hex_str
    return f"{hex_str[:length]}..."


def render_case_report(case: Dict[str, Any]) -> str:
    """Render a full Markdown investigation report for ``case``."""
    lines: List[str] = []

    case_id = case.get("case_id", "CASE-000")
    title = case.get("title", "Untitled Case")
    severity = str(case.get("severity", "unknown")).upper()
    status = case.get("status", "open")
    first_seen = case.get("first_seen", "")
    last_seen = case.get("last_seen", "")
    summary = case.get("summary", "")

    lines.append(f"# {case_id}: {title}")
    lines.append("")
    lines.append(f"- **Severity:** {severity}")
    lines.append(f"- **Status:** {status}")
    lines.append(f"- **Window:** `{first_seen}` to `{last_seen}`")
    lines.append(f"- **Linked Alerts:** {', '.join(case.get('alert_ids', [])) or 'None'}")
    lines.append("")

    lines.append("## Summary")
    lines.append("")
    lines.append(summary)
    lines.append("")

    lines.append("## Persons of Interest")
    lines.append("")
    pois = case.get("persons_of_interest", [])
    if not pois:
        lines.append("No persons of interest identified.")
        lines.append("")
    else:
        for poi in pois:
            emp_id = poi.get("employee_id", "")
            name = poi.get("name", emp_id)
            conf = float(poi.get("confidence", 0.0))
            lines.append(f"### {name} (`{emp_id}`) — Confidence: {conf:.2f}")
            lines.append("")
            for reason in poi.get("reasons", []):
                lines.append(f"- {reason}")
            note = poi.get("note", "Lead for human review, not a verdict.")
            lines.append(f"- *Note:* {note}")
            lines.append("")

    lines.append("## Timeline")
    lines.append("")
    timeline = case.get("timeline", [])
    if not timeline:
        lines.append("No timeline events recorded.")
        lines.append("")
    else:
        lines.append("| Timestamp | Source | Event ID | Employee | Description |")
        lines.append("|---|---|---|---|---|")
        for item in timeline:
            lines.append(
                f"| `{_esc(item.get('timestamp', ''))}` "
                f"| {_esc(item.get('source', ''))} "
                f"| `{_esc(item.get('event_id', ''))}` "
                f"| `{_esc(item.get('employee_id', ''))}` "
                f"| {_esc(item.get('description', ''))} |"
            )
        lines.append("")

    lines.append("## Tamper-Evident Evidence Chain")
    lines.append("")
    evidence = case.get("evidence", [])
    if not evidence:
        lines.append("No evidence items recorded.")
        lines.append("")
    else:
        lines.append("| Evidence ID | Event ID | Source | SHA-256 | Prev Hash | Summary |")
        lines.append("|---|---|---|---|---|---|")
        for ev in evidence:
            lines.append(
                f"| `{_esc(ev.get('evidence_id', ''))}` "
                f"| `{_esc(ev.get('event_id', ''))}` "
                f"| {_esc(ev.get('source', ''))} "
                f"| `{_short_hash(str(ev.get('sha256', '')))}` "
                f"| `{_short_hash(str(ev.get('prev_hash', '')))}` "
                f"| {_esc(ev.get('summary', ''))} |"
            )
        lines.append("")

    lines.append("## Recommended next steps for the investigator")
    lines.append("")
    lines.append("1. Preserve raw log files, endpoint disk images, and the SHA-256 evidence chain.")
    lines.append("2. Review and temporarily restrict access rights, VPN tokens, and external email permissions for the listed person(s) of interest.")
    lines.append("3. Conduct a structured human interview with the employee and their manager to verify whether there was a legitimate business need.")
    lines.append("4. Inspect external destinations, USB devices, and printed documents referenced in the timeline for sensitive client or pricing data.")
    lines.append("5. Escalate to Legal / HR only after human corroboration of the leads.")
    lines.append("")
    lines.append("---")
    lines.append("*All findings and confidence scores in this report are investigative leads for human review, not a verdict.*")
    lines.append("")

    return "\n".join(lines)
