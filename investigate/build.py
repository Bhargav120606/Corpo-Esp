"""CLI and pipeline builder for producing output/cases.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List

from investigate.classify import classify_case
from investigate.correlate import CaseDraft, correlate_alerts
from investigate.evidence import build_evidence_chain
from investigate.loader import ForensicsDataset, load_dataset
from investigate.narrative import build_narrative
from investigate.scoring import score_persons_of_interest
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


def build_cases(
    data_dir: str | Path,
    alerts_path: str | Path,
    out_path: str | Path | None = None,
) -> List[Dict[str, Any]]:
    """Run correlation, timeline, scoring, and evidence chaining on ``alerts_path``."""
    dataset: ForensicsDataset = load_dataset(data_dir)
    with Path(alerts_path).open("r", encoding="utf-8") as fh:
        alerts: List[Dict[str, Any]] = json.load(fh)

    drafts = correlate_alerts(alerts)
    cases: List[Dict[str, Any]] = []

    for draft in drafts:
        timeline = build_timeline(draft, dataset)
        timeline_records = [
            dataset.events_by_id[item["event_id"]]
            for item in timeline
            if item["event_id"] in dataset.events_by_id
        ]
        case_type = classify_case(draft, dataset, timeline_records)
        pois = score_persons_of_interest(draft, dataset, case_type=case_type)
        evidence = build_evidence_chain(draft, dataset)
        chapter_title, narrative = build_narrative(
            draft, case_type, dataset, pois, evidence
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
                "timeline": timeline,
                "evidence": evidence,
            }
        )

    if out_path is not None:
        out = Path(out_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("w", encoding="utf-8") as fh:
            json.dump(cases, fh, indent=2)

    return cases


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build correlated forensic cases from raw CSVs and alerts.json."
    )
    parser.add_argument("--data", required=True, help="Directory with raw CSV files")
    parser.add_argument("--alerts", required=True, help="Path to alerts.json")
    parser.add_argument("--out", required=True, help="Output path for cases.json")
    args = parser.parse_args(argv)

    cases = build_cases(args.data, args.alerts, args.out)
    print(f"Built {len(cases)} case(s) -> {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
