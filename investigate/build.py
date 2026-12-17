"""CLI and pipeline builder for producing output/cases.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List, Tuple

from investigate.campaigns import build_campaigns
from investigate.classify import classify_case
from investigate.correlate import CaseDraft, correlate_alerts
from investigate.evidence import build_evidence_chain
from investigate.loader import ForensicsDataset, get_employee_name, load_dataset, parse_timestamp
from investigate.narrative import build_narrative
from investigate.scoring import HUMAN_REVIEW_NOTE, score_persons_of_interest
from investigate.timeline import build_timeline


def _build_case_summary(
    case: CaseDraft,
    pois: List[Dict[str, Any]],
    timeline: List[Dict[str, str]],
    evidence: List[Dict[str, str]],
) -> str:
    """Create a plain-language one-paragraph summary for a case."""
    alert_count = len(case.alerts)
    sources = sorted({item["source"] for item in timeline})
    source_str = ", ".join(sources) if sources else "no sources"

    if pois:
        top = pois[0]
        top_desc = f"{top['name']} ({top['employee_id']}, confidence {top['confidence']:.2f})"
        key_reasons = "; ".join(top["reasons"][:2])
        reason_clause = f" Key indicators: {key_reasons}." if key_reasons else ""
    else:
        top_desc = "unattributed employee"
        reason_clause = ""

    return (
        f"{case.case_id} ({case.severity} severity) groups {alert_count} alert(s) "
        f"between {case.first_seen} and {case.last_seen} involving {top_desc} "
        f"across {source_str} ({len(timeline)} timeline events, {len(evidence)} "
        f"hashed evidence items).{reason_clause} "
        f"These findings are leads for human review, not a verdict."
    )


def _phish_timeline_events(
    campaign: Dict[str, Any],
    recipient: Dict[str, Any],
    dataset: ForensicsDataset,
) -> List[Dict[str, str]]:
    """Create phishing_email, phishing_click, and report timeline entries."""
    ev_id = str(recipient["event_id"])
    emp_id = str(recipient["employee_id"])
    rec = dataset.events_by_id.get(ev_id)
    if rec is None:
        return []
    meta = dataset.email_meta_by_id.get(ev_id, {})
    sender = campaign.get("sender", "unknown")
    subject = campaign.get("subject", "")
    link_url = meta.get("link_url", campaign.get("sender_domain", ""))

    entries: List[Dict[str, str]] = [
        {
            "timestamp": rec.timestamp_str,
            "source": "email",
            "kind": "phishing_email",
            "event_id": ev_id,
            "employee_id": emp_id,
            "description": f'Phishing email received from {sender} ("{subject}")',
        }
    ]

    clicked_at = meta.get("clicked_at", "").strip()
    if recipient.get("clicked"):
        click_ts = clicked_at or rec.timestamp_str
        entries.append(
            {
                "timestamp": click_ts,
                "source": "email",
                "kind": "phishing_click",
                "event_id": ev_id,
                "employee_id": emp_id,
                "description": f"Clicked link in phishing email from {sender} (url: {link_url})",
            }
        )

    if recipient.get("reported"):
        report_ts = clicked_at or rec.timestamp_str
        entries.append(
            {
                "timestamp": report_ts,
                "source": "email",
                "kind": "report",
                "event_id": ev_id,
                "employee_id": emp_id,
                "description": f"Reported suspicious email from {sender}",
            }
        )

    return entries


def _link_campaigns_to_drafts(
    drafts: List[CaseDraft],
    campaigns: List[Dict[str, Any]],
    dataset: ForensicsDataset,
) -> Tuple[Dict[str, List[Dict[str, Any]]], Dict[str, List[Dict[str, str]]]]:
    """Match clicked phishing recipients to existing cases or create victim cases."""
    case_campaigns: Dict[str, List[Dict[str, Any]]] = {d.case_id: [] for d in drafts}
    extra_timeline: Dict[str, List[Dict[str, str]]] = {d.case_id: [] for d in drafts}
    next_idx = len(drafts) + 1

    for camp in campaigns:
        for recip in camp.get("recipients", []):
            if not recip.get("clicked"):
                continue
            emp_id = str(recip.get("employee_id", ""))
            ev_id = str(recip.get("event_id", ""))
            rec = dataset.events_by_id.get(ev_id)
            if rec is None:
                continue

            meta = dataset.email_meta_by_id.get(ev_id, {})
            clicked_at = meta.get("clicked_at", "").strip() or rec.timestamp_str
            click_dt = parse_timestamp(clicked_at)

            # Find existing case for this employee whose window includes or follows the click
            candidates = [
                d
                for d in drafts
                if emp_id in d.employee_ids and parse_timestamp(d.last_seen) >= click_dt
            ]
            candidates.sort(key=lambda d: parse_timestamp(d.first_seen))

            if candidates:
                target = candidates[0]
            else:
                case_id = f"CASE-{next_idx:03d}"
                next_idx += 1
                emp_name = get_employee_name(dataset, emp_id)
                target = CaseDraft(
                    case_id=case_id,
                    title=f"Phishing link clicked by {emp_name} ({emp_id})",
                    severity="low",
                    employee_ids=[emp_id],
                    alerts=[],
                    first_seen=rec.timestamp_str,
                    last_seen=clicked_at,
                )
                drafts.append(target)
                case_campaigns[case_id] = []
                extra_timeline[case_id] = []

            if camp not in case_campaigns[target.case_id]:
                case_campaigns[target.case_id].append(camp)
            if target.case_id not in camp["linked_case_ids"]:
                camp["linked_case_ids"].append(target.case_id)

            extra_timeline[target.case_id].extend(
                _phish_timeline_events(camp, recip, dataset)
            )
            if rec.timestamp < parse_timestamp(target.first_seen):
                target.first_seen = rec.timestamp_str

    return case_campaigns, extra_timeline


def build_cases(
    data_dir: str | Path,
    alerts_path: str | Path,
    out_path: str | Path | None = None,
    mail_scores_path: str | Path | None = None,
    campaigns_out: str | Path | None = None,
) -> List[Dict[str, Any]]:
    """Run correlation, campaign linking, timeline, scoring, and evidence chaining."""
    resolved_scores = mail_scores_path
    if resolved_scores is None and out_path is not None:
        candidate = Path(out_path).parent / "mail_scores.json"
        if candidate.exists():
            resolved_scores = candidate

    dataset: ForensicsDataset = load_dataset(data_dir, mail_scores_path=resolved_scores)
    with Path(alerts_path).open("r", encoding="utf-8") as fh:
        alerts: List[Dict[str, Any]] = json.load(fh)

    drafts = correlate_alerts(alerts)
    campaigns = build_campaigns(dataset)
    case_campaigns, extra_timeline = _link_campaigns_to_drafts(drafts, campaigns, dataset)

    cases: List[Dict[str, Any]] = []
    kind_order = {"phishing_email": 0, "phishing_click": 1, "report": 2}

    for draft in drafts:
        linked_camps = case_campaigns.get(draft.case_id, [])
        phish_items = extra_timeline.get(draft.case_id, [])

        timeline = build_timeline(draft, dataset)
        phishing_arrival_ids = {
            p_item["event_id"]
            for p_item in phish_items
            if p_item.get("kind") == "phishing_email"
        }
        if phishing_arrival_ids:
            timeline = [
                item
                for item in timeline
                if not (item["event_id"] in phishing_arrival_ids and not item.get("kind"))
            ]
        existing_keys = {
            (item["event_id"], item.get("kind", "")) for item in timeline
        }
        for p_item in phish_items:
            if (p_item["event_id"], p_item.get("kind", "")) not in existing_keys:
                timeline.append(p_item)
        timeline.sort(
            key=lambda it: (
                parse_timestamp(it["timestamp"]),
                it["event_id"],
                kind_order.get(it.get("kind", ""), 9),
            )
        )

        timeline_records = [
            dataset.events_by_id[item["event_id"]]
            for item in timeline
            if item["event_id"] in dataset.events_by_id
        ]

        if not draft.alerts and linked_camps:
            case_type = "phishing_victim"
            emp_id = draft.employee_ids[0] if draft.employee_ids else ""
            pois = (
                [
                    {
                        "employee_id": emp_id,
                        "name": get_employee_name(dataset, emp_id),
                        "confidence": 0.25,
                        "reasons": [
                            "Clicked a deceptive phishing link; employee is a victim requiring support, not a suspect."
                        ],
                        "note": HUMAN_REVIEW_NOTE,
                    }
                ]
                if emp_id
                else []
            )
        else:
            case_type = classify_case(draft, dataset, timeline_records)
            pois = score_persons_of_interest(draft, dataset, case_type=case_type)

        lure_event_ids = {p_item["event_id"] for p_item in phish_items}
        evidence = build_evidence_chain(
            draft, dataset, extra_event_ids=lure_event_ids or None
        )
        chapter_title, narrative = build_narrative(
            draft, case_type, dataset, pois, evidence, linked_campaigns=linked_camps
        )
        summary = _build_case_summary(draft, pois, timeline, evidence)

        cases.append(
            {
                "case_id": draft.case_id,
                "title": draft.title,
                "chapter_title": chapter_title,
                "case_type": case_type,
                "narrative": narrative,
                "severity": draft.severity,
                "status": "open",
                "summary": summary,
                "first_seen": draft.first_seen,
                "last_seen": draft.last_seen,
                "persons_of_interest": pois,
                "alert_ids": [str(a.get("alert_id", "")) for a in draft.alerts],
                "campaign_ids": [c["campaign_id"] for c in linked_camps],
                "timeline": timeline,
                "evidence": evidence,
            }
        )

    if out_path is not None:
        out = Path(out_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("w", encoding="utf-8") as fh:
            json.dump(cases, fh, indent=2)

    if campaigns_out is not None:
        camp_out = Path(campaigns_out)
        camp_out.parent.mkdir(parents=True, exist_ok=True)
        with camp_out.open("w", encoding="utf-8") as fh:
            json.dump(campaigns, fh, indent=2)

    return cases


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build correlated forensic cases and campaigns from raw CSVs and alerts.json."
    )
    parser.add_argument("--data", required=True, help="Directory with raw CSV files")
    parser.add_argument("--alerts", required=True, help="Path to alerts.json")
    parser.add_argument("--out", required=True, help="Output path for cases.json")
    parser.add_argument("--mail-scores", default=None, help="Optional path to mail_scores.json")
    parser.add_argument(
        "--campaigns-out",
        default="output/campaigns.json",
        help="Output path for campaigns.json",
    )
    args = parser.parse_args(argv)

    cases = build_cases(
        args.data,
        args.alerts,
        args.out,
        mail_scores_path=args.mail_scores,
        campaigns_out=args.campaigns_out,
    )
    print(f"Built {len(cases)} case(s) -> {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
