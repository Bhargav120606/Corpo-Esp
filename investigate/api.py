"""FastAPI HTTP service for Branch Shield Forensics."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from investigate.accuse import VALID_VERDICTS, evaluate_accusation
from investigate.auth import (
    authenticate_submitter,
    issue_token,
    list_submitters,
    register_submitter,
    revoke_token,
    verify_token,
)
from investigate.comments import add_comment, delete_comment, list_comments
from investigate.evidence import verify_chain
from investigate.loader import _read_csv_rows, load_dataset
from investigate.report import render_case_report

REPO_ROOT = Path(__file__).resolve().parent.parent

app = FastAPI(title="Branch Shield Forensics API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _data_dir() -> Path:
    override = getattr(app.state, "data_dir", None) or os.environ.get("CORPO_DATA_DIR")
    return Path(override) if override else REPO_ROOT / "data" / "generated"


def _output_dir() -> Path:
    override = getattr(app.state, "output_dir", None) or os.environ.get("CORPO_OUTPUT_DIR")
    return Path(override) if override else REPO_ROOT / "output"


def _read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        if default is not None:
            return default
        raise HTTPException(status_code=404, detail=f"File not found: {path.name}")
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _find_case(case_id: str) -> Dict[str, Any]:
    cases: List[Dict[str, Any]] = _read_json(_output_dir() / "cases.json", default=[])
    for case in cases:
        if case.get("case_id") == case_id:
            return case
    if case_id == "CASE-MYSTERY":
        try:
            from agents.mystery import get_mystery_case
        except ImportError as exc:
            raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
        return get_mystery_case(_data_dir())
    raise HTTPException(status_code=404, detail=f"Case '{case_id}' not found")


class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    display_name: str = ""
    role: str = "Investigator"
    password: str


class CommentRequest(BaseModel):
    body: str


class InterrogateRequest(BaseModel):
    employee_id: str
    question: str
    history: List[Dict[str, str]] = []


class AccuseRequest(BaseModel):
    employee_id: str
    verdict: str
    evidence_ids: List[str] = []
    verified_chain: bool = False
    interviewed: bool = False


class WarnRequest(BaseModel):
    employee_ids: List[str] = []


class DataReqStep(BaseModel):
    session_id: str
    step_id: str
    choice: str


class BranchReplyRequest(BaseModel):
    code: str
    topic: str
    facts: List[str] = []


class DataReqAnswer(BaseModel):
    session_id: str
    letters: str


class ConverseRequest(BaseModel):
    case_id: str = "default"
    speaker_id: str = ""
    listener_id: str = ""
    topic: str = ""
    use_llm: bool = False


def _extract_bearer(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    return authorization.split(" ", 1)[1].strip()


def _require_user(authorization: Optional[str] = Header(default=None)) -> Dict[str, str]:
    token = _extract_bearer(authorization)
    user = verify_token(_output_dir(), token)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return user


@app.get("/api/health")
def health() -> Dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok"}


@app.get("/api/alerts")
def get_alerts() -> List[Dict[str, Any]]:
    """Return the current alerts list from output/alerts.json."""
    return _read_json(_output_dir() / "alerts.json", default=[])


@app.get("/api/cases")
def get_cases() -> List[Dict[str, Any]]:
    """Return case summaries."""
    cases: List[Dict[str, Any]] = _read_json(_output_dir() / "cases.json", default=[])
    summaries: List[Dict[str, Any]] = []
    for case in cases:
        pois = case.get("persons_of_interest", [])
        top_person = None
        if pois:
            top = pois[0]
            top_person = {
                "employee_id": top.get("employee_id"),
                "name": top.get("name"),
                "confidence": top.get("confidence"),
            }
        summaries.append(
            {
                "case_id": case.get("case_id"),
                "title": case.get("title"),
                "severity": case.get("severity"),
                "status": case.get("status", "open"),
                "top_person": top_person,
                "alert_count": len(case.get("alert_ids", [])),
                "first_seen": case.get("first_seen"),
                "last_seen": case.get("last_seen"),
            }
        )
    return summaries


@app.get("/api/cases/{case_id}")
def get_case(case_id: str) -> Dict[str, Any]:
    """Return the full case record for ``case_id``."""
    return _find_case(case_id)


@app.get("/api/cases/{case_id}/report")
def get_case_report(case_id: str) -> Response:
    """Return a Markdown investigation report for ``case_id``."""
    case = _find_case(case_id)
    markdown = render_case_report(case)
    return Response(content=markdown, media_type="text/markdown; charset=utf-8")


@app.get("/api/cases/{case_id}/verify")
def verify_case_evidence(case_id: str) -> Dict[str, Any]:
    """Recompute the SHA-256 evidence chain from raw CSVs and return validity."""
    if case_id == "CASE-MYSTERY":
        try:
            from agents.mystery import verify_mystery_chain
        except ImportError as exc:
            raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
        return verify_mystery_chain(_data_dir())
    case = _find_case(case_id)
    return verify_chain(case, _data_dir())


@app.get("/api/eval")
def get_eval() -> Dict[str, Any]:
    """Return evaluation metrics from output/eval.json."""
    return _read_json(_output_dir() / "eval.json")


@app.post("/api/run")
def run_pipeline() -> Dict[str, int]:
    """Run detection then investigation as subprocesses from the repo root."""
    data_dir = _data_dir()
    out_dir = _output_dir()
    out_dir.mkdir(parents=True, exist_ok=True)

    alerts_path = out_dir / "alerts.json"
    eval_path = out_dir / "eval.json"
    mail_path = out_dir / "mail_scores.json"
    cases_path = out_dir / "cases.json"
    campaigns_path = out_dir / "campaigns.json"

    detect_cmd = [
        sys.executable,
        "-m",
        "detect.run",
        "--data",
        str(data_dir),
        "--out",
        str(alerts_path),
        "--eval-out",
        str(eval_path),
        "--mail-out",
        str(mail_path),
    ]
    detect_proc = subprocess.run(
        detect_cmd,
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    if detect_proc.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail=f"Detection failed: {detect_proc.stderr.strip() or detect_proc.stdout.strip()}",
        )

    build_cmd = [
        sys.executable,
        "-m",
        "investigate.build",
        "--data",
        str(data_dir),
        "--alerts",
        str(alerts_path),
        "--out",
        str(cases_path),
        "--mail-scores",
        str(mail_path),
        "--campaigns-out",
        str(campaigns_path),
    ]
    build_proc = subprocess.run(
        build_cmd,
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    if build_proc.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail=f"Investigation build failed: {build_proc.stderr.strip() or build_proc.stdout.strip()}",
        )

    alerts = _read_json(alerts_path, default=[])
    cases = _read_json(cases_path, default=[])
    return {"alerts": len(alerts), "cases": len(cases)}


@app.get("/api/auth/submitters")
def get_submitters() -> List[Dict[str, str]]:
    """Return available investigator submitter profiles."""
    return list_submitters(_output_dir())


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest) -> Dict[str, Any]:
    """Create a new submitter account and return an auth token."""
    try:
        user = register_submitter(
            _output_dir(),
            payload.username,
            payload.display_name,
            payload.role,
            payload.password,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"token": issue_token(user), "user": user}


@app.post("/api/auth/login")
def login(payload: LoginRequest) -> Dict[str, Any]:
    """Authenticate a submitter and return a bearer token."""
    result = authenticate_submitter(_output_dir(), payload.username, payload.password)
    if not result:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    return result


@app.post("/api/auth/logout")
def logout(
    authorization: Optional[str] = Header(default=None),
    _: Dict[str, str] = Depends(_require_user),
) -> Dict[str, str]:
    """Revoke the current bearer token."""
    revoke_token(_output_dir(), _extract_bearer(authorization))
    return {"status": "signed_out"}


@app.get("/api/auth/me")
def current_user(user: Dict[str, str] = Depends(_require_user)) -> Dict[str, str]:
    """Return the currently authenticated submitter."""
    return user


@app.get("/api/cases/{case_id}/comments")
def get_case_comments(case_id: str) -> List[Dict[str, Any]]:
    """Return investigator comments for ``case_id``."""
    _find_case(case_id)
    return list_comments(_output_dir(), case_id)


@app.post("/api/cases/{case_id}/comments", status_code=201)
def post_case_comment(
    case_id: str,
    payload: CommentRequest,
    user: Dict[str, str] = Depends(_require_user),
) -> Dict[str, Any]:
    """Add an authenticated investigator comment to ``case_id``."""
    _find_case(case_id)
    try:
        return add_comment(_output_dir(), case_id, user, payload.body)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/api/cases/{case_id}/comments/{comment_id}")
def remove_case_comment(
    case_id: str,
    comment_id: str,
    user: Dict[str, str] = Depends(_require_user),
) -> Dict[str, str]:
    """Delete a comment authored by the authenticated submitter."""
    _find_case(case_id)
    status = delete_comment(_output_dir(), case_id, comment_id, user["username"])
    if status == "forbidden":
        raise HTTPException(status_code=403, detail="You can only delete your own comments")
    if status == "not_found":
        raise HTTPException(status_code=404, detail=f"Comment '{comment_id}' not found")
    return {"status": "deleted", "comment_id": comment_id}


@app.get("/api/story")
def get_story() -> Dict[str, Any]:
    """Return story.json with every stance and secret field stripped."""
    story_path = _data_dir() / "story.json"
    if not story_path.exists():
        return {}
    with story_path.open("r", encoding="utf-8") as fh:
        story: Dict[str, Any] = json.load(fh)

    characters = story.get("characters", [])
    if isinstance(characters, list):
        cleaned: List[Dict[str, Any]] = []
        for char in characters:
            if isinstance(char, dict):
                cleaned.append(
                    {k: v for k, v in char.items() if k not in ("stance", "secret")}
                )
        story = {**story, "characters": cleaned}
    return story


def _known_employee_ids(data_dir: Path) -> set[str]:
    """Return all employee IDs present in ``employees.csv`` under ``data_dir``."""
    return {
        row.get("employee_id", "").strip()
        for row in _read_csv_rows(data_dir / "employees.csv")
        if row.get("employee_id", "").strip()
    }


@app.post("/api/cases/{case_id}/interrogate")
def interrogate_suspect(case_id: str, payload: InterrogateRequest) -> Dict[str, Any]:
    """Question a case employee or branch coworker via the AI suspect module."""
    case = _find_case(case_id)
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty")
    if len(question) > 300:
        raise HTTPException(status_code=400, detail="Question must be 300 characters or fewer")

    data_dir = _data_dir()
    valid_employees = (
        {
            p.get("employee_id") for p in case.get("persons_of_interest", []) if p.get("employee_id")
        }
        | {
            t.get("employee_id") for t in case.get("timeline", []) if t.get("employee_id")
        }
        | _known_employee_ids(data_dir)
    )
    if payload.employee_id not in valid_employees:
        raise HTTPException(
            status_code=400,
            detail=f"Employee '{payload.employee_id}' is not part of case '{case_id}'",
        )

    try:
        from agents import suspect as suspect_agent
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="AI suspect not installed yet") from exc

    if hasattr(suspect_agent, "answer_with_meta"):
        return suspect_agent.answer_with_meta(
            payload.employee_id,
            question,
            payload.history,
            data_dir=data_dir,
            session_id=case_id,
        )
    return suspect_agent.answer(
        payload.employee_id,
        question,
        payload.history,
        data_dir=data_dir,
        session_id=case_id,
    )


@app.get("/api/agents/thoughts")
def get_agent_thoughts(case_id: str = "default") -> List[Dict[str, Any]]:
    """Return public Office-style thought cards for the core branch cast."""
    try:
        from agents import suspect as suspect_agent
    except ImportError:
        return []

    getter = getattr(suspect_agent, "get_office_thoughts", None)
    if getter is None:
        return []
    return getter(data_dir=_data_dir(), session_id=case_id)


@app.get("/api/agents/conversations")
def get_agent_conversations(case_id: str = "default", employee_id: str = "") -> List[Dict[str, Any]]:
    """Return overheard peer-to-peer conversations between Office agents (never leaks stance/secret)."""
    try:
        from agents.world import get_world
    except ImportError:
        return []
    if case_id == "CASE-MYSTERY":
        try:
            from agents.mystery import get_mystery_case

            get_mystery_case(_data_dir())
        except Exception:
            pass
    world = get_world(data_dir=_data_dir(), session_id=case_id)
    return world.get_conversations(employee_id=employee_id or None)


@app.post("/api/agents/converse")
def trigger_agent_conversation(payload: ConverseRequest) -> Dict[str, Any]:
    """Trigger pairwise conversation turns between Office agents and return updated transcripts."""
    try:
        from agents.world import get_world, run_inter_agent_chatter
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Agents module not available") from exc

    pairs = None
    if payload.speaker_id.strip() and payload.listener_id.strip():
        topic = payload.topic.strip() or "Scranton branch pricing and server logs"
        pairs = [(payload.speaker_id.strip(), payload.listener_id.strip(), topic)]
    turns = run_inter_agent_chatter(
        data_dir=_data_dir(),
        session_id=payload.case_id or "default",
        pairs=pairs,
        use_llm=bool(payload.use_llm),
    )
    world = get_world(data_dir=_data_dir(), session_id=payload.case_id or "default")
    return {"turns": turns, "conversations": world.get_conversations()}


@app.get("/api/agents/{employee_id}/profile")
def get_agent_dossier(employee_id: str, case_id: str = "default") -> Dict[str, Any]:
    """Return deep public dossier for an employee (never exposes secret or stance)."""
    data_dir = _data_dir()
    if employee_id not in _known_employee_ids(data_dir):
        raise HTTPException(status_code=404, detail=f"Employee '{employee_id}' not found")
    try:
        from agents import suspect as suspect_agent
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Agents module not available") from exc
    if case_id == "CASE-MYSTERY":
        try:
            from agents.mystery import get_mystery_case

            get_mystery_case(data_dir)
        except Exception:
            pass
    return suspect_agent.get_agent_profile(employee_id, data_dir=data_dir, session_id=case_id)


@app.get("/api/mystery")
def get_mystery() -> Dict[str, Any]:
    """Return the active Mystery Spy case."""
    try:
        from agents.mystery import get_mystery_case
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
    return get_mystery_case(_data_dir())


@app.get("/api/mystery/mail")
def list_mystery_mail(employee_id: str = "", verdict: str = "") -> List[Dict[str, Any]]:
    """Mails for the active Mystery Spy case, scored by the real Email Shield (no roles or culprit flags)."""
    try:
        from agents.mystery import get_mystery_mail
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
    rows = get_mystery_mail(_data_dir())
    emp, ver = employee_id.strip(), verdict.strip().lower()
    return [r for r in rows if (not emp or r["employee_id"] == emp) and (not ver or r["verdict"] == ver)]


@app.get("/api/mystery/mail/{event_id}/inspect")
def inspect_mystery_mail_route(event_id: str) -> Dict[str, Any]:
    """Full inspection detail for one Mystery Spy mail."""
    try:
        from agents.mystery import inspect_mystery_mail
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
    detail = inspect_mystery_mail(event_id, _data_dir())
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Email '{event_id}' not found")
    return detail


@app.get("/api/mystery/history")
def mystery_history(limit: int = 20) -> List[Dict[str, Any]]:
    """Past Mystery Spy sessions: seed, start time and outcome. The spy is only named once a case has an outcome."""
    try:
        from agents.store import get_store
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
    return get_store().public_history(max(1, min(limit, 100)))


@app.post("/api/mystery/reshuffle")
def reshuffle_mystery(difficulty: str = "") -> Dict[str, Any]:
    """Assign a fresh random Office employee as the undercover Mystery Spy.

    Optional ``difficulty``: easy, normal, hard, auto (adapts to your recent results) or a number from 0 to 1.
    """
    try:
        from agents.mystery import reshuffle_mystery_case
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
    wanted: Any = None
    clean = difficulty.strip().lower()
    if clean in {"easy", "normal", "hard", "auto"}:
        wanted = clean
    elif clean:
        try:
            wanted = min(1.0, max(0.0, float(clean)))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="difficulty must be easy, normal, hard, auto or a number from 0 to 1") from exc
    return reshuffle_mystery_case(_data_dir(), difficulty=wanted)


def _datareq() -> Any:
    try:
        from agents import datareq
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Data Request module not available") from exc
    return datareq


def _datareq_or_404(result: Any) -> Any:
    if result is None:
        raise HTTPException(status_code=404, detail="Unknown data request session")
    return result


@app.post("/api/mystery/datareq/start")
def datareq_start(seed: Optional[int] = None) -> Dict[str, Any]:
    """Begin a randomized inter-branch data request. The cipher and code are never returned."""
    return _datareq().start(seed)


@app.post("/api/mystery/datareq/send")
def datareq_send(payload: DataReqStep) -> Dict[str, Any]:
    """Submit one form step of the request; wrong picks bounce and cost a strike."""
    return _datareq_or_404(_datareq().send_step(payload.session_id, payload.step_id, payload.choice))


@app.get("/api/mystery/datareq/inbox")
def datareq_inbox(session_id: str) -> List[Dict[str, Any]]:
    """Bounces, the sent request and the branch reply (code still encoded)."""
    return _datareq_or_404(_datareq().inbox(session_id))


@app.get("/api/mystery/datareq/chart")
def datareq_chart(session_id: str, channel: str) -> Dict[str, Any]:
    """The cipher chart, only available through the channel the branch named in its reply."""
    result = _datareq().chart(session_id, channel)
    if result is None:
        raise HTTPException(status_code=404, detail="Nothing found here")
    return result


@app.post("/api/mystery/branch-reply")
def branch_reply_note(payload: BranchReplyRequest) -> Dict[str, Any]:
    """An AI-written cybersecurity note for the decoded code. ``text`` is null when no model is configured."""
    try:
        from agents.branch_reply import generate_branch_note
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Branch reply module not available") from exc
    return generate_branch_note(payload.code, payload.topic, payload.facts)


@app.post("/api/mystery/datareq/answer")
def datareq_answer(payload: DataReqAnswer) -> Dict[str, Any]:
    """Verify the four decoded letters."""
    return _datareq_or_404(_datareq().answer(payload.session_id, payload.letters))


@app.post("/api/cases/{case_id}/accuse")
def accuse_suspect(case_id: str, payload: AccuseRequest) -> Dict[str, Any]:
    """Score the investigator's final accusation call from case data only."""
    case = _find_case(case_id)
    verdict = payload.verdict.strip().lower()
    if verdict not in VALID_VERDICTS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid verdict '{payload.verdict}'. Expected one of: accuse, clear, need_more",
        )
    if case_id == "CASE-MYSTERY":
        try:
            from agents.mystery import evaluate_mystery_accusation
        except ImportError as exc:
            raise HTTPException(status_code=501, detail="Mystery Spy module not available") from exc
        return evaluate_mystery_accusation(
            employee_id=payload.employee_id,
            verdict=verdict,
            evidence_ids=payload.evidence_ids,
            verified_chain=payload.verified_chain,
            interviewed=payload.interviewed,
            data_dir=_data_dir(),
        )
    return evaluate_accusation(
        case=case,
        employee_id=payload.employee_id,
        verdict=verdict,
        evidence_ids=payload.evidence_ids,
        verified_chain=payload.verified_chain,
        interviewed=payload.interviewed,
        quarantined_campaign_ids=_quarantined_ids(),
    )


def _quarantined_ids() -> set[str]:
    q_path = _output_dir() / "quarantine.json"
    if not q_path.exists():
        return set()
    data = _read_json(q_path, default=[])
    if isinstance(data, list):
        return {str(x) for x in data}
    if isinstance(data, dict):
        return {str(k) for k, v in data.items() if v}
    return set()


def _campaigns_with_state() -> List[Dict[str, Any]]:
    campaigns: List[Dict[str, Any]] = _read_json(_output_dir() / "campaigns.json", default=[])
    q_ids = _quarantined_ids()
    return [
        {**c, "quarantined": bool(c.get("quarantined")) or (c.get("campaign_id") in q_ids)}
        for c in campaigns
    ]


@app.get("/api/mail")
def list_mail(employee_id: str = "", verdict: str = "") -> List[Dict[str, Any]]:
    """List emails joined with email_meta.csv and output/mail_scores.json."""
    dataset = load_dataset(_data_dir(), mail_scores_path=_output_dir() / "mail_scores.json")
    emp_filter = employee_id.strip()
    verdict_filter = verdict.strip().lower()

    results: List[Dict[str, Any]] = []
    for rec in dataset.email_events:
        if emp_filter and rec.employee_id != emp_filter:
            continue
        score_info = dataset.mail_scores_by_id.get(rec.event_id, {})
        item_verdict = str(score_info.get("verdict", "safe")).lower()
        if verdict_filter and item_verdict != verdict_filter:
            continue
        meta = dataset.email_meta_by_id.get(rec.event_id, {})
        results.append(
            {
                "event_id": rec.event_id,
                "employee_id": rec.employee_id,
                "timestamp": rec.timestamp_str,
                "from_address": meta.get("from_address", ""),
                "display_name": meta.get("display_name", ""),
                "to_address": rec.raw_row.get("to_address", ""),
                "subject": rec.raw_row.get("subject", ""),
                "body_snippet": rec.raw_row.get("body_snippet", ""),
                "risk": float(score_info.get("risk", 0.0)),
                "verdict": item_verdict,
            }
        )
    return results


@app.get("/api/mail/{event_id}/inspect")
def inspect_mail(event_id: str) -> Dict[str, Any]:
    """Return full inspection detail for a single email event."""
    dataset = load_dataset(_data_dir(), mail_scores_path=_output_dir() / "mail_scores.json")
    rec = dataset.events_by_id.get(event_id)
    if rec is None or rec.source != "email":
        raise HTTPException(status_code=404, detail=f"Email '{event_id}' not found")

    meta = dataset.email_meta_by_id.get(event_id, {})
    score_info = dataset.mail_scores_by_id.get(event_id, {})
    from_addr = meta.get("from_address", "")
    sender_domain = from_addr.split("@", 1)[1].lower() if "@" in from_addr else ""
    dom_row = dataset.domains_by_name.get(sender_domain, {})

    campaigns = _campaigns_with_state()
    linked_campaign_ids = [
        c["campaign_id"]
        for c in campaigns
        if any(r.get("event_id") == event_id for r in c.get("recipients", []))
    ]
    cases: List[Dict[str, Any]] = _read_json(_output_dir() / "cases.json", default=[])
    linked_case_ids = [
        c["case_id"]
        for c in cases
        if any(ev.get("event_id") == event_id for ev in c.get("evidence", []))
        or any(tl.get("event_id") == event_id for tl in c.get("timeline", []))
    ]

    return {
        "event_id": event_id,
        "employee_id": rec.employee_id,
        "timestamp": rec.timestamp_str,
        "to_address": rec.raw_row.get("to_address", ""),
        "subject": rec.raw_row.get("subject", ""),
        "body_snippet": rec.raw_row.get("body_snippet", ""),
        "headers": {
            "from_address": from_addr,
            "display_name": meta.get("display_name", ""),
            "reply_to": meta.get("reply_to", ""),
            "spf": meta.get("spf", ""),
            "dkim": meta.get("dkim", ""),
        },
        "link": {
            "link_text": meta.get("link_text", ""),
            "link_url": meta.get("link_url", ""),
        },
        "clicked": meta.get("clicked", "") in {"1", "true", "True"},
        "clicked_at": meta.get("clicked_at", ""),
        "reported": meta.get("reported", "") in {"1", "true", "True"},
        "risk": float(score_info.get("risk", 0.0)),
        "verdict": str(score_info.get("verdict", "safe")).lower(),
        "signals": score_info.get("signals", []),
        "domain_info": {
            "domain": sender_domain,
            "registered_date": dom_row.get("registered_date", ""),
            "registrar": dom_row.get("registrar", ""),
            "note_public": dom_row.get("note_public", ""),
        },
        "linked_campaign_ids": linked_campaign_ids,
        "linked_case_ids": linked_case_ids,
    }


@app.get("/api/campaigns")
def list_campaigns() -> List[Dict[str, Any]]:
    """Return all phishing and impersonation campaigns."""
    return _campaigns_with_state()


@app.get("/api/campaigns/{campaign_id}")
def get_campaign(campaign_id: str) -> Dict[str, Any]:
    """Return a single campaign by ID."""
    for camp in _campaigns_with_state():
        if camp.get("campaign_id") == campaign_id:
            return camp
    raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found")


@app.post("/api/campaigns/{campaign_id}/quarantine")
def quarantine_campaign(campaign_id: str) -> Dict[str, Any]:
    """Mark a campaign as quarantined (idempotent, persisted to output/quarantine.json)."""
    campaigns = _campaigns_with_state()
    target = next((c for c in campaigns if c.get("campaign_id") == campaign_id), None)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found")

    out_dir = _output_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    q_ids = sorted(_quarantined_ids() | {campaign_id})
    with (out_dir / "quarantine.json").open("w", encoding="utf-8") as fh:
        json.dump(q_ids, fh, indent=2)

    target["quarantined"] = True
    camp_path = out_dir / "campaigns.json"
    if camp_path.exists():
        updated = [
            {**c, "quarantined": c.get("campaign_id") in q_ids}
            for c in campaigns
        ]
        with camp_path.open("w", encoding="utf-8") as fh:
            json.dump(updated, fh, indent=2)

    return target


@app.post("/api/campaigns/{campaign_id}/warn")
def warn_campaign_recipients(campaign_id: str, payload: WarnRequest) -> Dict[str, Any]:
    """Record security awareness warnings for campaign recipients."""
    campaigns = _campaigns_with_state()
    target = next((c for c in campaigns if c.get("campaign_id") == campaign_id), None)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found")

    out_dir = _output_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    warn_path = out_dir / "warnings.json"
    existing: Dict[str, List[str]] = {}
    if warn_path.exists():
        loaded = _read_json(warn_path, default={})
        if isinstance(loaded, dict):
            existing = {str(k): [str(x) for x in v] for k, v in loaded.items() if isinstance(v, list)}

    current = set(existing.get(campaign_id, []))
    added = [str(eid).strip() for eid in payload.employee_ids if str(eid).strip()]
    current.update(added)
    existing[campaign_id] = sorted(current)

    with warn_path.open("w", encoding="utf-8") as fh:
        json.dump(existing, fh, indent=2)

    return {
        "campaign_id": campaign_id,
        "warned": len(added),
        "total_warned": len(existing[campaign_id]),
    }
