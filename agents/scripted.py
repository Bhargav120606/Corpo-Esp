"""Deterministic scripted fallback for offline suspect interrogation."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

from agents.fastreply import concealing_reply, cover_up_reply, improvise
from agents.logs import EmployeeEvent
from agents.persona_kb import get_persona

MAX_REPLY_WORDS = 60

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
    "phish",
    "helpdesk",
    "click",
    "report",
    "password",
    "impersonat",
    "ceo",
    "fraud",
)

_PHISHING_TOPICS = (
    "phish",
    "helpdesk",
    "password",
    "click",
    "link",
    "report",
    "impersonat",
    "ceo",
    "fraud",
    "fake it",
    "spoof",
    "bid email",
    "dundermifflin-helpdesk",
    "dundermifflin-corp",
)

_QUIRK_ASIDES: tuple[tuple[str, str], ...] = (
    ("buddy", "Look, buddy, we're all family here."),
    ("schrute farms", "Security discipline is no joke around here."),
    ("counter-intelligence", "Security discipline is no joke around here."),
    ("imaginary camera", "Just another normal day at the office."),
    ("footnote", "Let's keep the figures exact."),
    ("cats", "I have zero patience for sloppy records."),
    ("chili", "Sorry, got distracted thinking about lunch."),
    ("exit-interview", "I just try to follow the exit forms properly."),
    ("spreadsheets over", "Check the manifests; numbers don't lie."),
    ("manifests", "Check the manifests; numbers don't lie."),
    ("glances at his phone", "Look, I'm juggling calls here."),
    ("coffee", "Can I grab you a coffee?"),
    ("security jargon", "Check the actual system logs, not rumors."),
    ("backup sizes", "The backup schedule says it all."),
)


def _clamp_words(text: str, max_words: int = MAX_REPLY_WORDS) -> str:
    """Ensure ``text`` never exceeds ``max_words`` words."""
    words = text.split()
    if len(words) <= max_words:
        return text
    trimmed = " ".join(words[:max_words]).rstrip(",;:")
    if not trimmed.endswith((".", "!", "?")):
        trimmed += "."
    return trimmed


def _quirk_aside(office_quirk: str) -> str:
    """Derive a concise in-character flavor line from ``office_quirk``."""
    q = office_quirk.strip().lower()
    if not q:
        return ""
    for cue, aside in _QUIRK_ASIDES:
        if cue in q:
            return aside
    return ""


def _with_quirk(base: str, office_quirk: str) -> str:
    """Append subtle quirk flavor while keeping the response within ``MAX_REPLY_WORDS``."""
    aside = _quirk_aside(office_quirk)
    if not aside:
        return _clamp_words(base)
    combined = f"{base} {aside}"
    if len(combined.split()) <= MAX_REPLY_WORDS:
        return combined
    return _clamp_words(base)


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


_STOP_WORDS = {
    "what", "where", "when", "why", "who", "how", "is", "are", "was", "were",
    "did", "do", "does", "you", "your", "yours", "me", "my", "the", "a", "an",
    "about", "that", "this", "with", "from", "for", "and", "or", "in", "on",
    "at", "to", "of", "it", "tell", "say", "know", "really", "actually", "hey",
}


def _extract_question_topic(question: str) -> str:
    """Pull 1 to 3 meaningful words from ``question`` so suspects can bluff around it."""
    words = [w for w in re.findall(r"[a-zA-Z0-9_-]{2,}", question.lower()) if w not in _STOP_WORDS]
    if not words:
        return "all this office talk"
    return " ".join(words[:3])


def _alibi(events: List[EmployeeEvent]) -> str:
    """A confident cover story that the suspect's own log contradicts, so it can be caught."""
    def hour(ev: EmployeeEvent) -> int:
        try:
            return int(str(ev.time).split(":")[0])
        except ValueError:
            return 12
    if any(hour(ev) < 6 or hour(ev) >= 22 for ev in events):
        return "I was home asleep by eleven that night, my phone was even off"
    return "I was out on a client call most of that day, nowhere near my desk"


def scripted_confession(name: str, stance: str, admitted_facts: List[str]) -> str:
    """The culprit breaks: they own up to the log details Michael showed them, with their reason."""
    facts = "; and ".join(f"on {fact}" for fact in admitted_facts[:2]) or "what the logs show"
    reason = (
        "I panicked about my future here and made a terrible call."
        if stance == "guilty_evasive"
        else "I told myself it was a backup. It wasn't. I'm sorry."
    )
    return _clamp_words(f"Okay, okay. You got me, Michael. It was me: {facts}. {reason}")


def _short_event(ev: EmployeeEvent) -> str:
    return f"{ev.date} at {ev.time} ({ev.description})"


def generate_scripted_reply(
    *,
    name: str,
    stance: str,
    question: str,
    history: Optional[List[Dict[str, str]]],
    events: List[EmployeeEvent],
    office_quirk: str = "",
    mission: str = "",
    pressure: int = 0,
    heard_rumors: Optional[List[str]] = None,
    phishing_role: str = "",
    phishing_context: Optional[Dict[str, Any]] = None,
    employee_id: str = "",
    turns_seen: int = 0,
    mystery_mode: bool = False,
) -> Tuple[str, str]:
    """Return ``(answer, mood)`` using stance templates, log matching, and office quirks."""
    _ = (mission, heard_rumors, phishing_context)
    has_persona = get_persona(employee_id) is not None
    fx = has_persona and mystery_mode  # legacy story cases keep their original guilty scripts
    q = question.lower()
    topic_hint = _extract_question_topic(question)
    matched = _question_matches_events(question, events)
    prior_hits = _count_prior_detail_hits(history, events)
    has_topic = any(tok in q for tok in _GENERIC_TOPICS)
    asking_why = "why" in q or "reason" in q or "motive" in q
    asking_phishing = any(tok in q for tok in _PHISHING_TOPICS) or ("email" in q and bool(phishing_role) and not mystery_mode)
    asking_identity = any(
        phrase in q
        for phrase in ("your name", "who are you", "who am i talking", "whats your name", "what's your name", "ur name")
    )

    if asking_identity and not matched:
        if stance == "guilty_evasive":
            return (
                _with_quirk(
                    f"I'm {name}, obviously. Wait, why are you checking my badge again? Ask something specific.",
                    office_quirk,
                ),
                "nervous",
            )
        if stance == "guilty_excuse":
            return (
                _with_quirk(
                    f"I'm {name}, in Finance. Just trying to wrap up my spreadsheets without drama.",
                    office_quirk,
                ),
                "calm",
            )
        if stance == "innocent_defensive":
            return (
                _with_quirk(
                    f"You know who I am, Michael, I'm {name}. Why are you giving me the third degree?",
                    office_quirk,
                ),
                "angry",
            )
        return (
            _with_quirk(
                f"I'm {name}, Michael. Always ready to help the Scranton investigation.",
                office_quirk,
            ),
            "cooperative",
        )

    if asking_phishing and phishing_role:
        if phishing_role in {"primary_clicker", "meera_clicker"}:
            return (
                _clamp_words(
                    "I am really embarrassed about it. That email looked just like IT Support saying my password "
                    "expired today, so I clicked the link before checking the domain. I never sent anyone our data."
                ),
                "nervous",
            )
        if phishing_role == "second_clicker":
            return (
                _clamp_words(
                    "Look, I feel awful about clicking it, okay? The link text said dundermifflin.example and "
                    "claimed my password was expiring, so I clicked fast during morning emails."
                ),
                "nervous",
            )
        if phishing_role == "reporter":
            return (
                _clamp_words(
                    "I spotted the weird sender domain right away and did not touch the link or send any files. "
                    "Honestly, I am pretty proud I reported it to IT immediately."
                ),
                "cooperative",
            )
        if phishing_role == "ceo_impersonated":
            return (
                _clamp_words(
                    "Wait, someone pretended to be me asking Finance for the Scranton bid? I never sent that email, "
                    "buddy! Why would anyone fake my name like that? That is messed up."
                ),
                "cooperative",
            )

    if mystery_mode and has_persona and stance in ("guilty_evasive", "guilty_excuse") and not (matched and prior_hits >= 2):
        if matched:
            ev = matched[0]
            return (
                _with_quirk(
                    f"Whoa, slow down, look, if the log says {ev.date} at {ev.time}, "
                    f"maybe I touched {ev.source.replace('_', ' ')} for a quick check, okay? That doesn't prove anything.",
                    "",
                ),
                "nervous",
            )
        return _clamp_words(cover_up_reply(question, employee_id, name, _alibi(events), pressure, turns_seen, events)), "nervous"

    if stance == "innocent_concealing":
        if matched:
            ev = matched[0]
            return (
                _clamp_words(
                    f"Yes, that was me on {ev.date} at {ev.time} ({ev.description}). Routine work, "
                    "nothing to do with PaperPlex. Why are you looking so hard at me?"
                ),
                "nervous",
            )
        text, mood, _revealed = concealing_reply(question, employee_id, pressure, events, turns_seen)
        return _clamp_words(text), mood

    if stance == "guilty_evasive":
        if prior_hits >= 2 and matched:
            ev = matched[0]
            return (
                _clamp_words(
                    f"Fine, you have the logs, yes, on {ev.date} at {ev.time} I did {ev.description}. "
                    "I panicked about my future here and made a terrible call."
                ),
                "nervous",
            )
        if matched:
            ev = matched[0]
            return (
                _with_quirk(
                    f"Whoa, slow down, look, if the log says {ev.date} at {ev.time}, "
                    f"maybe I touched {ev.source.replace('_', ' ')} for a quick check, okay? That doesn't prove anything.",
                    office_quirk,
                ),
                "nervous",
            )
        if asking_why:
            if fx:
                return _clamp_words(f"{improvise(question, employee_id, name, events)} Ask me something specific instead of guessing."), "nervous"
            return (
                _with_quirk(
                    "Why? Look, I'm just trying to hit my numbers and move on, okay? "
                    "Ask me something specific instead of guessing.",
                    office_quirk,
                ),
                "nervous",
            )
        if fx and not has_topic:
            return _clamp_words(cover_up_reply(question, employee_id, name, _alibi(events), pressure, turns_seen)), "calm"
        if has_topic:
            if fx and pressure >= 25:
                return _clamp_words(cover_up_reply(question, employee_id, name, _alibi(events), pressure, turns_seen)), "nervous"
            return (
                _with_quirk(
                    f"Whoa, why are you checking my desk logs? Look, I'm {name}, and {_alibi(events)}. "
                    "Ask anyone.",
                    office_quirk,
                ),
                "calm",
            )
        return (
            _with_quirk(
                f"Wait, {topic_hint}? Nothing shady there. Honestly, {_alibi(events)}.",
                office_quirk,
            ),
            "calm",
        )

    if stance == "guilty_excuse":
        if prior_hits >= 2 and matched:
            ev = matched[0]
            return (
                _clamp_words(
                    f"Okay, my excuse doesn't line up with {ev.date} at {ev.time} ({ev.description}). "
                    "I shouldn't have done it, and I'm sorry."
                ),
                "nervous",
            )
        if matched:
            ev = matched[0]
            return (
                _with_quirk(
                    f"That {ev.source.replace('_', ' ')} on {ev.date} at {ev.time} was just me prepping a backup "
                    "because the network felt slow, nothing malicious.",
                    office_quirk,
                ),
                "calm",
            )
        if fx:
            return _clamp_words(cover_up_reply(question, employee_id, name, _alibi(events), pressure, turns_seen)), "calm"
        return (
            _with_quirk(
                f"About {topic_hint}, nothing to hide there. {_alibi(events).capitalize()}, so it can't have been me.",
                office_quirk,
            ),
            "calm",
        )

    if stance == "innocent_defensive":
        if matched:
            ev = matched[0]
            return (
                _with_quirk(
                    f"Yes, {_short_event(ev)} was my account, and it's embarrassing to admit I wasn't careful, "
                    "but I never leaked anything to PaperPlex!",
                    office_quirk,
                ),
                "angry",
            )
        if asking_why or "paperplex" in q:
            return (
                _with_quirk(
                    "Why are you questioning me?! I've worked hard for Dunder Mifflin and I'd never help PaperPlex.",
                    office_quirk,
                ),
                "angry",
            )
        if has_persona:
            return _clamp_words(f"Why bring up {topic_hint}?! {improvise(question, employee_id, name, events)} Check an actual log before blaming me."), "angry"
        return (
            _with_quirk(
                f"Why bring up {topic_hint}?! Look, I run a tight ship here, check an actual system log before blaming me.",
                office_quirk,
            ),
            "angry",
        )

    # Default: innocent_cooperative
    if matched:
        ev = matched[0]
        return (
            _with_quirk(
                f"Sure, I remember that: on {ev.date} at {ev.time} I did {ev.description}. "
                "Happy to walk you through my normal work anytime.",
                office_quirk,
            ),
            "cooperative",
        )
    if has_persona:
        return _clamp_words(improvise(question, employee_id, name, events)), "cooperative"
    if events:
        ev = events[0]
        return (
            _with_quirk(
                f"About {topic_hint}, I was just handling normal work like {ev.date} ({ev.description}). "
                "Everything on my end is straight in the logs.",
                office_quirk,
            ),
            "cooperative",
        )
    return (
        _with_quirk(
            f"Regarding {topic_hint}, I was just at my desk in Scranton handling normal branch work.",
            office_quirk,
        ),
        "cooperative",
    )
