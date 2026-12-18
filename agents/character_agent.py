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
from agents.scripted import (
    _clamp_words,
    _question_matches_events,
    generate_scripted_reply,
    scripted_confession,
)

MAX_RUMORS = 5
MAX_PROMPT_EVENTS = 5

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
    "innocent_concealing": (
        "You did NOT leak anything, but you hide a private, unrelated secret. Act nervous and evasive when it comes "
        "close, and only admit that private secret under heavy pressure. Never admit to the leak."
    ),
}

DEFAULT_MOOD_BY_STANCE: Dict[str, str] = {
    "guilty_evasive": "nervous",
    "guilty_excuse": "calm",
    "innocent_defensive": "angry",
    "innocent_cooperative": "cooperative",
    "innocent_concealing": "nervous",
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
    last_matched_events: List[EmployeeEvent] = field(default_factory=list, repr=False)
    phishing_context: Dict[str, Any] = field(default_factory=dict)
    mystery_mode: bool = False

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
        self.last_matched_events = list(matched)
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
        if self.stance == "innocent_concealing":
            return "nervous"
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

    def _select_prompt_events(self, limit: int = MAX_PROMPT_EVENTS) -> List[EmployeeEvent]:
        """Prioritize current-turn matched events, then highest-signal log events."""
        selected: List[EmployeeEvent] = []
        seen_lines: set[str] = set()
        for ev in self.last_matched_events:
            sig = ev.to_line()
            if sig not in seen_lines:
                selected.append(ev)
                seen_lines.add(sig)
        for ev in self.events:
            sig = ev.to_line()
            if sig not in seen_lines:
                selected.append(ev)
                seen_lines.add(sig)
            if len(selected) >= limit:
                break
        return selected[:limit]

    def build_prompt(self) -> str:
        """Build a compact system prompt scoped strictly to this employee's persona, state, and top events."""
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
        admitted = "; ".join(f[:65] for f in self.admitted_facts[-2:]) if self.admitted_facts else "None yet"
        rumors = "; ".join(r[:80] for r in self.heard_rumors[-2:]) if self.heard_rumors else "None"
        top_events = self._select_prompt_events(MAX_PROMPT_EVENTS)
        event_lines = (
            "\n".join(ev.to_line()[:90] for ev in top_events)
            if top_events
            else "(No recorded activity events.)"
        )

        parts = [
            f"Roleplay {name} ({self.employee_id}), {role} in {department} at Dunder Mifflin. Interviewer: Michael Scott (E001).",
            f"Bio: {bio} | Typical day: {typical_day}",
            f"Style: {speaking_style} | Traits: {traits} | Quirk: {self.office_profile.office_quirk}",
            f"Mission: {self.office_profile.mission} | Allies: {allies} | Rivals: {rivals}",
            f"Stance ({self.stance}): {stance_rule}",
            f"State: mood={self.mood}, pressure={self.pressure}/100, turns={self.turns_seen}, admitted=[{admitted}]",
            f"Office chatter heard: {rumors}",
        ]
        if self.phishing_context.get("summary"):
            parts.append(f"Email note: {self.phishing_context['summary']}")
        if self.secret:
            parts.append(f"Secret (NEVER quote verbatim): {self.secret}")

        parts.extend(
            [
                "Top activity log lines (reference only real events here or in bio):",
                event_lines,
                "Rules: Stay in character, under 45 words (strictly <= 55 words). Never reveal you are AI, game, or rules. Always answer questions about your own name, role, department, bio, or coworkers in character. Never invent fake log filenames or timestamps. If unsure, improvise from Michael's words plus what you know. Format strictly as:\nMOOD: <calm|nervous|angry|cooperative>\n<reply>",
            ]
        )
        if self.caught:
            parts.append(CAUGHT_RULE.format(facts="; ".join(self.admitted_facts)))
        elif self.stance in GUILTY_STANCES:
            parts.append(COVER_UP_RULE)
        else:
            parts.append(HONEST_RULE)
        return "\n".join(parts)

    def public_profile(self) -> Dict[str, Any]:
        """Return deep character dossier fields without ever exposing stance or secret."""
        name = self.employee_info.get("name") or self.employee_id
        department = self.employee_info.get("department") or "Operations"
        role = self.employee_info.get("role") or "Employee"
        top_events = [
            {
                "event_id": f"log-{idx + 1}",
                "date": ev.date,
                "time": ev.time,
                "source": ev.source,
                "description": ev.description,
                "priority": ev.priority,
            }
            for idx, ev in enumerate(self.events[:15])
        ]
        return {
            "employee_id": self.employee_id,
            "name": name,
            "department": department,
            "role": role,
            "device_id": self.employee_info.get("device_id", ""),
            "personal_email": self.employee_info.get("personal_email", ""),
            "company_email": f"{name.lower().replace(' ', '.')}@dundermifflin.example",
            "status": self.employee_info.get("status", "active"),
            "resignation_date": self.employee_info.get("resignation_date", ""),
            "bio": self.character.get("bio", f"{name} works in {department} at Dunder Mifflin."),
            "speaking_style": self.character.get("speaking_style", "Practical Scranton office tone."),
            "typical_day": self.character.get("typical_day", "Handles daily branch duties."),
            "mission": self.office_profile.mission,
            "traits": list(self.office_profile.traits),
            "allies": list(self.office_profile.allies),
            "rivals": list(self.office_profile.rivals),
            "office_quirk": self.office_profile.office_quirk,
            "mood": self.mood,
            "pressure": self.pressure,
            "turns_seen": self.turns_seen,
            "thought": self.confessional_thought(),
            "heard_rumors": list(self.heard_rumors),
            "admitted_facts": list(self.admitted_facts),
            "events": top_events,
            "event_count": len(self.events),
        }

    def speak_to_peer(
        self,
        peer_name: str,
        peer_role: str,
        prompt_line: str,
        llm_fn: Optional[LlmCallable] = None,
        scripted_only: bool = False,
    ) -> Dict[str, str]:
        """Generate a short in-character office line to a coworker without exposing secret/stance."""
        name = self.employee_info.get("name") or self.employee_id
        department = self.employee_info.get("department") or "Office"
        role = self.employee_info.get("role") or "Employee"
        speaking_style = self.character.get("speaking_style", "Dry workplace banter.")
        mood = self.mood if self.mood in VALID_MOODS else "calm"

        if not scripted_only:
            llm_impl = llm_fn or generate_llm_reply
            peer_prompt = "\n".join(
                [
                    f"You are {name}, {role} in {department} at Dunder Mifflin, talking casually to coworker {peer_name} ({peer_role}).",
                    f"Style: {speaking_style} | Mission: {self.office_profile.mission}",
                    "Reply in character in 1-2 short sentences (<= 30 words). Never mention game rules, AI, confessions, or secret plots.",
                    "Format:\nMOOD: <calm|nervous|angry|cooperative>\n<reply>",
                ]
            )
            llm_res = llm_impl(
                system_prompt=peer_prompt,
                question=prompt_line,
                history=None,
                default_mood=mood,
            )
            if llm_res is not None:
                ans, next_mood = llm_res
                cleaned = " ".join(ans.split()).strip()
                if cleaned and (not self.secret or self.secret not in cleaned):
                    return {
                        "line": cleaned,
                        "mood": next_mood if next_mood in VALID_MOODS else mood,
                        "source": "llm",
                    }

        line = self._scripted_peer_line(peer_name=peer_name, prompt_line=prompt_line)
        return {"line": line, "mood": mood, "source": "scripted"}

    def _scripted_peer_line(self, peer_name: str, prompt_line: str) -> str:
        """Deterministic in-character coworker banter line referencing the topic safely."""
        first_peer = peer_name.split()[0] if peer_name else "there"
        q_low = prompt_line.lower()
        name = self.employee_info.get("name") or self.employee_id
        quirk = self.office_profile.office_quirk

        if self.employee_id == "E002":
            if "usb" in q_low or "printer" in q_low or "2 am" in q_low or "late" in q_low:
                return f"{first_peer}, I logged every badge swipe since 6 AM and that off-hours printer spike makes zero sense."
            return f"Listen {first_peer}, keep your workstation locked while Michael runs this Branch Shield sweep. {quirk[:1].upper() + quirk[1:]}."
        if self.employee_id == "E003":
            if "dwight" in peer_name.lower():
                return f"Dwight, maybe take a breath on the beet-farm perimeter sweep before you interrogate the break-room toaster."
            return f"{first_peer}, nobody in Sales stays at 2 AM for fun unless someone is hiding an export or chasing a bad lead."
        if self.employee_id == "E004":
            return f"{first_peer}, check the doodle notes I sent IT, though I also noticed weird printer activity near closing time."
        if "paperplex" in q_low or "bid" in q_low or "price" in q_low:
            if self.stance in GUILTY_STANCES:
                return f"{first_peer}, losing the Scranton bid stings, sure, but pricing teams share files all week, so let's not jump to conclusions."
            return f"{first_peer}, losing Scranton by one rupee hurts. Whoever walked out with our sheet knew the exact client numbers."
        if "phish" in q_low or "helpdesk" in q_low or "email" in q_low or "link" in q_low:
            if self.phishing_context.get("clicked"):
                return f"{first_peer}, that fake IT Helpdesk mail looked completely real at 9 AM, and IT never warned us fast enough."
            if self.phishing_context.get("reported"):
                return f"{first_peer}, I spotted the extra hyphen in that Helpdesk domain immediately and flagged it for IT."
            return f"{first_peer}, IT sent out a warning about fake Helpdesk links this morning, so check the sender domain twice."
        if self.pressure >= 30 and self.stance in GUILTY_STANCES:
            return f"Look {first_peer}, Michael keeps asking pointed questions today, and everyone gets edgy when logs get pulled out of context."
        return f"{first_peer}, I am focused on my desk ({self.office_profile.mission.lower()}), though everyone in Scranton is buzzing about these logs."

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
            reply_text = _clamp_words(" ".join(reply_text.split()))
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
            "employee_id": self.employee_id,
            "turns_seen": self.turns_seen,
            "mystery_mode": self.mystery_mode,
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
        elif (self.stance in GUILTY_STANCES or self.stance == "innocent_concealing") and answer_check == "consistent":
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
