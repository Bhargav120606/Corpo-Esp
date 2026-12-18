"""AI-written security note from the Harlow branch, shown after the player decodes the coded reply (Checkpoint 3).

The game picks a real-life cybersecurity topic and sends its facts here. If an AI model is configured (see ``agents.llm``)
it writes a short note around those facts. The answer is only used when it passes the same checks the browser applies.
With no model, or on any problem, ``text`` is ``None`` and the browser shows its built-in library note instead.
"""

from __future__ import annotations

import re
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from typing import Any, Dict, List, Optional

from agents import llm

BUDGET_SECONDS = 8.0
_POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix="branch-reply")
_LINK = re.compile(r"https?://|www\.", re.I)

SYSTEM_PROMPT = (
    "You are the IT security officer at the Harlow branch of Dunder Mifflin Paper Company, writing a short message to a "
    "colleague at the Scranton office who has just decoded an access code you sent. Be warm, plain and accurate. "
    "Write 3 to 5 sentences. Confirm the access code exactly as given, then teach ONE real-life cybersecurity lesson "
    "using only the facts supplied. Do not include links, email addresses, passwords or invented statistics."
)


def _clean(value: Any, limit: int) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


def acceptable(text: Optional[str], code: str) -> bool:
    t = (text or "").strip()
    return 60 <= len(t) <= 900 and code in t and not _LINK.search(t)


def generate_branch_note(code: str, topic: str, facts: List[str]) -> Dict[str, Optional[str]]:
    """``{"text", "source"}``: source is ``ai`` when a model wrote it, else ``library`` with ``text`` None."""
    code = re.sub(r"[^A-Z]", "", str(code).upper())[:8]
    topic = _clean(topic, 80)
    points = [_clean(f, 200) for f in (facts or [])[:6] if _clean(f, 200)]
    if len(code) != 4 or not topic or not points:
        return {"text": None, "source": "library"}
    question = f"Access code: {code}\nLesson: {topic}\nFacts you may use:\n" + "\n".join(f"- {p}" for p in points)
    future = _POOL.submit(llm.generate_llm_reply, SYSTEM_PROMPT, question, [], "calm")
    try:
        result = future.result(timeout=BUDGET_SECONDS)
    except (FutureTimeout, Exception):
        return {"text": None, "source": "library"}
    text = result[0].strip() if result else ""
    return {"text": text, "source": "ai"} if acceptable(text, code) else {"text": None, "source": "library"}
