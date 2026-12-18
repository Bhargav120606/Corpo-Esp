"""Inter-branch Data Request stage for Mystery Spy (checkpoint 3).

The player mails another branch to request data (a few randomized form steps), receives a reply whose
payload is four letters encoded with a random substitution cipher, then decodes it with a chart that
arrives out-of-band (codebook, phone call or printed card), like a physical codebook.

Everything is derived from a seed with a tiny portable PRNG (mulberry32) so the JS demo fallback in
``frontend/src/story/datareq.js`` produces identical tasks. The cipher and plain code stay server-side and
are never part of any public payload until the matching channel is opened.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from agents.mystery_mail import COMPANY_DOMAIN

MAX_STRIKES = 3
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
_M = 0xFFFFFFFF

BRANCHES = ("Pune", "Chennai", "Frankfurt", "Singapore", "Toronto", "Dublin", "Austin", "Nairobi")
DATASETS = ("Q3 vendor payment ledger", "branch cash-reserve report", "loan-approval audit trail",
            "client onboarding log", "ATM maintenance schedule", "wire-transfer exceptions list")
PURPOSES = ("quarterly audit", "compliance review", "fraud investigation", "regulator query")
CHANNELS = ("codebook", "phone", "card")
STEP_KINDS = ("branch", "dataset", "auth", "purpose")
CHANNEL_HINT = {
    "codebook": "I have posted the key in the red codebook, check the desk drawer in your office.",
    "phone": "For safety I will read you the key by phone, pick up the desk phone and call me.",
    "card": "The key is on a printed card in the sealed envelope that came with the courier.",
}


class Rng:
    """mulberry32. Identical to the JS implementation, so seeds reproduce across Python and the browser."""

    def __init__(self, seed: int) -> None:
        self.a = seed & _M

    def next(self) -> float:
        self.a = (self.a + 0x6D2B79F5) & _M
        t = self.a
        t = ((t ^ (t >> 15)) * (t | 1)) & _M
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & _M)) & _M
        return ((t ^ (t >> 14)) & _M) / 4294967296.0

    def below(self, n: int) -> int:
        return int(self.next() * n)

    def shuffle(self, items: List[Any]) -> List[Any]:
        out = list(items)
        for i in range(len(out) - 1, 0, -1):
            j = self.below(i + 1)
            out[i], out[j] = out[j], out[i]
        return out


def make_cipher(rng: Rng) -> Dict[str, str]:
    """Random substitution of A-Z with no letter mapped to itself."""
    while True:
        shuffled = rng.shuffle(list(ALPHABET))
        if all(a != b for a, b in zip(ALPHABET, shuffled)):
            return dict(zip(ALPHABET, shuffled))


def apply_cipher(text: str, cipher: Dict[str, str]) -> str:
    return "".join(cipher.get(c, c) for c in text.upper())


def invert_cipher(cipher: Dict[str, str]) -> Dict[str, str]:
    return {v: k for k, v in cipher.items()}


def _auth_id(rng: Rng) -> str:
    return f"AUTH-{rng.below(9000) + 1000}-{ALPHABET[rng.below(26)]}"


@dataclass
class Task:
    """Server-side state for one run. ``cipher``, ``plain`` and the correct choices are never serialized."""

    seed: int
    branch: str
    dataset: str
    purpose: str
    auth: str
    channel: str
    cipher: Dict[str, str]
    plain: str
    steps: List[str]
    options: Dict[str, List[str]]
    done: List[str] = field(default_factory=list)
    strikes: int = 0
    mails: List[Dict[str, Any]] = field(default_factory=list)
    chart_seen: bool = False
    solved: bool = False

    @property
    def sid(self) -> str:
        return f"dr-{self.seed:08x}"

    @property
    def encoded(self) -> str:
        return apply_cipher(self.plain, self.cipher)

    @property
    def failed(self) -> bool:
        return self.strikes >= MAX_STRIKES

    @property
    def unlocked(self) -> bool:
        return len(self.done) == len(self.steps)

    def correct(self, kind: str) -> str:
        return {"branch": self.branch, "dataset": self.dataset, "auth": self.auth, "purpose": self.purpose}[kind]


def _options(rng: Rng, correct: str, pool: List[str], n: int = 4) -> List[str]:
    decoys = rng.shuffle([p for p in pool if p != correct])[: n - 1]
    return rng.shuffle([correct] + decoys)


def build_task(seed: int) -> Task:
    rng = Rng(seed)
    branch = BRANCHES[rng.below(len(BRANCHES))]
    dataset = DATASETS[rng.below(len(DATASETS))]
    purpose = PURPOSES[rng.below(len(PURPOSES))]
    auth = _auth_id(rng)
    channel = CHANNELS[rng.below(len(CHANNELS))]
    cipher = make_cipher(rng)
    plain = "".join(ALPHABET[rng.below(26)] for _ in range(4))
    steps = rng.shuffle(list(STEP_KINDS))[:3]
    auth_pool = [auth] + [_auth_id(rng) for _ in range(5)]
    pools = {"branch": list(BRANCHES), "dataset": list(DATASETS), "auth": auth_pool, "purpose": list(PURPOSES)}
    correct = {"branch": branch, "dataset": dataset, "auth": auth, "purpose": purpose}
    options = {k: _options(rng, correct[k], pools[k]) for k in steps}
    return Task(seed, branch, dataset, purpose, auth, channel, cipher, plain, steps, options)


_PROMPTS = {
    "branch": "Which branch holds this data?",
    "dataset": "Which dataset are you requesting?",
    "auth": "Which authorisation ID goes on the request?",
    "purpose": "What purpose do you state?",
}

_SESSIONS: Dict[str, Task] = {}


def _mail(task: Task, *, direction: str, subject: str, body: str, minute: int) -> Dict[str, Any]:
    branch_addr = f"data.desk.{task.branch.lower()}@{COMPANY_DOMAIN}"
    me = f"you@{COMPANY_DOMAIN}"
    inbound = direction == "inbound"
    return {
        "event_id": f"m-dr-{len(task.mails) + 1:03d}",
        "timestamp": f"2026-12-18T10:{minute:02d}:00",
        "employee_id": "E001",
        "direction": direction,
        "from_address": branch_addr if inbound else me,
        "display_name": f"{task.branch} Branch Data Desk" if inbound else "You",
        "to_address": me if inbound else branch_addr,
        "subject": subject,
        "body_snippet": body,
        "attachment_name": "",
        "attachment_size": 0,
        "reply_to": "",
        "link_text": "",
        "link_url": "",
        "spf": "pass",
        "dkim": "pass",
        "risk": 0.0,
        "verdict": "safe",
        "signals": [],
    }


def brief(task: Task) -> Dict[str, Any]:
    """Public view: memo, the next step and its options. Never contains the cipher, plain code or answers."""
    nxt = next((s for s in task.steps if s not in task.done), None)
    return {
        "session_id": task.sid,
        "seed": task.seed,
        "memo": (f"Manager: we need the {task.dataset} from the {task.branch} branch for the {task.purpose}. "
                 f"Use authorisation {task.auth}. Contact them by mail and bring back the access code they send."),
        "steps": [{"id": s, "prompt": _PROMPTS[s]} for s in task.steps],
        "done": list(task.done),
        "current": ({"id": nxt, "prompt": _PROMPTS[nxt], "options": task.options[nxt]} if nxt and not task.failed else None),
        "strikes": task.strikes,
        "max_strikes": MAX_STRIKES,
        "unlocked": task.unlocked,
        "failed": task.failed,
        "solved": task.solved,
    }


def start(seed: Optional[int] = None) -> Dict[str, Any]:
    seed = secrets.randbelow(2 ** 31) if seed is None else int(seed) & 0x7FFFFFFF
    task = build_task(seed)
    _SESSIONS[task.sid] = task
    return brief(task)


def _get(session_id: str) -> Optional[Task]:
    return _SESSIONS.get(session_id)


def send_step(session_id: str, step_id: str, choice: str) -> Optional[Dict[str, Any]]:
    task = _get(session_id)
    if task is None:
        return None
    if task.failed or task.solved or step_id in task.done or step_id not in task.steps:
        return {**brief(task), "ok": False, "message": "That step is not available."}
    expected = next((s for s in task.steps if s not in task.done), None)
    if step_id != expected or choice != task.correct(step_id):
        task.strikes += 1
        task.mails.append(_mail(task, direction="inbound", subject="Request bounced",
                                body=f"Your request could not be processed ({_PROMPTS[step_id].lower()} did not match our records).",
                                minute=len(task.mails) + 1))
        return {**brief(task), "ok": False, "message": "The branch bounced your request."}
    task.done.append(step_id)
    if task.unlocked:
        task.mails.append(_mail(task, direction="outbound", subject=f"Data request: {task.dataset}",
                                body=f"Please send the {task.dataset} under {task.auth} for the {task.purpose}.", minute=len(task.mails) + 1))
        task.mails.append(_mail(task, direction="inbound", subject=f"Re: Data request: {task.dataset}",
                                body=f"Approved. Your access code is {task.encoded}. It is encoded for transit. {CHANNEL_HINT[task.channel]}",
                                minute=len(task.mails) + 1))
    return {**brief(task), "ok": True, "message": "Step accepted."}


def inbox(session_id: str) -> Optional[List[Dict[str, Any]]]:
    task = _get(session_id)
    return None if task is None else [dict(m) for m in task.mails]


def chart(session_id: str, channel: str) -> Optional[Dict[str, Any]]:
    """The cipher chart (encoded -> plain), only once the reply exists and the right channel is opened."""
    task = _get(session_id)
    if task is None or not task.unlocked or channel != task.channel:
        return None
    task.chart_seen = True
    return {"channel": task.channel, "chart": invert_cipher(task.cipher)}


def answer(session_id: str, letters: str) -> Optional[Dict[str, Any]]:
    task = _get(session_id)
    if task is None:
        return None
    if not task.unlocked or task.failed or task.solved:
        return {**brief(task), "ok": False, "message": "Nothing to decode right now."}
    if letters.strip().upper() == task.plain:
        task.solved = True
        return {**brief(task), "ok": True, "message": "Code accepted. The branch released the data.", "plain": task.plain}
    task.strikes += 1
    return {**brief(task), "ok": False, "message": "That code was rejected."}
