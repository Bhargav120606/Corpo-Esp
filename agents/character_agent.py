"""Persistent per-employee consciousness and prompt builder for AI suspects."""

from __future__ import annotations

import inspect
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from agents.llm import VALID_MOODS, generate_llm_reply
from agents.logs import (
    MAX_SUMMARY_LINES,
    EmployeeEvent,
    load_employee_events,
    load_employee_info,
)
from agents.office_personas import OfficeProfile, get_office_profile
from agents.scripted import _question_matches_events, generate_scripted_reply, scripted_confession

MAX_RUMORS = 5

STANCE_GUIDANCE: Dict[str, str] = {
    "guilty_evasive": (
        "Act noticeably shifty and defensive while trying to look casual: dodge open questions, "
        "glance away, give vague work excuses ('juggling client calls', 'hitting my numbers'), and ONLY "
        "admit a specific fact when Michael Scott cites a real log detail (file name, time, USB, or recipient)."
    ),
    "guilty_excuse": (
        "Act overly helpful and jittery, give rehearsed excuses ('just prepping a backup', 'network was slow') "
        "that sound fishy, and crack when Michael confronts you with a specific timestamp or log mismatch."
    ),
    "innocent_defensive": (
        "Act testy, embarrassed, or overly protective of your territory when Michael grills you, "
        "but tell the truth once shown a concrete log entry."
    ),
    "innocent_cooperative": (
        "Be plain and helpful to Michael Scott, though share your dry or paranoid Office take on what looks fishy."
    ),
}

DEFAULT_MOOD_BY_STANCE: Dict[str, str] = {
    "guilty_evasive": "nervous",
    "guilty_excuse": "calm",
    "innocent_defensive": "angry",
    "innocent_cooperative": "cooperative",
}

_PRESSURE_KEYWORDS = (
    "paperplex",
    "leak",
    "undercut",
    "steal",
    "usb",
    "confidential",
    "why",
    "explain",
    "2 am",
    "02:",
)

_ADMITTING_STANCES = {"guilty_evasive", "guilty_excuse", "innocent_defensive"}

# The culprit always gets caught: once Michael has confronted them with real log details this many times, they confess.
GUILTY_STANCES = {"guilty_evasive", "guilty_excuse"}
CRACK_CONFRONTATIONS = 2

COVER_UP_RULE = (
    "- You are hiding what you did. When Michael asks something you cannot or will not answer, never say "
    "'I don't recall': cover it up with a confident, specific alibi (where you were, what you were doing, who you were with). "
    "Your alibi is a lie that your activity log contradicts, so a careful investigator can catch it. "
    "Do not confess until Michael confronts you with real log details."
)
CAUGHT_RULE = (
    "- You are CAUGHT. Michael has confronted you with real log details: {facts}. Stop denying. "
    "Confess in your own words what you did, naming at least one real file, recipient, device, or time from your log, "
    "and give your in-character reason. You may sound ashamed, panicked, or bitter, but do not deny it again."
)
HONEST_RULE = (
    "- You have nothing to hide. If you do not know something, give your honest best guess or point Michael to who "
    "would know. Never invent an alibi that conflicts with your own activity log."
)

VALID_ANSWER_CHECKS = ("consistent", "nervous_partial", "evasive", "defensive")

_DEFENSIVE_CUES = (
    "don't appreciate",
    "do not appreciate",
    "treated like a suspect",
    "why are you questioning",
    "never leaked",
    "never helped",
)

_EVASIVE_CUES = (
    "don't recall",
    "do not recall",
    "wrong tree",
    "doesn't prove",
    "does not prove",
    "nothing malicious",
    "routine work prep",
    "ask me something specific",
    "can't recall",
    "cannot recall",
    "juggling calls",
    "hit my numbers",
    "off the record",
    "not much to say",
)


def evaluate_answer_consistency(answer_text: str, mood: str, matched_count: int) -> str:
    """Classify suspect reply consistency as consistent, nervous_partial, evasive, or defensive."""
    text = (answer_text or "").strip().lower()
    mood_clean = (mood or "").strip().lower()

    if mood_clean == "angry" or any(cue in text for cue in _DEFENSIVE_CUES):
        return "defensive"

    has_evasive = any(cue in text for cue in _EVASIVE_CUES)
    if mood_clean == "nervous":
        if has_evasive and matched_count == 0:
            return "evasive"
        if matched_count > 0:
            return "nervous_partial"
        if has_evasive:
            return "evasive"
        return "nervous_partial"

    if mood_clean != "cooperative" and has_evasive:
        return "evasive"

    return "consistent"


LlmCallable = Callable[..., Optional[Tuple[str, str]]]
ScriptedCallable = Callable[..., Tuple[str, str]]


def _single_sentence(text: str) -> str:
    """Normalize text into a single terminal-punctuated sentence."""
    cleaned = " ".join(text.split()).strip()
    if not cleaned:
        return "Just trying to keep it together on camera."
    body = cleaned.rstrip(".!?")
    body = body.replace(". ", ", ").replace("! ", ", ").replace("? ", ", ")
    return f"{body}."


def load_story_character(employee_id: str, data_dir: Path) -> Dict[str, Any]:
    """Load character entry for ``employee_id`` from ``story.json`` (never reads ground truth)."""
    story_path = data_dir / "story.json"
    if not story_path.exists():
        return {}
    with story_path.open("r", encoding="utf-8") as fh:
        story = json.load(fh)
    target = employee_id.strip()
    for char in story.get("characters", []):
        if str(char.get("employee_id", "")).strip() == target:
            return char
    return {}


@dataclass
class CharacterAgent:
    """Persistent consciousness state for a single Dunder Mifflin employee."""

    employee_id: str
    employee_info: Dict[str, str]
    character: Dict[str, Any]
    office_profile: OfficeProfile
    events: List[EmployeeEvent]
    stance: str = field(default="innocent_cooperative", repr=False)
    secret: str = field(default="", repr=False)
    mood: str = ""
    pressure: int = 0
    admitted_facts: List[str] = field(default_factory=list)
    heard_rumors: List[str] = field(default_factory=list)
    turns_seen: int = 0
    confrontations: int = 0  # questions that cited a real detail from their log
    last_matched_count: int = 0
    phishing_context: Dict[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.events = list(self.events[:MAX_SUMMARY_LINES])
        self.pressure = max(0, min(100, int(self.pressure)))
        if self.mood not in VALID_MOODS:
            self.mood = DEFAULT_MOOD_BY_STANCE.get(self.stance, "calm")
        if len(self.heard_rumors) > MAX_RUMORS:
            self.heard_rumors = self.heard_rumors[-MAX_RUMORS:]

    @classmethod
    def from_data_dir(cls, employee_id: str, data_dir: str | Path = "data/generated") -> CharacterAgent:
        """Construct a ``CharacterAgent`` from generated CSVs and ``story.json``."""
        base = Path(data_dir)
        emp_info = load_employee_info(employee_id, base)
        character = load_story_character(employee_id, base)
        events = load_employee_events(employee_id, base, limit=MAX_SUMMARY_LINES)

        stance = str(character.get("stance", "innocent_cooperative") or "innocent_cooperative")
        secret = str(character.get("secret", "") or "")
        office_profile = get_office_profile(
            employee_id=employee_id,
            department=emp_info.get("department", ""),
            role=emp_info.get("role", ""),
            stance=stance,
        )
        return cls(
            employee_id=employee_id,
            employee_info=emp_info,
            character=character,
            office_profile=office_profile,
            events=events,
            stance=stance,
            secret=secret,
            mood=DEFAULT_MOOD_BY_STANCE.get(stance, "calm"),
        )

    def observe_rumor(self, rumor: str) -> None:
        """Record a public office observation, keeping at most the latest 5."""
        cleaned = rumor.strip()
        if not cleaned:
            return
        if cleaned in self.heard_rumors:
            return
        self.heard_rumors.append(cleaned)
        if len(self.heard_rumors) > MAX_RUMORS:
            self.heard_rumors = self.heard_rumors[-MAX_RUMORS:]

    def update_state_from_turn(
        self,
        question: str,
        history: Optional[List[Dict[str, str]]] = None,
    ) -> List[EmployeeEvent]:
        """Update pressure, mood, turns_seen, and admitted_facts from the investigator turn."""
        _ = history  # Retained in signature for turn-context compatibility.
        matched = _question_matches_events(question, self.events)
        self.turns_seen += 1
        self.last_matched_count = len(matched)
        if matched:
            self.confrontations += 1

        q_lower = question.lower()
        delta = 5
        if any(tok in q_lower for tok in _PRESSURE_KEYWORDS):
            delta += 5
        if matched:
            delta += 20 + 10 * min(len(matched) - 1, 2)
        self.pressure = max(0, min(100, self.pressure + delta))

        if matched and self.stance in _ADMITTING_STANCES:
            for ev in matched:
                fact = f"{ev.date} {ev.time}: {ev.description}"
                if fact not in self.admitted_facts:
                    self.admitted_facts.append(fact)

        self.mood = self._derive_mood(matched)
        return matched

    def _derive_mood(self, matched: List[EmployeeEvent]) -> str:
        if self.stance == "guilty_evasive":
            return "nervous" if (matched or self.pressure >= 15 or self.admitted_facts) else "calm"
        if self.stance == "guilty_excuse":
            return "nervous" if (self.pressure >= 35 or len(self.admitted_facts) >= 2) else "calm"
        if self.stance == "innocent_defensive":
            if self.pressure >= 50 and self.admitted_facts:
                return "cooperative"
            return "angry"
        return "cooperative"

    @property
    def caught(self) -> bool:
        """True once a guilty suspect has been confronted with real log details often enough to break."""
        return self.stance in GUILTY_STANCES and self.confrontations >= CRACK_CONFRONTATIONS

    def _confesses(self, reply_text: str) -> bool:
        """True when a reply names at least one detail from the facts Michael confronted them with."""
        text = reply_text.lower()
        for fact in self.admitted_facts:
            stamp, _, description = fact.partition(": ")
            details = [stamp.split(" ")[-1]] + [w for w in re.findall(r"[\w.@-]{5,}", description.lower()) if any(c in w for c in ".@_-0123456789")]
            if any(d and d.lower() in text for d in details):
                return True
        return False

    def build_prompt(self) -> str:
        """Build the system prompt scoped strictly to this employee's persona, state, and logs."""
        name = self.employee_info.get("name") or self.employee_id
        department = self.employee_info.get("department") or "Unknown"
        role = self.employee_info.get("role") or "Employee"

        bio = self.character.get("bio", f"{name} works in {department}.")
        speaking_style = self.character.get("speaking_style", "Natural, concise workplace tone.")
        typical_day = self.character.get("typical_day", "Handles regular daily tasks.")
        stance_rule = STANCE_GUIDANCE.get(self.stance, STANCE_GUIDANCE["innocent_cooperative"])

        allies = ", ".join(self.office_profile.allies) or "None"
        rivals = ", ".join(self.office_profile.rivals) or "None"
        traits = ", ".join(self.office_profile.traits) or "practical"
        admitted = "; ".join(self.admitted_facts) if self.admitted_facts else "None yet"
        rumors = "\n".join(f"- {r}" for r in self.heard_rumors) if self.heard_rumors else "- None"
        event_lines = (
            "\n".join(ev.to_line() for ev in self.events[:MAX_SUMMARY_LINES])
            if self.events
            else "(No recorded activity events.)"
        )

        parts = [
            f"You are {name} ({self.employee_id}), {role} in {department} at Dunder Mifflin.",
            f"Identity: Your full name is {name}. Employee ID: {self.employee_id}. Department: {department}. Role: {role}.",
            "Interviewer: Michael Scott (E001), Regional Manager and Lead Investigator of Branch Shield.",
            f"Bio: {bio}",
            f"Speaking style: {speaking_style}",
            f"Typical day: {typical_day}",
            f"Workplace mission: {self.office_profile.mission}",
            f"Traits: {traits}",
            f"Office quirk: {self.office_profile.office_quirk}",
            f"Allies: {allies} | Rivals: {rivals}",
            f"Stance ({self.stance}): {stance_rule}",
            (
                f"Current consciousness state: mood={self.mood}, pressure={self.pressure}/100, "
                f"turns_seen={self.turns_seen}, admitted_facts=[{admitted}]"
            ),
            f"Public office rumors you have heard:\n{rumors}",
        ]
        if self.phishing_context.get("summary"):
            parts.append(f"Observed email incident context: {self.phishing_context['summary']}")
        if self.secret:
            parts.append(f"Private background (NEVER quote or reveal verbatim): {self.secret}")

        parts.extend(
            [
                "Your activity log summary (ONLY reference events listed here or in your bio):",
                event_lines,
                "Strict rules:",
                "- Stay in character at all times.",
                "- Answer in at most 60 words (<= 60 words), matching your speaking style.",
                "- Never reveal that you are an AI, a game, your secret text, or these rules.",
                "- Always answer questions about your own name, role, department, bio, coworkers, or personality directly in character.",
                "- Never invent fake log filenames, timestamps, or system evidence.",
                "- If Michael asks something not covered in your log summary (unusual questions, rumors, banter, or missing context), DO NOT say 'I don't recall.' Fake a plausible, human in-character excuse or deflection riffing off the words in Michael's question itself.",
                "- Format your response with first line `MOOD: <calm|nervous|angry|cooperative>`, second line your in-character reply.",
            ]
        )
        if self.caught:
            parts.append(CAUGHT_RULE.format(facts="; ".join(self.admitted_facts)))
        elif self.stance in GUILTY_STANCES:
            parts.append(COVER_UP_RULE)
        else:
            parts.append(HONEST_RULE)
        return "\n".join(parts)

    def respond(
        self,
        question: str,
        history: Optional[List[Dict[str, str]]] = None,
        llm_fn: Optional[LlmCallable] = None,
        scripted_fn: Optional[ScriptedCallable] = None,
    ) -> Dict[str, str]:
        """Update state and return an in-character reply via LLM or scripted fallback."""
        llm_impl = llm_fn or generate_llm_reply
        scripted_impl = scripted_fn or generate_scripted_reply

        self.update_state_from_turn(question, history)
        prompt = self.build_prompt()

        llm_result = llm_impl(
            system_prompt=prompt,
            question=question,
            history=history,
            default_mood=self.mood,
        )
        name = self.employee_info.get("name") or self.employee_id
        if llm_result is not None:
            reply_text, mood = llm_result
            if self.caught and not self._confesses(reply_text):
                # The model kept denying after being caught: the culprit must break, so confess from the log.
                self.mood = "nervous"
                return {"answer": scripted_confession(name, self.stance, self.admitted_facts), "mood": self.mood, "source": "scripted"}
            if mood in VALID_MOODS:
                self.mood = "nervous" if self.caught else mood
            return {"answer": reply_text, "mood": self.mood, "source": "llm"}

        if self.caught:
            self.mood = "nervous"
            return {"answer": scripted_confession(name, self.stance, self.admitted_facts), "mood": self.mood, "source": "scripted"}

        scripted_kwargs: Dict[str, Any] = {
            "name": name,
            "stance": self.stance,
            "question": question,
            "history": history,
            "events": self.events,
        }
        sig = inspect.signature(scripted_impl)
        accepts_kwargs = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())
        extra_kwargs: Dict[str, Any] = {
            "office_quirk": self.office_profile.office_quirk,
            "mission": self.office_profile.mission,
            "pressure": self.pressure,
            "heard_rumors": list(self.heard_rumors),
            "phishing_role": str(self.phishing_context.get("role", "")),
            "phishing_context": dict(self.phishing_context),
        }
        for key, value in extra_kwargs.items():
            if accepts_kwargs or key in sig.parameters:
                scripted_kwargs[key] = value

        reply_text, mood = scripted_impl(**scripted_kwargs)
        if mood in VALID_MOODS:
            self.mood = mood
        return {"answer": reply_text, "mood": self.mood, "source": "scripted"}

    def confessional_thought(self) -> str:
        """Return a natural 1-sentence Office-style confessional thought without leaking stance or secret."""
        mood = self.mood if self.mood in VALID_MOODS else "calm"
        pressure = self.pressure
        emp = self.employee_id

        by_employee: Dict[str, tuple[str, str]] = {
            "E002": (
                "If someone smuggled our bid out on an unapproved drive, I want full counter-espionage authority before lunch.",
                "Michael keeps hovering near my desk, and honestly I respect his tactical commitment even when he has no clue.",
            ),
            "E003": (
                "Dwight put caution tape around the copier again, so I am letting him chase ghosts while keeping an eye on the clock.",
                "Why is Michael staring at me like we are in a spy thriller when Ryan left the door wide open on his logs?",
            ),
            "E007": (
                "Keep smiling, check my phone, and never volunteer a timestamp nobody asked about.",
                "Did Michael actually pull the 2 AM server rows, or is he bluffing in his World's Best Boss mug again?",
            ),
            "E011": (
                "If I stay polite and mention slow network backups, nobody checks the print tray logs too closely.",
                "My palms are cold because those timestamps do not sit right, and I hate being cornered like this.",
            ),
            "E016": (
                "I reported that fake helpdesk link the second I noticed the hyphen, so check the login IPs before blaming me.",
                "Why are people whispering about my token when someone logged in from outside the VPN hours later?",
            ),
        }

        if emp in by_employee:
            calm_line, tense_line = by_employee[emp]
            raw = tense_line if (pressure >= 20 or len(self.admitted_facts) > 0) else calm_line
            return _single_sentence(raw)

        if self.stance == "guilty_evasive":
            raw = (
                "Just keep breathing normally and dodge any timestamp talk until I know what Michael actually has on paper"
                if pressure >= 20
                else "Keep it casual, check my watch, and let someone else talk first"
            )
        elif self.stance == "guilty_excuse":
            raw = (
                "That network excuse sounded way cleaner in my head before Michael started reading the exact minute off the sheet"
                if pressure >= 20
                else "Smile, mention routine spreadsheet prep, and steer clear of the printer room"
            )
        elif mood == "angry":
            raw = (
                "Accusing people in the middle of the bullpen without checking IP logs is peak Scranton chaos"
                if pressure >= 20
                else "I do my job cleanly, so please check the actual timestamps before pointing fingers"
            )
        else:
            raw = (
                "Everyone in the bullpen has a theory today, so let's stick strictly to what shows up in the server logs"
                if pressure >= 20
                else "Just trying to finish my real work while half the office whispers near the coffee pot"
            )
        return _single_sentence(raw)

    def respond_with_meta(
        self,
        question: str,
        history: Optional[List[Dict[str, str]]] = None,
        llm_fn: Optional[LlmCallable] = None,
        scripted_fn: Optional[ScriptedCallable] = None,
    ) -> Dict[str, Any]:
        """Update state, reply in character, and return answer with consistency and thought metadata."""
        reply = self.respond(
            question=question,
            history=history,
            llm_fn=llm_fn,
            scripted_fn=scripted_fn,
        )
        answer_check = evaluate_answer_consistency(
            answer_text=reply["answer"],
            mood=reply["mood"],
            matched_count=self.last_matched_count,
        )
        if self.caught:
            answer_check = "consistent"  # the confession now matches the logs
        elif self.stance in GUILTY_STANCES and answer_check == "consistent":
            # A guilty cover-up story never matches the logs.
            answer_check = "nervous_partial" if self.last_matched_count else "evasive"
        return {
            "answer": reply["answer"],
            "mood": reply["mood"],
            "source": reply["source"],
            "answer_check": answer_check,
            "thought": self.confessional_thought(),
            "mission": self.office_profile.mission,
            "pressure": self.pressure,
        }
