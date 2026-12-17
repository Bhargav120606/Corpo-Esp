"""Persistent case comment storage for authenticated investigators."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List


def _comments_path(output_dir: Path) -> Path:
    return output_dir / "comments.json"


def _load_all(output_dir: Path) -> Dict[str, List[Dict[str, Any]]]:
    path = _comments_path(output_dir)
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return data if isinstance(data, dict) else {}


def _save_all(output_dir: Path, comments_by_case: Dict[str, List[Dict[str, Any]]]) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    with _comments_path(output_dir).open("w", encoding="utf-8") as fh:
        json.dump(comments_by_case, fh, indent=2)


def list_comments(output_dir: Path, case_id: str) -> List[Dict[str, Any]]:
    """Return all comments for ``case_id`` ordered oldest-first."""
    return list(_load_all(output_dir).get(case_id, []))


def add_comment(
    output_dir: Path,
    case_id: str,
    user: Dict[str, str],
    body: str,
) -> Dict[str, Any]:
    """Append a comment attributed to ``user`` on ``case_id``."""
    text = body.strip()
    if not text:
        raise ValueError("Comment body cannot be empty")

    comments_by_case = _load_all(output_dir)
    entry = {
        "comment_id": f"CMT-{uuid.uuid4().hex[:8].upper()}",
        "case_id": case_id,
        "author_username": user["username"],
        "author_name": user["display_name"],
        "author_role": user["role"],
        "body": text,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    comments_by_case.setdefault(case_id, []).append(entry)
    _save_all(output_dir, comments_by_case)
    return entry


def delete_comment(
    output_dir: Path,
    case_id: str,
    comment_id: str,
    username: str,
) -> str:
    """Delete ``comment_id`` if owned by ``username``. Returns status string."""
    comments_by_case = _load_all(output_dir)
    entries = comments_by_case.get(case_id, [])
    for idx, entry in enumerate(entries):
        if entry.get("comment_id") == comment_id:
            if entry.get("author_username") != username:
                return "forbidden"
            entries.pop(idx)
            comments_by_case[case_id] = entries
            _save_all(output_dir, comments_by_case)
            return "deleted"
    return "not_found"
