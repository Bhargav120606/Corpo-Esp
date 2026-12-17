"""Session-scoped multi-agent world manager for Branch Shield Forensics."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from agents.character_agent import CharacterAgent

_WORLD_REGISTRY: Dict[Tuple[str, str], AgentWorld] = {}

CORE_OFFICE_CAST: Tuple[str, ...] = ("E002", "E003", "E007", "E016")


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


def _is_truthy(val: str) -> bool:
    return str(val or "").strip().lower() in {"1", "true", "yes"}


def _load_phishing_context(data_dir: Path) -> Tuple[Dict[str, Dict[str, Any]], List[str]]:
    """Derive public phishing/impersonation context from emails.csv + email_meta.csv only.

    Never reads ground_truth.json or private story.json fields.
    """
    emails_path = data_dir / "emails.csv"
    meta_path = data_dir / "email_meta.csv"
    if not emails_path.exists() or not meta_path.exists():
        return {}, []

    emails_df = pd.read_csv(emails_path, dtype=str).fillna("")
    meta_df = pd.read_csv(meta_path, dtype=str).fillna("")
    if emails_df.empty or meta_df.empty:
        return {}, []

    meta_by_id = {
        str(row.get("event_id", "")).strip(): row
        for _, row in meta_df.iterrows()
        if str(row.get("event_id", "")).strip()
    }

    per_emp: Dict[str, Dict[str, Any]] = {}
    public_rumors: List[str] = []
    saw_helpdesk = False
    saw_ceo_fraud = False

    for _, erow in emails_df.iterrows():
        eid = str(erow.get("event_id", "")).strip()
        mrow = meta_by_id.get(eid)
        if mrow is None:
            continue

        emp_id = str(erow.get("employee_id", "")).strip()
        from_addr = str(mrow.get("from_address", "")).strip().lower()
        display_name = str(mrow.get("display_name", "")).strip()
        spf = str(mrow.get("spf", "")).strip().lower()
        dkim = str(mrow.get("dkim", "")).strip().lower()
        clicked = _is_truthy(mrow.get("clicked", ""))
        reported = _is_truthy(mrow.get("reported", ""))
        from_dom = from_addr.rsplit("@", 1)[1] if "@" in from_addr else ""

        is_external_spoof = bool(from_dom and from_dom != "dundermifflin.example" and ("dundermifflin" in from_dom or spf == "fail" or dkim == "fail"))
        if not is_external_spoof:
            continue

        if "helpdesk" in from_dom or "password" in str(erow.get("subject", "")).lower():
            saw_helpdesk = True
            if clicked and emp_id:
                role = "primary_clicker" if emp_id == "E016" else "second_clicker"
                per_emp[emp_id] = {
                    "role": role,
                    "from_address": from_addr,
                    "subject": str(erow.get("subject", "")).strip(),
                    "summary": (
                        f"You received and clicked the fake IT email from {from_addr} "
                        f"because it looked like IT Support."
                    ),
                }
            elif reported and emp_id and emp_id not in per_emp:
                per_emp[emp_id] = {
                    "role": "reporter",
                    "from_address": from_addr,
                    "subject": str(erow.get("subject", "")).strip(),
                    "summary": (
                        f"You spotted the suspicious domain on the email from {from_addr} "
                        "and reported it to IT right away."
                    ),
                }

        if "michael" in display_name.lower() and from_dom != "dundermifflin.example":
            saw_ceo_fraud = True
            if "E001" not in per_emp:
                per_emp["E001"] = {
                    "role": "ceo_impersonated",
                    "from_address": from_addr,
                    "subject": str(erow.get("subject", "")).strip(),
                    "summary": (
                        f"Someone impersonated your name ('{display_name}') from {from_addr} "
                        "to ask Finance for the Scranton bid file. You never sent that email."
                    ),
                }
            if reported and emp_id and emp_id not in per_emp:
                per_emp[emp_id] = {
                    "role": "reporter",
                    "from_address": from_addr,
                    "subject": str(erow.get("subject", "")).strip(),
                    "summary": (
                        f"You spotted the spoofed CEO email from {from_addr} asking for the bid file "
                        "and reported it without sending any files."
                    ),
                }

    if saw_helpdesk:
        public_rumors.append(
            "Staff noticed a fake IT Support password-reset email from a lookalike helpdesk domain on 4 Dec."
        )
    if saw_ceo_fraud:
        public_rumors.append(
            "Finance flagged an impersonation email using Michael Scott's display name from an outside domain on 8 Dec."
        )

    return per_emp, public_rumors


class AgentWorld:
    """Manages lazy-created ``CharacterAgent`` instances for a ``(data_dir, session_id)``."""

    def __init__(self, data_dir: str | Path = "data/generated", session_id: str = "default") -> None:
        self.data_dir = Path(data_dir)
        self.session_id = session_id
        self._agents: Dict[str, CharacterAgent] = {}
        self._pending_rumors: Dict[str, List[str]] = {}
        self._phishing_by_emp, self._phishing_rumors = _load_phishing_context(self.data_dir)
        self._chatter_seeded = False
        self._conversations: List[Dict[str, str]] = []
        self._mystery_culprit_id: str = ""

    def get_agent(self, employee_id: str) -> CharacterAgent:
        """Return cached ``CharacterAgent`` for ``employee_id``, creating it lazily."""
        emp_id = employee_id.strip()
        if emp_id not in self._agents:
            agent = CharacterAgent.from_data_dir(emp_id, self.data_dir)
            if emp_id in self._phishing_by_emp:
                agent.phishing_context = dict(self._phishing_by_emp[emp_id])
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
            for prumor in self._phishing_rumors:
                if prumor not in rumors:
                    rumors.append(prumor)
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

    def run_agent_chatter(
        self,
        pairs: Optional[List[Tuple[str, str, str]]] = None,
        use_llm: bool = False,
    ) -> List[Dict[str, str]]:
        """Run 2-turn peer conversations across Office agents and store public transcripts."""
        self.seed_office_chatter()
        directory = {row["employee_id"] for row in _load_public_directory(self.data_dir) if row["employee_id"]}
        candidate_pairs = list(
            pairs
            or [
                ("E002", "E007", "after-hours server logs and the Scranton bid"),
                ("E003", "E004", "PaperPlex pricing leaks and office copier patrols"),
                ("E009", "E016", "the fake IT Helpdesk password link and Security alerts"),
            ]
        )
        if self._mystery_culprit_id and all(self._mystery_culprit_id not in (a, b) for a, b, _ in candidate_pairs):
            candidate_pairs.insert(0, ("E002", self._mystery_culprit_id, "late-night confidential file exports"))

        new_turns: List[Dict[str, str]] = []
        valid_pairs = [
            (a, b, topic)
            for a, b, topic in candidate_pairs
            if not directory or (a in directory and b in directory)
        ]
        if not valid_pairs and len(directory) >= 2:
            pool = sorted(eid for eid in directory if eid != "E001") or sorted(directory)
            if len(pool) >= 2:
                valid_pairs = [(pool[0], pool[1], "office activity logs and client pricing rumors")]

        for speaker_id, listener_id, topic in valid_pairs:
            speaker = self.get_agent(speaker_id)
            listener = self.get_agent(listener_id)
            speaker_name = speaker.employee_info.get("name") or speaker_id
            listener_name = listener.employee_info.get("name") or listener_id
            speaker_role = speaker.employee_info.get("role") or "Employee"
            listener_role = listener.employee_info.get("role") or "Employee"

            res_a = speaker.speak_to_peer(
                peer_name=listener_name,
                peer_role=listener_role,
                prompt_line=f"Ask {listener_name} about {topic}.",
                scripted_only=not use_llm,
            )
            turn_a = {
                "speaker_id": speaker_id,
                "speaker_name": speaker_name,
                "listener_id": listener_id,
                "listener_name": listener_name,
                "topic": topic,
                "line": res_a["line"],
                "mood": res_a["mood"],
                "source": res_a["source"],
            }
            res_b = listener.speak_to_peer(
                peer_name=speaker_name,
                peer_role=speaker_role,
                prompt_line=res_a["line"],
                scripted_only=not use_llm,
            )
            turn_b = {
                "speaker_id": listener_id,
                "speaker_name": listener_name,
                "listener_id": speaker_id,
                "listener_name": speaker_name,
                "topic": topic,
                "line": res_b["line"],
                "mood": res_b["mood"],
                "source": res_b["source"],
            }
            new_turns.extend([turn_a, turn_b])
            speaker.observe_rumor(f"{listener_name} said: {res_b['line'][:90]}")
            listener.observe_rumor(f"{speaker_name} said: {res_a['line'][:90]}")

        self._conversations.extend(new_turns)
        if len(self._conversations) > 30:
            self._conversations = self._conversations[-30:]
        return new_turns

    def get_conversations(self, employee_id: Optional[str] = None) -> List[Dict[str, str]]:
        """Return recorded peer conversations, lazily running scripted office chatter once if empty."""
        if not self._conversations:
            self.run_agent_chatter(use_llm=False)
        if not employee_id:
            return list(self._conversations)
        emp = employee_id.strip()
        return [c for c in self._conversations if c.get("speaker_id") == emp or c.get("listener_id") == emp]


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


def get_office_thoughts(
    data_dir: str | Path = "data/generated",
    session_id: str = "default",
) -> List[Dict[str, str]]:
    """Seed office chatter and return public thought cards for the core Office cast."""
    world = get_world(data_dir=data_dir, session_id=session_id)
    world.seed_office_chatter()

    cards: List[Dict[str, str]] = []
    for emp_id in CORE_OFFICE_CAST:
        agent = world.get_agent(emp_id)
        cards.append(
            {
                "employee_id": emp_id,
                "name": agent.employee_info.get("name") or emp_id,
                "role": agent.employee_info.get("role") or "",
                "department": agent.employee_info.get("department") or "",
                "mood": agent.mood,
                "mission": agent.office_profile.mission,
                "quirk": agent.office_profile.office_quirk,
                "thought": agent.confessional_thought(),
            }
        )
    return cards


def get_agent_profile(
    employee_id: str,
    data_dir: str | Path = "data/generated",
    session_id: str = "default",
) -> Dict[str, Any]:
    """Return an employee's deep public profile plus overheard conversations (never stance/secret)."""
    world = get_world(data_dir=data_dir, session_id=session_id)
    world.seed_office_chatter()
    agent = world.get_agent(employee_id)
    profile = agent.public_profile()
    profile["conversations"] = world.get_conversations(employee_id)
    return profile


def run_inter_agent_chatter(
    data_dir: str | Path = "data/generated",
    session_id: str = "default",
    pairs: Optional[List[Tuple[str, str, str]]] = None,
    use_llm: bool = False,
) -> List[Dict[str, str]]:
    """Run pairwise agent-to-agent dialogue in the session world and return the generated turns."""
    world = get_world(data_dir=data_dir, session_id=session_id)
    return world.run_agent_chatter(pairs=pairs, use_llm=use_llm)
