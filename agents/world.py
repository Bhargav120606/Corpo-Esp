"""Session-scoped multi-agent world manager for Branch Shield Forensics."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from agents.character_agent import CharacterAgent

_WORLD_REGISTRY: Dict[Tuple[str, str], AgentWorld] = {}


def _load_public_directory(data_dir: Path) -> List[Dict[str, str]]:
    """Load public employee directory fields from ``employees.csv``."""
    csv_path = data_dir / "employees.csv"
    if not csv_path.exists():
        return []
    df = pd.read_csv(csv_path, dtype=str).fillna("")
    rows: List[Dict[str, str]] = []
    for _, row in df.iterrows():
        rows.append(
            {
                "employee_id": str(row.get("employee_id", "")).strip(),
                "name": str(row.get("name", "")).strip(),
                "department": str(row.get("department", "")).strip(),
                "role": str(row.get("role", "")).strip(),
                "status": str(row.get("status", "")).strip(),
                "resignation_date": str(row.get("resignation_date", "")).strip(),
            }
        )
    return rows


def _load_public_story_context(data_dir: Path) -> Dict[str, Any]:
    """Read strictly non-secret branch context from ``story.json``."""
    story_path = data_dir / "story.json"
    if not story_path.exists():
        return {}
    with story_path.open("r", encoding="utf-8") as fh:
        raw = json.load(fh)
    # Intentionally ignore character secrets and stances.
    return {
        "company": str(raw.get("company", "Dunder Mifflin")),
        "rival": str(raw.get("rival", "PaperPlex")),
        "lost_bid": dict(raw.get("lost_bid", {}) or {}),
    }


class AgentWorld:
    """Manages lazy-created ``CharacterAgent`` instances for a ``(data_dir, session_id)``."""

    def __init__(self, data_dir: str | Path = "data/generated", session_id: str = "default") -> None:
        self.data_dir = Path(data_dir)
        self.session_id = session_id
        self._agents: Dict[str, CharacterAgent] = {}
        self._pending_rumors: Dict[str, List[str]] = {}
        self._chatter_seeded = False

    def get_agent(self, employee_id: str) -> CharacterAgent:
        """Return cached ``CharacterAgent`` for ``employee_id``, creating it lazily."""
        emp_id = employee_id.strip()
        if emp_id not in self._agents:
            agent = CharacterAgent.from_data_dir(emp_id, self.data_dir)
            for rumor in self._pending_rumors.get(emp_id, []):
                agent.observe_rumor(rumor)
            self._agents[emp_id] = agent
        return self._agents[emp_id]

    def seed_office_chatter(self) -> Dict[str, List[str]]:
        """Generate and distribute strictly public inter-agent office observations.

        Reads only public directory and non-secret branch context; never accesses or
        leaks any agent's ``secret`` or ``stance``.
        """
        directory = _load_public_directory(self.data_dir)
        story_ctx = _load_public_story_context(self.data_dir)
        company = story_ctx.get("company") or "Dunder Mifflin"
        rival = story_ctx.get("rival") or "PaperPlex"
        client = str((story_ctx.get("lost_bid") or {}).get("client") or "the Scranton City Schools bid")

        resigned_labels = [
            f"{row['name']} ({row['resignation_date']})" if row["resignation_date"] else row["name"]
            for row in directory
            if row["status"].lower() == "resigned" and row["name"]
        ]

        rumor_michael = (
            f"Michael Scott praised the Sales team's hustle after {company} lost {client} to {rival}."
        )
        rumor_dwight = (
            "Dwight Schrute reminded everyone about security vigilance, locked drawers, and desk discipline."
        )
        rumor_oscar = (
            "Oscar Martinez commented that month-end accounting numbers and pricing sheets drew extra review."
        )
        rumor_toby = (
            f"Toby Flenderson noted HR exit procedures and offboarding checklists for {', '.join(resigned_labels)}."
            if resigned_labels
            else "Toby Flenderson reminded managers to keep HR exit procedures and offboarding checklists current."
        )
        rumor_angela = (
            "Angela Martin reminded Finance staff to use only approved tools and keep documentation tidy."
        )
        rumor_darryl = (
            "Darryl Philbin noted warehouse dispatches and nightly Operations backups ran on schedule."
        )
        rumor_jim = (
            "Jim Halpert joked in the breakroom that Scranton Sales has been running on coffee all week."
        )
        rumor_it = (
            "IT Administration posted a general reminder to verify helpdesk links before entering passwords."
        )

        by_department: Dict[str, List[str]] = {
            "sales": [rumor_michael, rumor_dwight, rumor_jim, rumor_oscar, rumor_toby],
            "finance": [rumor_oscar, rumor_angela, rumor_michael, rumor_toby, rumor_it],
            "it": [rumor_it, rumor_dwight, rumor_darryl, rumor_angela, rumor_toby],
            "hr": [rumor_toby, rumor_michael, rumor_dwight, rumor_oscar, rumor_it],
            "operations": [rumor_darryl, rumor_dwight, rumor_toby, rumor_michael, rumor_it],
        }
        default_rumors = [rumor_michael, rumor_dwight, rumor_oscar, rumor_toby, rumor_it]

        distributed: Dict[str, List[str]] = {}
        target_ids = {row["employee_id"]: row["department"].lower() for row in directory if row["employee_id"]}
        for cached_id, cached_agent in self._agents.items():
            if cached_id not in target_ids:
                target_ids[cached_id] = cached_agent.employee_info.get("department", "").lower()

        for emp_id, dept in target_ids.items():
            rumors = list(by_department.get(dept, default_rumors))
            self._pending_rumors[emp_id] = rumors
            distributed[emp_id] = rumors
            if emp_id in self._agents:
                for rumor in rumors:
                    self._agents[emp_id].observe_rumor(rumor)

        self._chatter_seeded = True
        return distributed

    def list_cached_employee_ids(self) -> List[str]:
        """Return the sorted employee IDs currently materialized in this world."""
        return sorted(self._agents.keys())


def _world_key(data_dir: str | Path, session_id: str) -> Tuple[str, str]:
    return (str(Path(data_dir).resolve()), session_id)


def get_world(data_dir: str | Path = "data/generated", session_id: str = "default") -> AgentWorld:
    """Return the cached ``AgentWorld`` for ``(data_dir, session_id)``, creating it if needed."""
    key = _world_key(data_dir, session_id)
    if key not in _WORLD_REGISTRY:
        _WORLD_REGISTRY[key] = AgentWorld(data_dir=data_dir, session_id=session_id)
    return _WORLD_REGISTRY[key]


def reset_world(data_dir: Optional[str | Path] = None, session_id: Optional[str] = None) -> None:
    """Clear cached ``AgentWorld`` instances globally or filtered by ``data_dir`` / ``session_id``."""
    if data_dir is None and session_id is None:
        _WORLD_REGISTRY.clear()
        return

    resolved_dir = str(Path(data_dir).resolve()) if data_dir is not None else None
    to_remove = [
        key
        for key in _WORLD_REGISTRY
        if (resolved_dir is None or key[0] == resolved_dir)
        and (session_id is None or key[1] == session_id)
    ]
    for key in to_remove:
        del _WORLD_REGISTRY[key]
