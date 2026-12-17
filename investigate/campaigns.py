"""Phishing and impersonation campaign grouping for Branch Shield Forensics."""

from __future__ import annotations

from datetime import date
from typing import Any, Dict, List, Tuple

from investigate.loader import EventRecord, ForensicsDataset, parse_timestamp

CAMPAIGN_VERDICTS = {"phishing", "impersonation"}
YOUNG_DOMAIN_DAYS = 14
YOUNG_DOMAIN_BONUS = 0.03
RECIPIENT_BONUS_PER_EXTRA = 0.01
RECIPIENT_BONUS_CAP = 0.05


def _is_truthy_flag(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes"}


def _is_young_domain(registered_date: str, event_date: date) -> bool:
    if not registered_date:
        return False
    try:
        reg_dt = date.fromisoformat(registered_date.strip()[:10])
    except ValueError:
        return False
    return 0 <= (event_date - reg_dt).days <= YOUNG_DOMAIN_DAYS


def build_campaigns(dataset: ForensicsDataset) -> List[Dict[str, Any]]:
    """Group phishing and impersonation emails by (sender, subject, day).

    Returns a chronologically ordered list of campaign dicts with IDs
    CAMP-001, CAMP-002, ...
    """
    if not dataset.mail_scores_by_id:
        return []

    grouped: Dict[Tuple[str, str, str], List[EventRecord]] = {}
    for rec in dataset.email_events:
        score_entry = dataset.mail_scores_by_id.get(rec.event_id)
        if not score_entry:
            continue
        verdict = str(score_entry.get("verdict", "")).strip().lower()
        if verdict not in CAMPAIGN_VERDICTS:
            continue

        meta = dataset.email_meta_by_id.get(rec.event_id, {})
        sender = meta.get("from_address", "").strip().lower()
        subject = rec.raw_row.get("subject", "").strip()
        day_str = rec.timestamp.date().isoformat()
        grouped.setdefault((sender, subject, day_str), []).append(rec)

    drafts: List[Tuple[Any, Dict[str, Any]]] = []
    for (sender, subject, _day), records in grouped.items():
        records.sort(key=lambda r: (r.timestamp, r.event_id))
        first_rec = records[0]
        sender_domain = sender.split("@", 1)[1].lower() if "@" in sender else ""
        dom_row = dataset.domains_by_name.get(sender_domain, {})
        domain_info = {
            "registered_date": dom_row.get("registered_date", ""),
            "note_public": dom_row.get("note_public", ""),
        }

        verdicts = {
            str(dataset.mail_scores_by_id[r.event_id].get("verdict", "")).strip().lower()
            for r in records
        }
        kind = "impersonation" if verdicts == {"impersonation"} else "phishing_campaign"

        recipients: List[Dict[str, Any]] = []
        max_risk = 0.0
        for rec in records:
            meta = dataset.email_meta_by_id.get(rec.event_id, {})
            risk_val = float(dataset.mail_scores_by_id[rec.event_id].get("risk", 0.0))
            if risk_val > max_risk:
                max_risk = risk_val
            recipients.append(
                {
                    "employee_id": rec.employee_id,
                    "clicked": _is_truthy_flag(meta.get("clicked")),
                    "reported": _is_truthy_flag(meta.get("reported")),
                    "event_id": rec.event_id,
                }
            )

        sent_count = len(recipients)
        clicked_count = sum(1 for r in recipients if r["clicked"])
        reported_count = sum(1 for r in recipients if r["reported"])

        extra_bonus = min(RECIPIENT_BONUS_CAP, max(0, sent_count - 1) * RECIPIENT_BONUS_PER_EXTRA)
        domain_bonus = (
            YOUNG_DOMAIN_BONUS
            if _is_young_domain(domain_info["registered_date"], first_rec.timestamp.date())
            else 0.0
        )
        campaign_risk = round(min(1.0, max(0.0, max_risk + extra_bonus + domain_bonus)), 2)

        drafts.append(
            (
                (first_rec.timestamp, sender, subject),
                {
                    "kind": kind,
                    "sender": sender,
                    "sender_domain": sender_domain,
                    "subject": subject,
                    "first_seen": first_rec.timestamp_str,
                    "risk": campaign_risk,
                    "recipients": recipients,
                    "stats": {
                        "sent": sent_count,
                        "clicked": clicked_count,
                        "reported": reported_count,
                    },
                    "linked_case_ids": [],
                    "domain_info": domain_info,
                    "quarantined": False,
                },
            )
        )

    drafts.sort(key=lambda item: item[0])

    campaigns: List[Dict[str, Any]] = []
    for idx, (_, camp) in enumerate(drafts, start=1):
        campaigns.append({"campaign_id": f"CAMP-{idx:03d}", **camp})

    return campaigns
