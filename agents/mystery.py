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
from agents.fastreply import spy_motive
from agents.logs import MAX_SUMMARY_LINES, EmployeeEvent
from agents.mystery_mail import MailBundle, build_mails, bundle_from_rows, pool_version, score_with_shield
from agents.persona_kb import SPY_ELIGIBLE, get_persona
from agents.store import get_store
from agents.world import AgentWorld, _load_public_directory, get_world, reset_world

MYSTERY_CASE_ID = "CASE-MYSTERY"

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
    decoy_stances: Dict[str, str] = field(default_factory=dict)
    method: Dict[str, str] = field(default_factory=dict)
    mails: MailBundle = field(default_factory=MailBundle)
    mail_scores: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    directory: List[Dict[str, str]] = field(default_factory=list)
    culprit_arg: Optional[str] = None
    decoy_args: Optional[List[str]] = None
    difficulty: Optional[float] = None
    pk: int = 0


_MYSTERY_STORE: Dict[str, MysterySession] = {}


_DIR_CACHE: Dict[str, List[Dict[str, str]]] = {}


def _cached_directory(data_dir: Path) -> List[Dict[str, str]]:
    key = str(data_dir.resolve())
    if key not in _DIR_CACHE:
        _DIR_CACHE[key] = [r for r in _load_public_directory(data_dir) if r.get("employee_id")]
    return _DIR_CACHE[key]


_PERSONAL_CACHE: Dict[str, Dict[str, str]] = {}


def _personal_map(data_dir: Path) -> Dict[str, str]:
    """employee_id -> personal address from employees.csv (a public directory column)."""
    key = str(data_dir.resolve())
    if key not in _PERSONAL_CACHE:
        mapping: Dict[str, str] = {}
        try:
            import pandas as pd

            df = pd.read_csv(data_dir / "employees.csv", dtype=str).fillna("")
            if "personal_email" in df.columns:
                mapping = {str(r["employee_id"]).strip(): str(r["personal_email"]).strip() for _, r in df.iterrows()}
        except (OSError, ValueError):
            mapping = {}
        _PERSONAL_CACHE[key] = mapping
    return _PERSONAL_CACHE[key]


def eligible_spies(data_dir: str | Path = "data/generated") -> List[str]:
    """Employee ids that may be the spy: every employee except Michael Scott (E001)."""
    rows = _cached_directory(Path(data_dir))
    ids = [r["employee_id"] for r in rows if r["employee_id"] != "E001"]
    assert "E001" not in ids
    return ids


_GENERIC_REASONS = (
    "Active on the floor during the alert window",
    "Badge swipe near the file room that evening",
    "Opened several shared spreadsheets this week",
    "Recent change in login times",
    "Mentioned PaperPlex in a recent email thread",
    "Seen near the printer after hours",
    "Brief remote session outside normal hours",
    "Pricing sheet appears in their recent file history",
)
_CONFIDENCES = (0.79, 0.76, 0.69, 0.58)
_CONCEAL_SENTINEL = "innocent_concealing"


def _build_session(
    data_dir: Path,
    seed: int,
    culprit_id: Optional[str] = None,
    decoy_ids: Optional[Sequence[str]] = None,
) -> MysterySession:
    rng = random.Random(seed)
    culprit_arg, decoy_args = culprit_id, list(decoy_ids) if decoy_ids else None
    directory = [row for row in _cached_directory(data_dir) if row["employee_id"] != "E001"]
    if len(directory) < 2:
        raise ValueError("Not enough employees in employees.csv to create Mystery Spy case")
    by_id = {r["employee_id"]: r for r in directory}

    # Uniform over every employee except Michael (E001), who is running the investigation.
    if culprit_id == "E001":
        raise ValueError("Michael Scott (E001) can never be the spy")
    if culprit_id and culprit_id not in by_id:
        raise ValueError(f"Unknown employee {culprit_id!r}")
    culprit_row = by_id[culprit_id] if culprit_id else rng.choice(directory)
    culprit_id = culprit_row["employee_id"]
    culprit_name = culprit_row["name"] or culprit_id
    culprit_dept = culprit_row["department"] or "Sales"

    others = [r for r in directory if r["employee_id"] != culprit_id]
    if decoy_ids:
        decoys = [by_id[d] for d in decoy_ids if d in by_id and d != culprit_id]
    else:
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
            "source": "file_access",
            "employee_id": d2["employee_id"],
            "employee_name": d2["name"],
            "key": False,
            "summary": "Opened /operations/pallet_delivery_schedule.xlsx for the evening dock handover",
            "description": "Opened /operations/pallet_delivery_schedule.xlsx (internal, 96 KB)",
            "payload": {
                "event_id": "m-90002",
                "timestamp": decoy_ts2,
                "employee_id": d2["employee_id"],
                "file_path": "/operations/pallet_delivery_schedule.xlsx",
                "sensitivity": "internal",
                "action": "open",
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
    if len(decoys) >= 3:
        extra = (
            (d1, "m-90007", "usb", f"{date}T18:31:44+05:30",
             "Copied branch_supply_check.pdf to registered USB USB-OFFICE-114 (1 file, 0.6 MB)",
             "Copied branch_supply_check.pdf to registered USB (1 file)",
             {"usb_serial": "USB-OFFICE-114", "action": "copy", "registered": "true"}),
            (d2, "m-90008", "network", f"{date}T18:52:09+05:30",
             "Outbound HTTPS upload to vendor-portal.staplerco.example (212 KB)",
             "Outbound transfer of 0.2 MB to vendor-portal.staplerco.example",
             {"dst_domain": "vendor-portal.staplerco.example", "bytes_out": "217088"}),
            (d3, "m-90009", "file_access", f"{date}T19:24:50+05:30",
             "Downloaded /finance/expense_reports_q4.xlsx (internal, 320 KB)",
             "Downloaded internal file /finance/expense_reports_q4.xlsx at 19:24",
             {"file_path": "/finance/expense_reports_q4.xlsx", "sensitivity": "internal", "action": "download"}),
        )
        extra2 = (
            (d1, "m-90010", "file_access", f"{date}T20:11:03+05:30",
             "Opened /sales/clients/lackawanna_renewal_summary.xlsx (internal, 88 KB)",
             "Opened internal client summary /sales/clients/lackawanna_renewal_summary.xlsx at 20:11",
             {"file_path": "/sales/clients/lackawanna_renewal_summary.xlsx", "sensitivity": "internal", "action": "open"}),
            (d2, "m-90011", "file_access", f"{date}T20:40:27+05:30",
             "Downloaded /sales/bids/scranton_pricing_draft_old.xlsx (confidential, 540 KB)",
             "Downloaded older confidential draft /sales/bids/scranton_pricing_draft_old.xlsx at 20:40",
             {"file_path": "/sales/bids/scranton_pricing_draft_old.xlsx", "sensitivity": "confidential", "action": "download"}),
            (d3, "m-90012", "usb", f"{date}T21:03:19+05:30",
             "USB copy on registered device USB-OFFICE-207 (2 files, 1.1 MB)",
             "Copied 2 files to registered USB USB-OFFICE-207",
             {"usb_serial": "USB-OFFICE-207", "action": "copy", "registered": "true"}),
        )
        extra = extra + tuple(e for e in extra2 if rng.random() < 0.6)
        for who, eid, src, ts, desc, summ, extra_payload in extra:
            raw_records.append({
                "event_id": eid, "timestamp": ts, "source": src,
                "employee_id": who["employee_id"], "employee_name": who["name"],
                "key": False, "summary": summ, "description": desc,
                "payload": {"event_id": eid, "timestamp": ts, "employee_id": who["employee_id"], **extra_payload},
            })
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
        specific = [
            tok.lower()
            for tok in (
                stamp_time,
                rec["payload"].get("usb_serial", ""),
                rec["payload"].get("dst_domain", ""),
                rec["payload"].get("file_path", ""),
                rec["payload"].get("file_path", "").rsplit("/", 1)[-1],
                *desc_tokens,
            )
            if tok and (any(c.isdigit() for c in tok) or any(c in tok for c in "._/@-"))
        ]
        # Only specific log details (times, paths, serials, domains) count as a real confrontation;
        # generic words like "paperplex" or "confidential" must not.
        kw_tokens = tuple(dict.fromkeys(specific))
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

    # Confidence and reasons are drawn independently of guilt, so metadata never points at the spy.
    confs = list(_CONFIDENCES)
    rng.shuffle(confs)
    pois: List[Dict[str, Any]] = []
    for row, conf in zip(cast_rows, confs):
        pois.append(
            {
                "employee_id": row["employee_id"],
                "name": row["name"],
                "confidence": conf,
                "reasons": rng.sample(_GENERIC_REASONS, k=2),
                "note": "Lead for human review, not a verdict.",
            }
        )
    rng.shuffle(pois)

    # 1-2 innocent decoys hide an unrelated secret (red herrings that also act suspicious).
    decoy_ids_final = [r["employee_id"] for r in decoys]
    n_conceal = min(len(decoy_ids_final), 1 + (seed % 2))
    concealers = set(rng.sample(decoy_ids_final, k=n_conceal)) if decoy_ids_final else set()
    decoy_stances: Dict[str, str] = {}
    for did in decoy_ids_final:
        if did in concealers:
            decoy_stances[did] = _CONCEAL_SENTINEL
        else:
            decoy_stances[did] = rng.choice(["innocent_defensive", "innocent_cooperative"])

    motive = spy_motive(
        culprit_id,
        f"wanted leverage outside {culprit_dept} and passed confidential pricing to PaperPlex",
    )
    pmap = _personal_map(data_dir)
    mails = build_mails(seed, culprit_row, decoys, decoy_stances, method, directory, pmap, conceal_sentinel=_CONCEAL_SENTINEL)
    for emp, mevents in mails.events_by_emp.items():
        events_by_emp.setdefault(emp, []).extend(mevents)
    tie = next((r for r in mails.records if mails.roles[r["event_id"]] == "spy" and r["employee_id"] == culprit_id), None)
    mail_ref = (
        f' I also mailed {tie["to_address"]} from my personal address at {tie["timestamp"][11:16]}.' if tie else ""
    )
    secret_text = (
        f"On {date} at {method['download_time'][:5]} I downloaded {method['file_path']}, "
        f"copied it onto unregistered USB {method['usb_serial']} at {method['usb_time'][:5]}, "
        f"and uploaded it to {method['ext_domain']}. Reason: {motive}.{mail_ref}"
    )
    persona = get_persona(culprit_id)
    cover = persona.cover if persona else ("bluster" if seed % 2 == 0 else "over_helpful")
    stance = "guilty_evasive" if cover in {"bluster", "wounded_pride", "ramble"} else "guilty_excuse"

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
        decoy_stances=decoy_stances,
        method={**method, "_pool": pool_version()},
        mails=mails,
        directory=[dict(r) for r in directory],
        culprit_arg=culprit_arg,
        decoy_args=decoy_args,
    )


def _sync_mystery_world(session: MysterySession, data_dir: Path) -> AgentWorld:
    """Reset and populate the CASE-MYSTERY AgentWorld with the active spy and decoy logs."""
    reset_world(data_dir=data_dir, session_id=MYSTERY_CASE_ID)
    world = get_world(data_dir=data_dir, session_id=MYSTERY_CASE_ID)
    world._mystery_culprit_id = session.culprit_id

    for poi in session.case["persons_of_interest"]:
        emp_id = poi["employee_id"]
        agent = world.get_agent(emp_id)
        agent.mystery_mode = True
        injected = session.events_by_emp.get(emp_id, [])
        if emp_id == session.culprit_id:
            agent.stance = session.stance
            agent.secret = session.secret_text
            agent.mood = DEFAULT_MOOD_BY_STANCE.get(session.stance, "nervous")
            agent.events = (injected + agent.events)[:MAX_SUMMARY_LINES]
        else:
            agent.stance = session.decoy_stances.get(emp_id, "innocent_cooperative")
            decoy_persona = get_persona(emp_id)
            agent.secret = (
                decoy_persona.secret_line
                if agent.stance == _CONCEAL_SENTINEL and decoy_persona
                else ""
            )
            agent.mood = DEFAULT_MOOD_BY_STANCE.get(agent.stance, "calm")
            agent.events = (injected + agent.events)[:MAX_SUMMARY_LINES]

    world.run_agent_chatter(use_llm=False)
    return world


def _persist(session: MysterySession, base: Path) -> None:
    """Write the session and its mails to SQLite (never on the simulation path)."""
    st = get_store()
    if not st.enabled:
        return
    session.pk = st.save_session(
        case_id=MYSTERY_CASE_ID, data_key=str(base.resolve()), seed=session.seed, culprit_arg=session.culprit_arg,
        decoy_args=session.decoy_args, culprit_id=session.culprit_id,
        decoy_ids=[p["employee_id"] for p in session.case["persons_of_interest"] if p["employee_id"] != session.culprit_id],
        stances=session.decoy_stances, method=session.method, difficulty=session.difficulty,
    )
    st.save_mails(session.pk, session.mails.records, session.mails.roles)


def _restore(base: Path) -> Optional[MysterySession]:
    """Rebuild the last stored session after a restart (the builder is deterministic given its stored arguments)."""
    rec = get_store().latest_session(str(base.resolve()))
    if rec is None:
        return None
    try:
        session = _build_session(base, rec["seed"], culprit_id=rec["culprit_arg"], decoy_ids=rec["decoy_args"])
    except ValueError:
        return None
    if session.culprit_id != rec["culprit_id"]:
        return None
    session.pk, session.difficulty = rec["id"], rec["difficulty"]
    if rec["method"].get("_pool") != pool_version():
        # The phrase pool was retrained since this session was saved: show the mails exactly as stored.
        rows = get_store().mails(rec["id"])
        if rows:
            session.mails = bundle_from_rows(rows)
            for emp in list(session.events_by_emp):
                session.events_by_emp[emp] = [e for e in session.events_by_emp[emp] if e.source != "email"]
            for emp, evs in session.mails.events_by_emp.items():
                session.events_by_emp.setdefault(emp, []).extend(evs)
    return session


def get_mystery_case(
    data_dir: str | Path = "data/generated",
    seed: Optional[int] = None,
) -> Dict[str, Any]:
    """Return the active CASE-MYSTERY dict, restoring it from SQLite or creating it on first access."""
    base = Path(data_dir)
    key = str(base.resolve())
    if key not in _MYSTERY_STORE:
        session = _restore(base) if seed is None else None
        if session is None:
            # No saved case: draw a random seed, so the first spy is not the same person every time.
            init_seed = int(seed) if seed is not None else random.SystemRandom().randint(1000, 999999)
            session = _build_session(base, init_seed)
            _persist(session, base)
        _MYSTERY_STORE[key] = session
        _sync_mystery_world(session, base)
    return _MYSTERY_STORE[key].case


def reshuffle_mystery_case(
    data_dir: str | Path = "data/generated",
    seed: Optional[int] = None,
    culprit_id: Optional[str] = None,
    decoy_ids: Optional[Sequence[str]] = None,
    difficulty: Optional[Any] = None,
) -> Dict[str, Any]:
    """Generate a fresh random spy assignment for CASE-MYSTERY and reset its agent world.

    ``difficulty`` ("easy" | "normal" | "hard" | "auto" | a float in [0, 1]) steers the case with the learned difficulty
    model. The spy is still drawn uniformly; difficulty only chooses among that spy's candidate decoys, seeds and methods.
    """
    base = Path(data_dir)
    key = str(base.resolve())
    prev = _MYSTERY_STORE.get(key)
    if difficulty is not None and seed is None and culprit_id is None and not decoy_ids:
        from agents.dl.difficulty import auto_target, pick_case
        target = auto_target(get_store().recent_win_rate()) if difficulty == "auto" else difficulty
        d_seed, d_culprit, d_decoys, predicted = pick_case(base, target)
        session = _build_session(base, d_seed, culprit_id=d_culprit, decoy_ids=d_decoys)
        session.difficulty = round(predicted, 3)
        _persist(session, base)
        _MYSTERY_STORE[key] = session
        _sync_mystery_world(session, base)
        return session.case
    if seed is not None:
        next_seed = int(seed)
    else:
        rng = random.SystemRandom()
        next_seed = rng.randint(1000, 999999)
        if prev is not None and next_seed == prev.seed:
            next_seed += 1
    session = _build_session(base, next_seed, culprit_id=culprit_id, decoy_ids=decoy_ids)
    # If random draw hits same culprit on reshuffle without explicit seed, advance once so player feels variety.
    if seed is None and culprit_id is None and prev is not None and session.culprit_id == prev.culprit_id:
        session = _build_session(base, next_seed + 17)
    _persist(session, base)
    _MYSTERY_STORE[key] = session
    _sync_mystery_world(session, base)
    return session.case


def get_mystery_mail(data_dir: str | Path = "data/generated") -> List[Dict[str, Any]]:
    """Public mail list for the active case, scored by the real Email Shield. No roles, stances or culprit flags."""
    session = get_session(data_dir)
    if not session.mail_scores:
        session.mail_scores = score_with_shield(session.mails, session.directory, _personal_map(Path(data_dir)))
        get_store().update_mail_scores(session.pk, session.mail_scores)
    out: List[Dict[str, Any]] = []
    for rec in session.mails.public():
        sc = session.mail_scores.get(rec["event_id"], {})
        out.append({
            "event_id": rec["event_id"], "employee_id": rec["employee_id"], "timestamp": rec["timestamp"],
            "from_address": rec["from_address"], "display_name": rec["display_name"], "to_address": rec["to_address"],
            "subject": rec["subject"], "body_snippet": rec["body_snippet"],
            "risk": float(sc.get("risk", 0.0)), "verdict": str(sc.get("verdict", "safe")).lower(),
        })
    return out


def inspect_mystery_mail(event_id: str, data_dir: str | Path = "data/generated") -> Optional[Dict[str, Any]]:
    """Full inspection detail for one mystery mail, shaped like ``/api/mail/{id}/inspect``."""
    session = get_session(data_dir)
    get_mystery_mail(data_dir)
    rec = next((r for r in session.mails.records if r["event_id"] == event_id), None)
    if rec is None:
        return None
    sc = session.mail_scores.get(event_id, {})
    addr = rec["from_address"]
    dom = addr.split("@", 1)[1].lower() if "@" in addr else ""
    dom_row = next((d for d in session.mails.domains if d["domain"] == dom), {})
    return {
        "event_id": event_id, "employee_id": rec["employee_id"], "timestamp": rec["timestamp"],
        "to_address": rec["to_address"], "subject": rec["subject"], "body_snippet": rec["body_snippet"],
        "attachment_name": rec["attachment_name"],
        "headers": {"from_address": addr, "display_name": rec["display_name"], "reply_to": rec["reply_to"], "spf": rec["spf"], "dkim": rec["dkim"]},
        "link": {"link_text": rec["link_text"], "link_url": rec["link_url"]},
        "clicked": False, "clicked_at": "", "reported": False,
        "risk": float(sc.get("risk", 0.0)), "verdict": str(sc.get("verdict", "safe")).lower(), "signals": sc.get("signals", []),
        "domain_info": {"domain": dom, "registered_date": dom_row.get("registered_date", ""), "registrar": dom_row.get("registrar", ""), "note_public": dom_row.get("note_public", "")},
        "linked_campaign_ids": [], "linked_case_ids": [MYSTERY_CASE_ID],
    }


def get_session(data_dir: str | Path = "data/generated") -> MysterySession:
    """Server-side access to the active session (simulation/testing only; never exposed publicly)."""
    base = Path(data_dir)
    get_mystery_case(base)
    return _MYSTERY_STORE[str(base.resolve())]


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
    get_store().save_outcome(session.pk or None, (employee_id or "").strip(), right_person and clean_verdict == "accuse", total, outcome, interviewed)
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
