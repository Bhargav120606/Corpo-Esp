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
    cases_path = out_dir / "cases.json"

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


@app.post("/api/cases/{case_id}/interrogate")
def interrogate_suspect(case_id: str, payload: InterrogateRequest) -> Dict[str, Any]:
    """Question a person of interest or timeline employee via the AI suspect module."""
    case = _find_case(case_id)
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty")
    if len(question) > 300:
        raise HTTPException(status_code=400, detail="Question must be 300 characters or fewer")

    valid_employees = {
        p.get("employee_id") for p in case.get("persons_of_interest", []) if p.get("employee_id")
    } | {
        t.get("employee_id") for t in case.get("timeline", []) if t.get("employee_id")
    }
    if payload.employee_id not in valid_employees:
        raise HTTPException(
            status_code=400,
            detail=f"Employee '{payload.employee_id}' is not part of case '{case_id}'",
        )

    try:
        from agents import suspect as suspect_agent
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="AI suspect not installed yet") from exc

    return suspect_agent.answer(payload.employee_id, question, payload.history)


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
    return evaluate_accusation(
        case=case,
        employee_id=payload.employee_id,
        verdict=verdict,
        evidence_ids=payload.evidence_ids,
        verified_chain=payload.verified_chain,
        interviewed=payload.interviewed,
    )
