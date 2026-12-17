"""Deterministic scripted fallback for offline suspect interrogation."""

from __future__ import annotations

import re
from typing import Dict, List, Optional, Tuple

from agents.logs import EmployeeEvent

_GENERIC_TOPICS = (
    "usb",
    "email",
    "mail",
    "print",
    "printer",
    "login",
    "network",
    "paperplex",
    "download",
    "confidential",
    "file",
    "2 am",
    "02:",
    "why",
)


def _question_matches_events(question: str, events: List[EmployeeEvent]) -> List[EmployeeEvent]:
    """Return employee events whose details or source keywords match ``question``."""
    q = question.lower()
    tokens = set(re.findall(r"[a-z0-9_.:/@-]{3,}", q))
    matches: List[EmployeeEvent] = []

    for ev in events:
        if ev.source.replace("_", " ") in q or ev.source in q:
            matches.append(ev)
            continue
        if any(kw and (kw in q or kw in tokens) for kw in ev.keywords):
            matches.append(ev)
            continue
        # Time matching like "2 am" -> "02:"
        if ("2 am" in q or "2am" in q) and ev.time.startswith("02:"):
            matches.append(ev)
            continue
    return matches


def _count_prior_detail_hits(history: Optional[List[Dict[str, str]]], events: List[EmployeeEvent]) -> int:
    """Count how many prior investigator turns in ``history`` matched a real log event."""
    if not history:
        return 0
    hits = 0
    for turn in history:
        if turn.get("role", "").strip().lower() in {"investigator", "user"}:
            if _question_matches_events(str(turn.get("text", "")), events):
                hits += 1
    return hits


def _short_event(ev: EmployeeEvent) -> str:
    return f"{ev.date} at {ev.time} ({ev.description})"


def generate_scripted_reply(
    *,
    name: str,
    stance: str,
    question: str,
    history: Optional[List[Dict[str, str]]],
    events: List[EmployeeEvent],
) -> Tuple[str, str]:
    """Return ``(answer, mood)`` using stance templates and real log matching."""
    q = question.lower()
    matched = _question_matches_events(question, events)
    prior_hits = _count_prior_detail_hits(history, events)
    has_topic = any(tok in q for tok in _GENERIC_TOPICS)
    asking_why = "why" in q or "reason" in q or "motive" in q

    if stance == "guilty_evasive":
        if prior_hits >= 2 and matched:
            ev = matched[0]
            return (
                f"Fine, you have the logs—yes, on {ev.date} at {ev.time} I did {ev.description}. "
                "I panicked about my future here and made a terrible call.",
                "nervous",
            )
        if matched:
            ev = matched[0]
            return (
                f"Whoa, slow down—look, if the log says {ev.date} at {ev.time}, "
                f"maybe I touched {ev.source.replace('_', ' ')} for a quick check, okay? That doesn't prove anything.",
                "nervous",
            )
        if asking_why:
            return (
                "Why? Look, I'm just trying to hit my numbers and move on. "
                "Ask me something specific if you think I did something.",
                "nervous",
            )
        if has_topic:
            return (
                f"Look, I'm {name}, I juggle a lot of client work, but I don't recall doing anything shady like that. "
                "You'd have to show me an exact file or timestamp.",
                "calm",
            )
        return "I don't recall anything like that—honestly, you're barking up the wrong tree.", "calm"

    if stance == "guilty_excuse":
        if prior_hits >= 2 and matched:
            ev = matched[0]
            return (
                f"Okay, my excuse doesn't line up with {ev.date} at {ev.time} ({ev.description}). "
                "I shouldn't have done it, and I'm sorry.",
                "nervous",
            )
        if matched:
            ev = matched[0]
            return (
                f"That {ev.source.replace('_', ' ')} on {ev.date} at {ev.time} was just me prepping a backup "
                "because the network felt slow—nothing malicious.",
                "calm",
            )
        return (
            "Everything I did was routine sales prep—sometimes I work odd hours to stay ahead of deadlines.",
            "calm",
        )

    if stance == "innocent_defensive":
        if matched:
            ev = matched[0]
            return (
                f"Yes, { _short_event(ev) } was my account, and it's embarrassing to admit I wasn't careful, "
                "but I never leaked anything to PaperPlex!",
                "angry",
            )
        if asking_why or "paperplex" in q:
            return (
                "Why are you questioning me?! I've worked hard for Dunder Mifflin and I'd never help PaperPlex.",
                "angry",
            )
        return "I don't recall that, and I don't appreciate being treated like a suspect without a real log.", "angry"

    # Default: innocent_cooperative
    if matched:
        ev = matched[0]
        return (
            f"Sure, I remember that: on {ev.date} at {ev.time} I did {ev.description}. "
            "Happy to walk you through my normal work anytime.",
            "cooperative",
        )
    if events:
        ev = events[0]
        return (
            f"I want to help however I can. My normal work includes things like {ev.date} ({ev.description}), "
            "though I don't recall the exact detail you mentioned.",
            "cooperative",
        )
    return "I'm happy to cooperate, though I don't recall any activity matching that.", "cooperative"
