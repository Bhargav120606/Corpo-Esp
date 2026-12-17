"""Tamper-evident SHA-256 evidence chain builder and verifier."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, List, Set

from investigate.correlate import SEVERITY_RANK, CaseDraft
from investigate.loader import EventRecord, ForensicsDataset, load_dataset
from investigate.timeline import describe_event

GENESIS_HASH = "0" * 64
MAX_KEY_EVIDENCE = 8


def canonical_json(raw_row: Dict[str, str]) -> str:
    """Encode a raw CSV row dict with sorted keys and no whitespace."""
    return json.dumps(raw_row, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def compute_evidence_hash(prev_hash: str, raw_row: Dict[str, str]) -> str:
    """Compute SHA-256(prev_hash + canonical_json(raw_row)) in hex."""
    payload = (prev_hash + canonical_json(raw_row)).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _select_key_event_ids(
    case: CaseDraft,
    limit: int = MAX_KEY_EVIDENCE,
    extra_key_event_ids: Set[str] | None = None,
) -> Set[str]:
    """Select up to ``limit`` event_ids, prioritizing lure and high-severity alerts."""
    key_ids: Set[str] = set()
    if extra_key_event_ids:
        for ev_id in sorted(extra_key_event_ids):
            key_ids.add(ev_id)
            if len(key_ids) >= limit:
                return key_ids

    ranked_alerts = sorted(
        case.alerts,
        key=lambda a: (
            -SEVERITY_RANK.get(str(a.get("severity", "low")).lower(), 0),
            -float(a.get("score", 0.0)),
            str(a.get("first_seen", "")),
        ),
    )
    for alert in ranked_alerts:
        for ev_id in alert.get("event_ids", []):
            key_ids.add(ev_id)
            if len(key_ids) >= limit:
                return key_ids
    return key_ids


def build_evidence_chain(
    case: CaseDraft,
    dataset: ForensicsDataset,
    extra_event_ids: Set[str] | None = None,
) -> List[Dict[str, Any]]:
    """Build an ordered SHA-256 evidence chain over alert-referenced and linked events."""
    seen: Set[str] = set()
    records: List[EventRecord] = []
    for alert in case.alerts:
        for ev_id in alert.get("event_ids", []):
            if ev_id in seen:
                continue
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None:
                seen.add(ev_id)
                records.append(rec)

    if extra_event_ids:
        for ev_id in sorted(extra_event_ids):
            if ev_id in seen:
                continue
            rec = dataset.events_by_id.get(ev_id)
            if rec is not None:
                seen.add(ev_id)
                records.append(rec)

    records.sort(key=lambda r: (r.timestamp, r.event_id))
    key_event_ids = _select_key_event_ids(case, extra_key_event_ids=extra_event_ids)

    chain: List[Dict[str, Any]] = []
    prev_hash = GENESIS_HASH
    for idx, rec in enumerate(records, start=1):
        digest = compute_evidence_hash(prev_hash, rec.raw_row)
        chain.append(
            {
                "evidence_id": f"EV-{idx:03d}",
                "event_id": rec.event_id,
                "source": rec.source,
                "sha256": digest,
                "prev_hash": prev_hash,
                "summary": describe_event(rec),
                "key": rec.event_id in key_event_ids,
            }
        )
        prev_hash = digest

    return chain


def verify_chain(case: Dict[str, Any], data_dir: str | Path) -> Dict[str, Any]:
    """Recompute the evidence hash chain from raw CSVs and report validity."""
    dataset = load_dataset(data_dir)
    evidence = case.get("evidence", [])
    case_id = str(case.get("case_id", ""))

    expected_prev = GENESIS_HASH
    valid = True

    for item in evidence:
        ev_id = str(item.get("event_id", ""))
        item_prev = str(item.get("prev_hash", ""))
        item_hash = str(item.get("sha256", ""))

        if item_prev != expected_prev:
            valid = False
            break

        rec = dataset.events_by_id.get(ev_id)
        if rec is None:
            valid = False
            break

        recomputed = compute_evidence_hash(expected_prev, rec.raw_row)
        if recomputed != item_hash:
            valid = False
            break

        expected_prev = item_hash

    return {
        "case_id": case_id,
        "chain_valid": valid,
        "checked": len(evidence),
    }
