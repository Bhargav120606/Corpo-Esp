"""Playable Mystery Spy mode: randomly assigns an undercover Office spy without touching ground_truth."""

from __future__ import annotations

import hashlib
import json
import random
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from agents.character_agent import DEFAULT_MOOD_BY_STANCE
from agents.logs import MAX_SUMMARY_LINES, EmployeeEvent
from agents.world import AgentWorld, _load_public_directory, get_world, reset_world

MYSTERY_CASE_ID = "CASE-MYSTERY"

_SPY_MOTIVES: Dict[str, str] = {
    "E002": "wanted leverage to prove Scranton security was sloppy until PaperPlex paid for sample sheets",
    "E003": "got reckless during a prank bet and accidentally forwarded internal bid numbers to an outside contact",
    "E004": "needed extra commission cash after losing two regional accounts to PaperPlex",
    "E005": "quietly brokered the price table so he could fund an early Florida retirement",
    "E006": "tried to impress a rival executive recruiter after a rough quarterly sales review",
    "E007": "wanted fast startup cash and planned to blame an outdated intern login",
    "E008": "kept old Stamford contacts warm and shared pricing sheets behind Michael's back",
    "E009": "wanted PaperPlex's CFO role and leaked margin figures as proof of inside access",
    "E010": "cut a side consulting deal over invoice spreadsheets while judging everyone else",
    "E011": "sold Dunder Mifflin client numbers out of pure Creed opportunism and forgot half of it",
    "E012": "thought he was exporting a fantasy cookie vendor list and sent the real pricing workbook instead",
    "E016": "accepted a secret freelance offer to test remote file transfers from the IT desk",
    "E017": "traded client pricing details for VIP vendor perks and backstage fashion invites",
    "E021": "quietly passed HR and sales spreadsheets to a rival while updating compliance binders",
    "E025": "felt overlooked in Operations and traded warehouse route and price sheets",
}

_METHODS: Sequence[Dict[str, str]] = (
    {
        "file_path": "/sales/bids/scranton_pricing_matrix_v2.xlsx",
        "usb_serial": "USB-MYST-409",
        "ext_domain": "relay.paperplex.example",
        "ext_email": "bids-desk@paperplex.example",
        "download_time": "01:42:18",
        "usb_time": "01:55:04",
        "net_time": "02:08:41",
        "date": "2026-12-12",
    },
    {
        "file_path": "/finance/margins/dunder_q4_rebate_tier.csv",
        "usb_serial": "USB-LEX-882",
        "ext_domain": "drop.paperplex.example",
        "ext_email": "procurement@paperplex.example",
        "download_time": "23:18:11",
        "usb_time": "23:29:45",
        "net_time": "23:41:09",
        "date": "2026-12-11",
    },
    {
        "file_path": "/sales/clients/lackawanna_renewal_rates.xlsx",
        "usb_serial": "USB-SANDISK-731",
        "ext_domain": "vault.paperplex.example",
        "ext_email": "partner-intake@paperplex.example",
        "download_time": "03:11:22",
        "usb_time": "03:24:10",
        "net_time": "03:33:52",
        "date": "2026-12-13",
    },
)


def _canonical_json(row: Dict[str, Any]) -> str:
    return json.dumps(row, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _sha256_link(prev_hash: str, row: Dict[str, Any]) -> str:
    payload = (prev_hash + _canonical_json(row)).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


@dataclass
class MysterySession:
    """Server-side Mystery Spy state (keeps culprit private from public case JSON)."""

    seed: int
    culprit_id: str
    case: Dict[str, Any]
    evidence_rows: List[Dict[str, Any]] = field(default_factory=list)
    key_evidence_ids: List[str] = field(default_factory=list)
    events_by_emp: Dict[str, List[EmployeeEvent]] = field(default_factory=dict)
    secret_text: str = ""
    stance: str = "guilty_evasive"


_MYSTERY_STORE: Dict[str, MysterySession] = {}


def _build_session(data_dir: Path, seed: int) -> MysterySession:
    rng = random.Random(seed)
    directory = [
        row
        for row in _load_public_directory(data_dir)
        if row.get("employee_id") and row["employee_id"] != "E001"
    ]
    if len(directory) < 2:
        raise ValueError("Not enough employees in employees.csv to create Mystery Spy case")

    # Prefer recognizable Office cast while keeping any non-E001 employee eligible across reshuffles.
    culprit_row = rng.choice(directory)
    culprit_id = culprit_row["employee_id"]
    culprit_name = culprit_row["name"] or culprit_id
    culprit_dept = culprit_row["department"] or "Sales"

    others = [r for r in directory if r["employee_id"] != culprit_id]
    decoys = rng.sample(others, k=min(3, len(others)))
    cast_rows = [culprit_row] + decoys
    method = _METHODS[seed % len(_METHODS)]

    date = method["date"]
    dl_ts = f"{date}T{method['download_time']}+05:30"
    usb_ts = f"{date}T{method['usb_time']}+05:30"
    net_ts = f"{date}T{method['net_time']}+05:30"

    d1, d2, d3 = (decoys[0], decoys[1], decoys[2]) if len(decoys) >= 3 else (culprit_row, culprit_row, culprit_row)
    decoy_ts1 = f"{date}T17:48:12+05:30"
    decoy_ts2 = f"{date}T18:15:30+05:30"
    decoy_ts3 = f"{date}T19:02:05+05:30"

    raw_records: List[Dict[str, Any]] = [
        {
            "event_id": "m-90001",
            "timestamp": decoy_ts1,
            "source": "print",
            "employee_id": d1["employee_id"],
            "employee_name": d1["name"],
            "key": False,
            "summary": f"Printed 14 pages of quarterly inventory notes before leaving",
            "description": f"Printed 14 pages of quarterly inventory notes (internal) from {d1['name']}'s desk",
            "payload": {
                "event_id": "m-90001",
                "timestamp": decoy_ts1,
                "employee_id": d1["employee_id"],
                "document_name": "branch_supply_check.pdf",
                "pages": "14",
                "sensitivity": "internal",
            },
        },
        {
            "event_id": "m-90002",
            "timestamp": decoy_ts2,
            "source": "email",
            "employee_id": d2["employee_id"],
            "employee_name": d2["name"],
            "key": False,
            "summary": "Outbound email to staples-vendor@staplerco.example with delivery schedule",
            "description": "Outbound email to staples-vendor@staplerco.example with attachment route_eta.pdf",
            "payload": {
                "event_id": "m-90002",
                "timestamp": decoy_ts2,
                "employee_id": d2["employee_id"],
                "direction": "outbound",
                "to_address": "staples-vendor@staplerco.example",
                "subject": "Re: Pallet delivery window",
            },
        },
        {
            "event_id": "m-90003",
            "timestamp": decoy_ts3,
            "source": "file_access",
            "employee_id": d3["employee_id"],
            "employee_name": d3["name"],
            "key": False,
            "summary": "Opened /operations/shift_roster.xlsx after hours for overtime signoff",
            "description": "Opened /operations/shift_roster.xlsx (internal, 140 KB)",
            "payload": {
                "event_id": "m-90003",
                "timestamp": decoy_ts3,
                "employee_id": d3["employee_id"],
                "file_path": "/operations/shift_roster.xlsx",
                "sensitivity": "internal",
                "action": "open",
            },
        },
        {
            "event_id": "m-90004",
            "timestamp": dl_ts,
            "source": "file_access",
            "employee_id": culprit_id,
            "employee_name": culprit_name,
            "key": True,
            "summary": f"Downloaded confidential file {method['file_path']} at {method['download_time'][:5]}",
            "description": f"Downloaded {method['file_path']} (confidential, 1980 KB)",
            "payload": {
                "event_id": "m-90004",
                "timestamp": dl_ts,
                "employee_id": culprit_id,
                "file_path": method["file_path"],
                "sensitivity": "confidential",
                "action": "download",
            },
        },
        {
            "event_id": "m-90005",
            "timestamp": usb_ts,
            "source": "usb",
            "employee_id": culprit_id,
            "employee_name": culprit_name,
            "key": True,
            "summary": f"Copied confidential pricing bundle to unregistered USB {method['usb_serial']}",
            "description": f"USB copy on unregistered device {method['usb_serial']} (3 files, 4.2 MB)",
            "payload": {
                "event_id": "m-90005",
                "timestamp": usb_ts,
                "employee_id": culprit_id,
                "usb_serial": method["usb_serial"],
                "action": "copy",
                "registered": "false",
            },
        },
        {
            "event_id": "m-90006",
            "timestamp": net_ts,
            "source": "network",
            "employee_id": culprit_id,
            "employee_name": culprit_name,
            "key": True,
            "summary": f"Outbound transfer of 1.9 MB to {method['ext_domain']}",
            "description": f"Outbound HTTPS upload to {method['ext_domain']} (1940 KB) after {method['usb_serial']} mount",
            "payload": {
                "event_id": "m-90006",
                "timestamp": net_ts,
                "employee_id": culprit_id,
                "dst_domain": method["ext_domain"],
                "bytes_out": "1986560",
            },
        },
    ]
    raw_records.sort(key=lambda r: r["timestamp"])

    timeline: List[Dict[str, Any]] = []
    evidence: List[Dict[str, Any]] = []
    evidence_rows: List[Dict[str, Any]] = []
    key_evidence_ids: List[str] = []
    events_by_emp: Dict[str, List[EmployeeEvent]] = {}

    prev_hash = "0" * 64
    for idx, rec in enumerate(raw_records, start=1):
        ev_id = f"EV-M{idx:02d}"
        cur_hash = _sha256_link(prev_hash, rec["payload"])
        timeline.append(
            {
                "timestamp": rec["timestamp"],
                "source": rec["source"],
                "event_id": rec["event_id"],
                "employee_id": rec["employee_id"],
                "description": rec["description"],
            }
        )
        evidence.append(
            {
                "evidence_id": ev_id,
                "event_id": rec["event_id"],
                "source": rec["source"],
                "sha256": cur_hash,
                "prev_hash": prev_hash,
                "summary": rec["summary"],
                "key": bool(rec["key"]),
            }
        )
        evidence_rows.append(
            {
                "evidence_id": ev_id,
                "sha256": cur_hash,
                "prev_hash": prev_hash,
                "payload": rec["payload"],
            }
        )
        if rec["key"]:
            key_evidence_ids.append(ev_id)
        prev_hash = cur_hash

        stamp_date, _, rest = rec["timestamp"].partition("T")
        stamp_time = rest[:5]
        desc_tokens = re.findall(r"[a-z0-9_.:/@-]{4,}", rec["description"].lower())
        kw_tokens = tuple(
            dict.fromkeys(
                tok.lower()
                for tok in (
                    rec["source"],
                    stamp_time,
                    rec["payload"].get("usb_serial", ""),
                    rec["payload"].get("dst_domain", ""),
                    rec["payload"].get("file_path", ""),
                    *desc_tokens,
                    "confidential",
                    "paperplex",
                )
                if tok
            )
        )
        events_by_emp.setdefault(rec["employee_id"], []).append(
            EmployeeEvent(
                priority=1 if rec["key"] else 4,
                date=stamp_date,
                time=stamp_time,
                source=rec["source"],
                description=rec["description"],
                keywords=kw_tokens,
            )
        )

    # Keep suspect scores intentionally close so questioning at the Door reveals who is lying.
    top_decoys = [
        (d1, 0.76, [f"Logged overtime print job on {date}", "Frequent branch file edits during evening handoff"]),
        (d2, 0.69, ["Sent external vendor email after business hours", "Same floor wing during evening alerts"]),
        (d3, 0.58, ["Opened operations roster past 19:00", "Unusual badge pattern on same week"]),
    ]
    pois: List[Dict[str, Any]] = [
        {
            "employee_id": culprit_id,
            "name": culprit_name,
            "confidence": 0.79,
            "reasons": [
                f"Downloaded {method['file_path']} at {method['download_time'][:5]}",
                f"Mounted unregistered USB {method['usb_serial']}",
                f"Uploaded pricing bundle to {method['ext_domain']}",
            ],
            "note": "Lead for human review, not a verdict.",
        }
    ]
    for decoy_row, conf, reasons in top_decoys:
        if decoy_row["employee_id"] != culprit_id:
            pois.append(
                {
                    "employee_id": decoy_row["employee_id"],
                    "name": decoy_row["name"],
                    "confidence": conf,
                    "reasons": reasons,
                    "note": "Lead for human review, not a verdict.",
                }
            )
    # Shuffle POIs deterministically by seed so position doesn't give away the spy!
    rng.shuffle(pois)

    motive = _SPY_MOTIVES.get(
        culprit_id,
        f"wanted leverage outside {culprit_dept} and passed confidential pricing to PaperPlex",
    )
    secret_text = (
        f"On {date} at {method['download_time'][:5]} I downloaded {method['file_path']}, "
        f"copied it onto unregistered USB {method['usb_serial']} at {method['usb_time'][:5]}, "
        f"and uploaded it to {method['ext_domain']}. Reason: {motive}."
    )
    stance = "guilty_evasive" if seed % 2 == 0 else "guilty_excuse"

    case_dict: Dict[str, Any] = {
        "case_id": MYSTERY_CASE_ID,
        "title": "Mystery Spy: Undercover pricing leak inside Scranton",
        "chapter_title": "Mystery Spy: Catch the Undercover Mole",
        "case_type": "insider_exfiltration",
        "narrative": (
            f"An encrypted pricing alert fired inside Scranton just after midnight on {date}. "
            f"Four employees were active around the floor: {', '.join(r['name'] for r in cast_rows)}. "
            "One of them copied a confidential sheet onto an unregistered drive and pushed it toward PaperPlex. "
            "Question everyone at the Door, cross-check the timeline, and expose the real mole."
        ),
        "severity": "critical",
        "status": "open",
        "summary": (
            f"Random-assignment forensic simulation tracking off-hours access to {method['file_path']}, "
            f"USB {method['usb_serial']}, and outbound traffic to {method['ext_domain']}."
        ),
        "first_seen": timeline[0]["timestamp"],
        "last_seen": timeline[-1]["timestamp"],
        "persons_of_interest": pois,
        "alert_ids": ["A-MYST-01", "A-MYST-02"],
        "campaign_ids": [],
        "timeline": timeline,
        "evidence": evidence,
        "is_mystery": True,
        "mystery_seed": seed,
    }

    return MysterySession(
        seed=seed,
        culprit_id=culprit_id,
        case=case_dict,
        evidence_rows=evidence_rows,
        key_evidence_ids=key_evidence_ids,
        events_by_emp=events_by_emp,
        secret_text=secret_text,
        stance=stance,
    )


def _sync_mystery_world(session: MysterySession, data_dir: Path) -> AgentWorld:
    """Reset and populate the CASE-MYSTERY AgentWorld with the active spy and decoy logs."""
    reset_world(data_dir=data_dir, session_id=MYSTERY_CASE_ID)
    world = get_world(data_dir=data_dir, session_id=MYSTERY_CASE_ID)
    world._mystery_culprit_id = session.culprit_id

    for poi in session.case["persons_of_interest"]:
        emp_id = poi["employee_id"]
        agent = world.get_agent(emp_id)
        injected = session.events_by_emp.get(emp_id, [])
        if emp_id == session.culprit_id:
            agent.stance = session.stance
            agent.secret = session.secret_text
            agent.mood = DEFAULT_MOOD_BY_STANCE.get(session.stance, "nervous")
            agent.events = (injected + agent.events)[:MAX_SUMMARY_LINES]
        else:
            agent.stance = "innocent_defensive" if poi["confidence"] >= 0.68 else "innocent_cooperative"
            agent.secret = ""
            agent.mood = DEFAULT_MOOD_BY_STANCE.get(agent.stance, "calm")
            agent.events = (injected + agent.events)[:MAX_SUMMARY_LINES]

    world.run_agent_chatter(use_llm=False)
    return world


def get_mystery_case(
    data_dir: str | Path = "data/generated",
    seed: Optional[int] = None,
) -> Dict[str, Any]:
    """Return the active CASE-MYSTERY dict, creating it on first access."""
    base = Path(data_dir)
    key = str(base.resolve())
    if key not in _MYSTERY_STORE:
        init_seed = int(seed if seed is not None else 4242)
        session = _build_session(base, init_seed)
        _MYSTERY_STORE[key] = session
        _sync_mystery_world(session, base)
    return _MYSTERY_STORE[key].case


def reshuffle_mystery_case(
    data_dir: str | Path = "data/generated",
    seed: Optional[int] = None,
) -> Dict[str, Any]:
    """Generate a fresh random spy assignment for CASE-MYSTERY and reset its agent world."""
    base = Path(data_dir)
    key = str(base.resolve())
    prev = _MYSTERY_STORE.get(key)
    if seed is not None:
        next_seed = int(seed)
    else:
        rng = random.SystemRandom()
        next_seed = rng.randint(1000, 999999)
        if prev is not None and next_seed == prev.seed:
            next_seed += 1
    session = _build_session(base, next_seed)
    # If random draw hits same culprit on reshuffle without explicit seed, advance once so player feels variety.
    if seed is None and prev is not None and session.culprit_id == prev.culprit_id:
        session = _build_session(base, next_seed + 17)
    _MYSTERY_STORE[key] = session
    _sync_mystery_world(session, base)
    return session.case


def verify_mystery_chain(data_dir: str | Path = "data/generated") -> Dict[str, Any]:
    """Recompute the SHA-256 hash chain for CASE-MYSTERY without reading ground_truth.json."""
    base = Path(data_dir)
    get_mystery_case(base)
    session = _MYSTERY_STORE[str(base.resolve())]
    prev = "0" * 64
    valid = True
    for row in session.evidence_rows:
        expected = _sha256_link(prev, row["payload"])
        if row["prev_hash"] != prev or row["sha256"] != expected:
            valid = False
            break
        prev = expected
    return {
        "case_id": MYSTERY_CASE_ID,
        "chain_valid": valid,
        "checked": len(session.evidence_rows),
    }


def evaluate_mystery_accusation(
    employee_id: str,
    verdict: str,
    evidence_ids: Sequence[str],
    verified_chain: bool,
    interviewed: bool,
    data_dir: str | Path = "data/generated",
) -> Dict[str, Any]:
    """Score the player's accusation on CASE-MYSTERY."""
    base = Path(data_dir)
    get_mystery_case(base)
    session = _MYSTERY_STORE[str(base.resolve())]

    clean_verdict = (verdict or "").strip().lower()
    right_person = (employee_id or "").strip() == session.culprit_id
    verdict_pts = 40 if (clean_verdict == "accuse" and right_person) else 0

    key_set = set(session.key_evidence_ids)
    picked_set = {eid for eid in evidence_ids if eid in key_set}
    ev_pts = round(25 * len(picked_set) / max(1, len(key_set))) if picked_set else 0

    chain_pts = 15 if verified_chain else 0
    interview_pts = 20 if interviewed else 0
    total = min(100, verdict_pts + ev_pts + chain_pts + interview_pts)

    if clean_verdict == "accuse" and right_person:
        outcome = "case_solved" if total >= 70 else "partly_solved"
    elif clean_verdict == "need_more" or (evidence_ids and not right_person):
        outcome = "partly_solved" if total >= 40 else "wrong_call"
    else:
        outcome = "wrong_call"

    culprit_name = next(
        (p["name"] for p in session.case["persons_of_interest"] if p["employee_id"] == session.culprit_id),
        session.culprit_id,
    )
    feedback: List[str] = []
    if clean_verdict == "accuse" and right_person:
        feedback.append(f"Correct call: {culprit_name} ({session.culprit_id}) was the undercover spy.")
    else:
        feedback.append(
            f"Incorrect culprit call: the undercover spy for seed {session.seed} was {culprit_name} ({session.culprit_id})."
        )
    if len(picked_set) == len(key_set):
        feedback.append("All 3 key forensic items (download, USB copy, outbound upload) were cited.")
    else:
        feedback.append(f"Cited {len(picked_set)} of {len(key_set)} key forensic evidence items.")
    if not verified_chain:
        feedback.append("Tip: run Verify Chain on the computer to earn chain-of-custody points.")
    if not interviewed:
        feedback.append("Tip: confront suspects at the Door twice with log details to force a confession.")

    return {
        "score": total,
        "outcome": outcome,
        "correct_verdict": "accuse",
        "contained": False,
        "breakdown": {
            "verdict": verdict_pts,
            "evidence": ev_pts,
            "verified_chain": chain_pts,
            "interviewed": interview_pts,
            "contained": 0,
        },
        "feedback": feedback,
        "mystery_culprit": {"employee_id": session.culprit_id, "name": culprit_name},
    }
