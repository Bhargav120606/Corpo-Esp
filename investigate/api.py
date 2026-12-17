"""FastAPI HTTP service for Branch Shield Forensics."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware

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
