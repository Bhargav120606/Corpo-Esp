"""AI suspect persona builder and interrogation entry point."""

from __future__ import annotations

import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from agents.character_agent import (
    DEFAULT_MOOD_BY_STANCE,
    STANCE_GUIDANCE,
    CharacterAgent,
    evaluate_answer_consistency,
    load_story_character,
)
from agents.dl.intent import classify as classify_intent
from agents.email_explainer import explain_email
from agents.llm import generate_llm_reply
from agents.logs import EmployeeEvent
from agents.office_personas import get_office_profile
from agents.scripted import generate_scripted_reply
from agents.store import get_store
from agents.world import (
    get_agent_profile,
    get_office_thoughts,
    get_world,
    run_inter_agent_chatter,
)


def _llm_enabled() -> bool:
    return os.environ.get("AGENT_LLM_MODE", "off").strip().lower() in {"on", "1", "true", "yes"}


def _llm_budget_ms() -> int:
    try:
        return max(50, int(os.environ.get("AGENT_LLM_BUDGET_MS", "1200")))
    except ValueError:
        return 1200


_REAL_LLM = generate_llm_reply
_POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix="agent-llm")


def gated_llm_reply(*args: Any, **kwargs: Any) -> Optional[Tuple[str, str]]:
    """Latency-gated LLM call. Off by default so replies come from the millisecond fast engine.

    Set ``AGENT_LLM_MODE=on`` to try the configured model first, with a hard
    ``AGENT_LLM_BUDGET_MS`` deadline (default 1200 ms) before falling back to the fast engine.
    """
    impl = generate_llm_reply  # looked up at call time so tests can substitute a fake
    if impl is _REAL_LLM:
        if not _llm_enabled():
            return None
    else:
        return impl(*args, **kwargs)
    future = _POOL.submit(impl, *args, **kwargs)
    try:
        return future.result(timeout=_llm_budget_ms() / 1000.0)
    except Exception:
        future.cancel()
        return None


def _load_character(employee_id: str, data_dir: Path) -> Dict[str, Any]:
    """Load character entry from ``story.json`` (kept for backward compatibility)."""
    return load_story_character(employee_id, data_dir)


def build_persona_prompt(
    employee_id: str,
    character: Dict[str, Any],
    employee_info: Dict[str, str],
    events: List[EmployeeEvent],
) -> str:
    """Build the system prompt for ``employee_id`` without exposing any other employee's secret."""
    stance = str(character.get("stance", "innocent_cooperative") or "innocent_cooperative")
    secret = str(character.get("secret", "") or "")
    profile = get_office_profile(
        employee_id=employee_id,
        department=employee_info.get("department", ""),
        role=employee_info.get("role", ""),
        stance=stance,
    )
    agent = CharacterAgent(
        employee_id=employee_id,
        employee_info=employee_info,
        character=character,
        office_profile=profile,
        events=events,
        stance=stance,
        secret=secret,
        mood=DEFAULT_MOOD_BY_STANCE.get(stance, "calm"),
    )
    return agent.build_prompt()


def answer(
    employee_id: str,
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    data_dir: str | Path = "data/generated",
    session_id: str = "default",
) -> Dict[str, str]:
    """Answer an investigator's question as ``employee_id`` via the session ``AgentWorld``."""
    world = get_world(data_dir=data_dir, session_id=session_id)
    agent = world.get_agent(employee_id)
    return agent.respond(
        question=question,
        history=history,
        llm_fn=gated_llm_reply,
        scripted_fn=generate_scripted_reply,
    )


def answer_with_meta(
    employee_id: str,
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    data_dir: str | Path = "data/generated",
    session_id: str = "default",
) -> Dict[str, Any]:
    """Answer an investigator's question with consistency check and Office thought metadata."""
    world = get_world(data_dir=data_dir, session_id=session_id)
    agent = world.get_agent(employee_id)
    t0 = time.perf_counter()
    result = agent.respond_with_meta(
        question=question,
        history=history,
        llm_fn=gated_llm_reply,
        scripted_fn=generate_scripted_reply,
    )
    if session_id == "CASE-MYSTERY":
        intent, conf = classify_intent(question)
        result.setdefault("intent", intent)
        result.setdefault("intent_conf", round(conf, 3))
        get_store().log_transcript(
            session_id, employee_id, question, str(result.get("answer", "")), str(result.get("mood", "")), str(result.get("source", "")),
            str(result.get("intent", "")), float(result.get("intent_conf", 0.0) or 0.0), (time.perf_counter() - t0) * 1000,
            int(result.get("pressure", 0) or 0), bool(getattr(agent, "caught", False)),
        )
    return result


__all__ = [
    "answer",
    "answer_with_meta",
    "build_persona_prompt",
    "evaluate_answer_consistency",
    "explain_email",
    "get_agent_profile",
    "get_office_thoughts",
    "run_inter_agent_chatter",
]
