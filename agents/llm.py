"""LLM provider layer for AI suspect interrogation.

Supports Anthropic (``ANTHROPIC_API_KEY``) and OpenAI (``OPENAI_API_KEY``)
with a 15-second timeout, one retry, and a 6-turn history window.
"""

from __future__ import annotations

import os
from typing import Dict, List, Optional, Tuple

from dotenv import load_dotenv

load_dotenv()

DEFAULT_ANTHROPIC_MODEL = "claude-3-5-haiku-latest"
DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
TIMEOUT_SECONDS = 15.0
MAX_RETRIES = 1
MAX_HISTORY_TURNS = 6
VALID_MOODS = {"calm", "nervous", "angry", "cooperative"}


def _trim_history(history: Optional[List[Dict[str, str]]]) -> List[Dict[str, str]]:
    """Convert investigator/suspect turns into API messages, keeping last 6 turns."""
    if not history:
        return []
    recent = history[-MAX_HISTORY_TURNS:]
    messages: List[Dict[str, str]] = []
    for turn in recent:
        role = turn.get("role", "").strip().lower()
        text = str(turn.get("text", "")).strip()
        if not text:
            continue
        mapped = "assistant" if role in {"suspect", "assistant"} else "user"
        messages.append({"role": mapped, "content": text})
    return messages


def _parse_mood_and_answer(raw_text: str, default_mood: str = "calm") -> Tuple[str, str]:
    """Extract optional ``MOOD: <mood>`` prefix from model output."""
    text = raw_text.strip()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if lines and lines[0].upper().startswith("MOOD:"):
        candidate = lines[0].split(":", 1)[1].strip().lower()
        mood = candidate if candidate in VALID_MOODS else default_mood
        body = " ".join(lines[1:]).strip()
        return body or "I don't recall.", mood
    return text or "I don't recall.", default_mood


def _call_anthropic(system_prompt: str, messages: List[Dict[str, str]], api_key: str) -> str:
    import anthropic

    model = os.environ.get("LLM_MODEL") or DEFAULT_ANTHROPIC_MODEL
    client = anthropic.Anthropic(api_key=api_key, timeout=TIMEOUT_SECONDS, max_retries=MAX_RETRIES)
    resp = client.messages.create(
        model=model,
        max_tokens=160,
        system=system_prompt,
        messages=messages,
    )
    parts = [getattr(block, "text", "") for block in resp.content]
    return "\n".join(p for p in parts if p).strip()


def _call_openai(system_prompt: str, messages: List[Dict[str, str]], api_key: str) -> str:
    import openai

    model = os.environ.get("LLM_MODEL") or DEFAULT_OPENAI_MODEL
    client = openai.OpenAI(api_key=api_key, timeout=TIMEOUT_SECONDS, max_retries=MAX_RETRIES)
    full_messages = [{"role": "system", "content": system_prompt}, *messages]
    resp = client.chat.completions.create(
        model=model,
        max_tokens=160,
        messages=full_messages,
    )
    return (resp.choices[0].message.content or "").strip()


def generate_llm_reply(
    system_prompt: str,
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    default_mood: str = "calm",
) -> Optional[Tuple[str, str]]:
    """Call Anthropic or OpenAI if a key is configured; return ``(answer, mood)`` or ``None``."""
    anthropic_key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not anthropic_key and not openai_key:
        return None

    messages = _trim_history(history)
    messages.append({"role": "user", "content": question.strip()})

    try:
        if anthropic_key:
            raw = _call_anthropic(system_prompt, messages, anthropic_key)
        else:
            raw = _call_openai(system_prompt, messages, openai_key)
    except Exception:
        return None

    if not raw:
        return None
    return _parse_mood_and_answer(raw, default_mood=default_mood)
