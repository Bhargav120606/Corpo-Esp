"""Millisecond-latency knowledge-grounded reply engine (no model call).

When a character has no direct answer, it improvises from (a) the investigator's own words and
(b) facts the character genuinely knows from the persona knowledge base, the shared cutscene lore
and their own activity log. It never invents log filenames or timestamps.
"""

from __future__ import annotations

import re
from typing import Dict, List, Optional, Sequence, Tuple

from agents.dl.intent import route
from agents.mystery_mail import describe_mail_event, is_mail_question, own_mail_events
from agents.persona_kb import NAMES, WORLD_FACTS, Persona, get_persona

_STOP = {
    "what", "where", "when", "why", "who", "how", "is", "are", "was", "were", "did", "do", "does", "you",
    "your", "yours", "me", "my", "the", "a", "an", "about", "that", "this", "with", "from", "for", "and",
    "or", "in", "on", "at", "to", "of", "it", "tell", "say", "know", "really", "actually", "hey", "can",
    "could", "would", "have", "has", "had", "any", "some", "there", "they", "them", "then", "just", "been",
    "i", "we", "he", "she", "his", "her", "not", "please", "explain", "think", "ever", "also",
}

_INTRO_Q = ("your name", "who are you", "what's your name", "whats your name", "what do you do", "your job", "your role", "your department")

def _pick(seed_text: str, options: Sequence[str]) -> str:
    return options[sum(ord(c) for c in seed_text) % len(options)]


def mentioned_coworkers(question: str, self_id: str) -> List[str]:
    q = question.lower()
    found: List[str] = []
    for eid, full in NAMES.items():
        if eid in (self_id, "E001"):
            continue
        first = full.split()[0].lower()
        if full.lower() in q or re.search(rf"\b{re.escape(first)}\b", q):
            found.append(eid)
    return found


def _best_fact(question: str, persona: Persona) -> Tuple[int, str]:
    q = question.lower()
    best, line = 0, ""
    for kws, text in persona.facts:
        score = sum(1 for k in kws if k and k in q)
        if score > best:
            best, line = score, text
    return best, line


def _world_fact(question: str) -> str:
    q = question.lower()
    for kws, line in WORLD_FACTS:
        if any(k in q for k in kws):
            return line
    return ""


def known_fact(question: str, employee_id: str) -> Tuple[str, str]:
    """Return ``(kind, text)`` where kind is persona/world/role; always returns something usable."""
    persona = get_persona(employee_id)
    if persona is None:
        wf = _world_fact(question)
        return ("world", wf) if wf else ("role", "I handle my own work at the Scranton branch")
    score, line = _best_fact(question, persona)
    if score:
        return "persona", line
    wf = _world_fact(question)
    if wf:
        return "world", wf
    return "role", persona.role_line


_NERVOUS_TAGS = ("I'm a bit on edge today.", "Sorry, it's been a long week.", "Can we keep this short?", "This whole thing has everyone rattled.")
_GUESS_REASONS = (
    "They've been jumpy around the files lately.",
    "They know the pricing sheets better than most.",
    "Their schedule has looked strange this week.",
)
_BRIDGES = (
    "{topic}? That's outside my lane. {role}.",
    "Honestly, {topic} isn't something I follow. {role}.",
    "{topic}... I couldn't say much. {role}.",
    "I don't have much on {topic}, but {role_lc}.",
)
_WHERE_Q = ("where were you", "alibi", "what were you doing", "so late", "that night", "night of", "who were you with", "where was")
_GUESS_Q = ("who do you think", "who did it", "who leaked", "who is the spy", "who is the mole", "your guess", "suspect")
_NOISE = {"night", "think", "thing", "would", "like", "much", "know"}


def _cap(text: str) -> str:
    text = text.strip()
    return text[:1].upper() + text[1:] if text else text


def _dept_of(eid: str) -> str:
    try:
        n = int(eid[1:])
    except ValueError:
        return "the office"
    return ("Sales" if n <= 8 else "Finance" if n <= 14 else "IT" if n <= 20 else "HR" if n <= 24 else "Operations")


def nervous_tag(question: str) -> str:
    return _pick(question + "!", _NERVOUS_TAGS)


def truthful_alibi(events: Sequence) -> str:
    """An honest whereabouts line built only from the person's own real log lines."""
    best = None
    for ev in events:
        try:
            hour = int(str(ev.time).split(":")[0])
        except ValueError:
            continue
        if 6 <= hour < 23 and (best is None or (ev.date, ev.time) > (best.date, best.time)):
            best = ev
    if best is None:
        return "I was at my desk handling normal branch work that night"
    return f"I was still in the office around {best.time}, and my own log shows it ({best.description})"


def is_whereabouts(question: str) -> bool:
    q = question.lower()
    return any(p in q for p in _WHERE_Q)


def content_words(question: str, limit: int = 3) -> List[str]:
    words = [w for w in re.findall(r"[a-zA-Z0-9_'-]{3,}", question.lower()) if w not in _STOP and w not in _NOISE]
    return words[:limit]


def topic_phrase(question: str) -> str:
    words = content_words(question)
    return _cap(" ".join(words)) if words else "That"


_EVASIVE_MAIL = {
    "bluster": "My mail is my business, and none of it breaks any policy",
    "over_helpful": "Happy to help, but it was only routine follow-ups, nothing worth your time",
    "blame_shift": "It was ordinary correspondence, and others send far odder things than I do",
    "wounded_pride": "I can't believe my own inbox is being questioned after all I've done here",
    "ramble": "Mail, mail, I send so much of it, mostly follow-ups and small favours really",
    "procedural": "Everything I sent follows normal process, and I'd want that request in writing",
}


def _mail_lead(question: str) -> str:
    q = question.lower()
    noun = next((w for w in ("attachment", "zip", "outbox", "inbox", "forward", "message", "email", "note", "mail") if w in q), "mail")
    late = any(w in q for w in ("late", "night", "midnight"))
    return f"About that late {noun}: " if late else f"About the {noun}: "


def mail_line(question: str, employee_id: str, events: Sequence, evasive: bool) -> str:
    """Answer a question about the person's own mail from their real mail events, never invented ones."""
    lead = _mail_lead(question)
    body = _mail_body(question, employee_id, events, evasive)
    return lead + body[:1].lower() + body[1:]


def _mail_body(question: str, employee_id: str, events: Sequence, evasive: bool) -> str:
    persona = get_persona(employee_id)
    mails = own_mail_events(events)
    if evasive:
        return _EVASIVE_MAIL.get(persona.cover if persona else "", _EVASIVE_MAIL["procedural"])
    if not mails:
        return "I only send routine work mail, nothing I'd call unusual"
    q = question.lower()
    chosen = next((e for e in mails if any(k and k in q for k in e.keywords)), None)
    if chosen is None:
        chosen = max(mails, key=lambda e: (e.date, e.time))
    addr, subject, outbound = describe_mail_event(chosen)
    verb = "sent" if outbound else "got"
    prep = "to" if outbound else "from"
    return f'The one I remember is the mail I {verb} {prep} {addr or "a contact"} about "{subject or "work"}", {chosen.time} on {chosen.date}, ordinary stuff'


def improvise(question: str, employee_id: str, name: str = "", events: Sequence = (), alibi: str = "", evasive: bool = False) -> str:
    """Compose a short in-voice reply from the question's own words plus what the character knows."""
    persona = get_persona(employee_id)
    tic = persona.tic if persona else ""
    q = question.lower()

    def say(body: str) -> str:
        if not tic:
            return _cap(body)
        if tic.endswith(("!", "?", ".", "...", ":")):
            return f"{tic} {_cap(body)}"
        first = body.split(" ", 1)[0]
        if first in {"Our", "The", "A", "An", "That", "It", "My", "This", "We", "They", "Their"}:
            body = body[0].lower() + body[1:]
        return f"{tic} {body}"

    intent, _conf = route(question)       # neural intent router; "" means fall back to keyword rules
    if intent == "intro" or (not intent and any(p in q for p in _INTRO_Q)):
        who = name or (persona.name if persona else "me")
        role = persona.role_line if persona else "I work in Scranton"
        return say(f"I'm {who}. {_cap(role)}.")
    if intent == "whereabouts" or (not intent and is_whereabouts(question)):
        return say(f"{alibi or truthful_alibi(events)}.")
    if intent == "mail" or (not intent and is_mail_question(question)):
        return say(f"{mail_line(question, employee_id, events, evasive)}.")
    if any(p in q for p in ("how was your", "how are you", "how's it going", "hows it going", "how have you been")):
        role = persona.role_line if persona else "I handle my own work at the Scranton branch"
        return say(f"{_pick(question, ('busy, honestly', 'long, but fine', 'same as always, a lot of stock talk'))}. {_cap(role)}.")
    if (intent == "who_guess" or (not intent and any(p in q for p in _GUESS_Q))) and persona and persona.blame:
        tid = persona.blame[sum(ord(c) for c in question) % len(persona.blame)]
        first = NAMES[tid].split()[0]
        return say(f"if I had to guess, I'd look at {first}. {_pick(tid, _GUESS_REASONS)}")

    coworkers = mentioned_coworkers(question, employee_id)
    if coworkers and persona:
        target = coworkers[0]
        tname = NAMES[target].split()[0]
        for kws, text in persona.facts:
            if any(k == tname.lower() or k.startswith(tname.lower()) for k in kws):
                return say(f"{tname}? {text}.")
        return say(f"{tname} is over in {_dept_of(target)}. We say hello, but I couldn't tell you what's on their screen.")

    kind, fact = known_fact(question, employee_id)
    if kind in ("persona", "world"):
        return say(f"{fact}.")
    role = persona.role_line if persona else "I handle my own work at the Scranton branch"
    bridge = _pick(question, _BRIDGES).format(topic=topic_phrase(question), role=_cap(role), role_lc=role)
    return say(bridge)


def blame_line(persona: Persona, pressure: int) -> str:
    """A cover-up deflection that points at a plausible coworker (spy only)."""
    if not persona.blame:
        return ""
    idx = (pressure // 10) % len(persona.blame)
    target = NAMES.get(persona.blame[idx], persona.blame[idx])
    first = target.split()[0]
    lines = {
        "bluster": f"If you want a name, look at {first}, who was around that night",
        "over_helpful": f"I'm happy to help, and honestly, {first} acted strange around the files",
        "blame_shift": f"Why aren't you asking {first}? That's who I'd check",
        "wounded_pride": f"After all I've done here, you suspect me, when {first} is right there",
        "ramble": f"Which reminds me, {first} was hovering near the printer, you should ask",
        "procedural": f"The proper step is to pull {first}'s access records next",
    }
    return lines.get(persona.cover, lines["bluster"])


def concealing_reply(question: str, employee_id: str, pressure: int, events: Sequence = (), turns: int = 0) -> Tuple[str, str, bool]:
    """Innocent person hiding an unrelated secret: edgy, then admits that secret (never the leak).

    Returns ``(answer, mood, revealed)``.
    """
    persona = get_persona(employee_id)
    q = question.lower()
    if persona is None:
        return "Why does everyone keep poking at me? Ask me something about the actual leak.", "nervous", False
    touches = any(k and k in q for k in persona.secret_kw) or is_mail_question(question)
    if touches and pressure >= 35:
        return (
            f"Fine. {_cap(persona.secret_line)}. That's all it is, and I never gave PaperPlex anything.",
            "nervous",
            True,
        )
    if touches:
        return (
            f"{persona.tic} Why bring up {topic_phrase(question).lower()}? That's private, and it has nothing to do with the leak.".strip(),
            "nervous",
            False,
        )
    return blended_reply(question, employee_id, "", pressure, turns, events, guilty=False), "nervous", False


def blended_reply(question: str, employee_id: str, name: str, pressure: int, turns: int, events: Sequence, guilty: bool, alibi: str = "") -> str:
    """Same tone for the spy and the red herrings: only log contradictions can tell them apart."""
    persona = get_persona(employee_id)
    base = improvise(question, employee_id, name, events, alibi=alibi if (guilty and is_whereabouts(question)) else "", evasive=guilty)
    parts = [base]
    if persona is not None and pressure >= 25 and turns >= 2 and not is_whereabouts(question):
        parts.append(blame_line(persona, pressure) + ".")
    elif not is_whereabouts(question):
        parts.append(nervous_tag(question))
    return " ".join(parts)


def cover_up_reply(question: str, employee_id: str, name: str, alibi: str, pressure: int, turns: int, events: Sequence = ()) -> str:
    return blended_reply(question, employee_id, name, pressure, turns, events, guilty=True, alibi=alibi)


def spy_motive(employee_id: str, fallback: str) -> str:
    persona = get_persona(employee_id)
    return persona.motive if persona and persona.motive != "n/a" else fallback


__all__: Sequence[str] = (
    "improvise", "known_fact", "cover_up_reply", "concealing_reply", "blame_line",
    "mentioned_coworkers", "topic_phrase", "content_words", "spy_motive",
)
