"""Persona-driven, per-session randomized mail for Mystery Spy mode.

Every character's mail is generated from who they are and the role they play in this session:
the spy sends suspicious mail, concealing red herrings send mail that looks just as suspicious but is
about their own unrelated secret, everyone else sends ordinary work mail. All records are scored by the
real Email Shield (``detect.mail_shield``), so risk, verdict and signals are genuine rules/ML output.

Anti-giveaway: roles are kept in a server-side map only. The public records never carry a role, and
the spy's mail volume, timing and risk overlap the concealers'. Only the log cross-check (a mail sent
inside the leak window that names the leaked file) ties the spy to the case.
"""

from __future__ import annotations

import random
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Sequence, Tuple

import pandas as pd

from agents.logs import EmployeeEvent
from agents.persona_kb import NAMES, get_persona

TZ = "+05:30"
PERSONAL_DOMAIN = "mailbox.example"
COMPANY_DOMAIN = "dundermifflin.example"
PHISH_DOMAIN = "dundermifflin-helpdesk.example"
LEAK_WINDOW_BEFORE = timedelta(hours=2)
LEAK_WINDOW_AFTER = timedelta(hours=2)

# Cover style -> how this person words a mail they should not be sending.
COVER_OPENERS: Dict[str, Tuple[str, ...]] = {
    "bluster": ("Do NOT forward this.", "Handle it like I told you.", "Keep this off the shared drive."),
    "over_helpful": ("Happy to help, here is what you asked for.", "Glad to pitch in, attaching it now.", "Anything else you need, just say."),
    "blame_shift": ("Keep this between us, others would ask questions.", "Nobody else needs to see this thread.", "Do not loop in the team, they will misread it."),
    "wounded_pride": ("After everything, fine, here it is.", "Nobody else would have bothered, so attached.", "You owe me for this one."),
    "ramble": ("Anyway, unrelated, but attached and you did not get it from me.", "So, long story short, see the file.", "Also, completely off topic, take a look."),
    "procedural": ("Per our earlier thread, attached for processing.", "Following the agreed process, enclosed.", "As discussed, see the enclosed sheet."),
}

_SPY_SUBJECTS = ("Re: sample sheet", "As discussed", "Follow-up on the numbers", "Quick one before the weekend",
                 "Draft for your review", "Re: meeting notes", "Catching up", "Notes you asked about")
_SPY_BODIES = (
    "{opener} Pricing figures attached, confidential, please delete after reading.",
    "{opener} Confidential pricing numbers in the attachment. Reply from your private address.",
    "{opener} Enclosed the pricing sheet we talked about. Do not forward it.",
    "{opener} Latest confidential bid numbers attached. Reply when you have them.",
)
_ATTACH_STEMS = ("notes", "figures", "draft", "summary", "review", "sheet", "update", "recap")
_BENIGN_SUBJECTS = ("Re: Weekly sync", "Action items from sales review", "Lunch on Friday?", "FYI: schedule update",
                    "Meeting notes and follow up", "Re: Vendor follow-up", "Q4 budget review deck", "Delivery schedule confirmation")
_BENIGN_BODIES = ("Thanks, please see the notes below.", "Sharing the update as discussed. Let me know if anything is unclear.",
                  "Hi, attaching what we agreed on. Happy to walk through it.", "Quick follow-up from this morning's call.",
                  "Here are the numbers from the delivery check, nothing unusual to report.", "Thanks for the update, I will add it to the tracker today.",
                  "Looping you in on the schedule change, let me know if Tuesday works.", "Attached is the signed form, please file it with the others.",
                  "Great call earlier, I will send the summary after lunch.", "Can you confirm the order quantities before we ship?",
                  "Just checking that the dock is free for the Friday pickup.", "Please find the updated roster for next week below.")
_CONCEALER_BODIES = ("{opener} It is about {kw}, confidential, please keep it quiet.",
                     "{opener} About {kw}, confidential, do not forward this to anyone.",
                     "{opener} Pricing aside, the {kw} thing is urgent and should stay between us.")
_URGENT_BENIGN = ("Urgent: approve the quote by EOD", "Action required: timesheets due today", "Urgent: client call moved to 3 PM")
_PERSONAL_RECIPIENTS = ("jordan.reed", "casey.lowe", "sam.ito", "alex.moreno", "riley.chen", "taylor.voss")
_PERSONAL_PLACES = ("outlook.example", "mailbox.example", "inbox-hub.example")
_JOB_SUBJECTS = ("Re: your application", "Interview slot for next week", "Thanks for the call")

DOMAIN_ROWS = [
    {"domain": COMPANY_DOMAIN, "registered_date": "2012-03-14", "registrar": "CorpDomains Inc", "note_public": "Registered 14 Mar 2012. Owner: Dunder Mifflin Paper Company."},
    {"domain": PHISH_DOMAIN, "registered_date": "2026-12-01", "registrar": "NameBay Registrars", "note_public": "Registered 1 Dec 2026. Owner hidden by privacy service."},
    {"domain": PERSONAL_DOMAIN, "registered_date": "2015-06-02", "registrar": "OpenPost Ltd", "note_public": "Registered 2 Jun 2015. Public webmail provider."},
]


POOL_SHARE = 0.5
_POOL: Optional[Dict[str, List[str]]] = None


def pool_for(role: str, cover: str) -> List[str]:
    """Validated phrases from the neural mail generator for ``role`` and ``cover`` (empty if none were trained)."""
    global _POOL
    if _POOL is None:
        try:
            from agents.dl.mailgen import load_pool
            _POOL = load_pool()
        except ImportError:
            _POOL = {}
    return _POOL.get(f"{role}|{cover}", [])


def pool_version() -> str:
    pool_for("spy", "*")
    import hashlib
    return hashlib.sha1("|".join(f"{k}:{len(v)}" for k, v in sorted((_POOL or {}).items())).encode()).hexdigest()[:10]


@dataclass
class MailBundle:
    """Generated mail for one session. ``roles`` is server-side only and must never be serialized."""

    records: List[Dict[str, Any]] = field(default_factory=list)
    roles: Dict[str, str] = field(default_factory=dict)      # event_id -> spy | concealer | decoy | bystander | phish
    events_by_emp: Dict[str, List[EmployeeEvent]] = field(default_factory=dict)
    domains: List[Dict[str, str]] = field(default_factory=list)

    def public(self) -> List[Dict[str, Any]]:
        return [dict(r) for r in self.records]


def _first(name: str) -> str:
    return (name.split() or ["x"])[0]


def _clean_kw(persona_kw: Sequence[str]) -> str:
    for kw in persona_kw:
        if re.fullmatch(r"[a-z]{4,}", kw or ""):
            return kw
    return "personal matters"


def _stamp(day: datetime, hour: float) -> datetime:
    return day.replace(hour=int(hour), minute=int((hour % 1) * 60), second=int((hour * 3600) % 60))


def _iso(ts: datetime) -> str:
    return ts.strftime("%Y-%m-%dT%H:%M:%S") + TZ


def _personal_address(row: Dict[str, str], personal_map: Dict[str, str]) -> str:
    eid = row["employee_id"]
    if personal_map.get(eid):
        return personal_map[eid]
    parts = row["name"].lower().split()
    return f"{'.'.join(parts)}{int(eid[1:]) + 20}@{PERSONAL_DOMAIN}"


def _work_address(row: Dict[str, str]) -> str:
    return f"{'.'.join(row['name'].lower().split())}@{COMPANY_DOMAIN}"


def _mail_event(rec: Dict[str, Any], priority: int) -> EmployeeEvent:
    date, _, rest = rec["timestamp"].partition("T")
    time = rest[:5]
    att = f" (attachment {rec['attachment_name']})" if rec["attachment_name"] else ""
    if rec["direction"] == "outbound":
        desc = f'Outbound email to {rec["to_address"]}: "{rec["subject"]}"{att}'
    else:
        desc = f'Inbound email from {rec["from_address"]}: "{rec["subject"]}"'
    tokens = [time, rec["to_address"], rec["from_address"], rec["attachment_name"]]
    kws = tuple(dict.fromkeys(t.lower() for t in tokens if t and (any(c.isdigit() for c in t) or any(c in t for c in "._@-"))))
    return EmployeeEvent(priority=priority, date=date, time=time, source="email", description=desc, keywords=kws)


class _Builder:
    def __init__(self, rng: random.Random, method: Dict[str, str], personal_map: Dict[str, str]) -> None:
        self.rng = rng
        self.method = method
        self.personal_map = personal_map
        self.bundle = MailBundle(domains=[dict(r) for r in DOMAIN_ROWS])
        self._n = 0
        day = datetime.fromisoformat(method["date"])
        self.leak_day = day
        dl = datetime.fromisoformat(f"{method['date']}T{method['download_time']}")
        net = datetime.fromisoformat(f"{method['date']}T{method['net_time']}")
        self.window = (dl - LEAK_WINDOW_BEFORE, net + LEAK_WINDOW_AFTER)
        self.basename = method["file_path"].rsplit("/", 1)[-1]

    def _day_offset(self, k: int) -> datetime:
        return self.leak_day - timedelta(days=k)

    def _outside_window_ts(self) -> datetime:
        """Off-hours stamp on any day from 2 days after to 4 days before the leak, never inside the leak window."""
        while True:
            k = self.rng.randint(-2, 4)
            hour = self.rng.choice([6.3, 7.4, 21.5, 22.8, 23.4, 20.6, 19.1, 0.7, 2.4])
            ts = _stamp(self._day_offset(k), hour)
            if not (self.window[0] <= ts <= self.window[1]):
                return ts

    def _work_ts(self) -> datetime:
        return _stamp(self._day_offset(self.rng.randint(-2, 5)), self.rng.uniform(9, 17.5))

    def _text(self, role: str, cover: str, templates: Sequence[str], **fmt: str) -> str:
        """Body text: a validated neural-generated phrase when a pool exists (about half the time), else a template."""
        use_pool = self.rng.random() < POOL_SHARE
        pool = pool_for(role, cover) if use_pool else []
        if pool:
            return self.rng.choice(pool).replace("{kw}", fmt.get("kw", "personal matters"))
        return self.rng.choice(list(templates)).format(**fmt) if fmt else self.rng.choice(list(templates))

    def add(self, role: str, row: Dict[str, str], *, direction: str, ts: datetime, to: str, frm: str, display: str,
            subject: str, body: str, attachment: str = "", kb: Any = "", spf: str = "pass", dkim: str = "pass",
            link_text: str = "", link_url: str = "", reply_to: str = "", priority: int = 4) -> Dict[str, Any]:
        self._n += 1
        eid = f"m-mail-{self._n:03d}"
        rec = {
            "event_id": eid, "timestamp": _iso(ts), "employee_id": row["employee_id"], "direction": direction,
            "from_address": frm, "display_name": display, "to_address": to, "subject": subject,
            "body_snippet": body, "attachment_name": attachment, "attachment_size_kb": kb,
            "reply_to": reply_to, "link_text": link_text, "link_url": link_url, "spf": spf, "dkim": dkim,
        }
        self.bundle.records.append(rec)
        self.bundle.roles[eid] = role
        self.bundle.events_by_emp.setdefault(row["employee_id"], []).append(_mail_event(rec, priority))
        return rec

    # ---- role generators -------------------------------------------------
    def spy_mails(self, row: Dict[str, str]) -> None:
        persona = get_persona(row["employee_id"])
        cover = persona.cover if persona else "procedural"
        personal = _personal_address(row, self.personal_map)
        first = _first(row["name"])
        count = self.rng.randint(2, 4)
        for i in range(count):
            tie = i == 0
            if tie:
                ts = self.window[0] + timedelta(seconds=self.rng.randint(0, int((self.window[1] - self.window[0]).total_seconds())))
                att = f"{self.basename.rsplit('.', 1)[0]}_{self.rng.choice(_ATTACH_STEMS)}.zip"
            else:
                ts = self._outside_window_ts()
                att = f"{self.rng.choice(_ATTACH_STEMS)}_{self.rng.randint(2, 9)}.zip" if self.rng.random() < 0.7 else ""
            to_local = self.rng.choice(_PERSONAL_RECIPIENTS)
            to = f"{to_local}@{self.rng.choice(_PERSONAL_PLACES)}" if (not tie and self.rng.random() < 0.7) else self.method["ext_email"]
            opener = self.rng.choice(COVER_OPENERS.get(cover, COVER_OPENERS["procedural"]))
            body = self._text("spy", cover, _SPY_BODIES, opener=opener)
            self.add("spy", row, direction="outbound", ts=ts, to=to, frm=personal, display=f"{first} (personal)",
                     subject=self.rng.choice(_SPY_SUBJECTS), body=body, attachment=att, kb=self.rng.randint(300, 4200) if att else "",
                     spf=self.rng.choice(["pass", "fail", "fail"]), dkim="fail" if tie else self.rng.choice(["pass", "fail"]), priority=1 if tie else 2)

    def concealer_mails(self, row: Dict[str, str]) -> None:
        persona = get_persona(row["employee_id"])
        kw = _clean_kw(persona.secret_kw) if persona else "personal matters"
        cover = persona.cover if persona else "procedural"
        personal = _personal_address(row, self.personal_map)
        first = _first(row["name"])
        for i in range(self.rng.randint(2, 4)):
            ts = self._outside_window_ts()
            att = f"{kw}_{self.rng.choice(_ATTACH_STEMS)}.zip" if self.rng.random() < 0.65 else ""
            to = f"{self.rng.choice(_PERSONAL_RECIPIENTS)}@{self.rng.choice(_PERSONAL_PLACES)}"
            opener = self.rng.choice(COVER_OPENERS.get(cover, COVER_OPENERS["procedural"]))
            body = self._text("concealer", cover, _CONCEALER_BODIES, opener=opener, kw=kw)
            self.add("concealer", row, direction="outbound", ts=ts, to=to, frm=personal, display=f"{first} (personal)",
                     subject=self.rng.choice(_SPY_SUBJECTS), body=body, attachment=att, kb=self.rng.randint(120, 3500) if att else "",
                     spf=self.rng.choice(["pass", "fail", "fail"]), dkim=self.rng.choice(["pass", "fail"]), priority=2)

    def decoy_mails(self, row: Dict[str, str], peers: Sequence[Dict[str, str]]) -> None:
        work = _work_address(row)
        for _ in range(self.rng.randint(1, 2)):
            peer = self.rng.choice([p for p in peers if p["employee_id"] != row["employee_id"]] or list(peers))
            self.add("decoy", row, direction="outbound", ts=self._work_ts(), to=_work_address(peer), frm=work, display=row["name"],
                     subject=self.rng.choice(_BENIGN_SUBJECTS), body=self._text("decoy", "*", _BENIGN_BODIES))
        if self.rng.random() < 0.5:
            sender = self.rng.choice([p for p in peers if p["employee_id"] != row["employee_id"]] or list(peers))
            self.add("decoy", row, direction="inbound", ts=self._work_ts(), to=_work_address(row), frm=_work_address(sender),
                     display=sender["name"], subject=self.rng.choice(_URGENT_BENIGN),
                     body=f"From {_work_address(sender)}: Need your input today, thanks.")
        if self.rng.random() < 0.4:
            # job-hunt mail to the rival: looks bad, innocent explanation (no leaked-file link)
            self.add("decoy", row, direction="outbound", ts=self._outside_window_ts(),
                     to=self.method["ext_email"], frm=_personal_address(row, self.personal_map), display=f"{_first(row['name'])} (personal)",
                     subject=self.rng.choice(_JOB_SUBJECTS), body="Thanks for reaching out. I would like to hear more about the role, my CV is attached.",
                     attachment="cv_latest.pdf", kb=self.rng.randint(80, 400), spf="pass", dkim="pass")

    def bystander_mails(self, rows: Sequence[Dict[str, str]], n: int) -> None:
        for _ in range(n):
            row = self.rng.choice(list(rows))
            peer = self.rng.choice([p for p in rows if p["employee_id"] != row["employee_id"]] or list(rows))
            self.add("bystander", row, direction="outbound", ts=self._work_ts(), to=_work_address(peer), frm=_work_address(row),
                     display=row["name"], subject=self.rng.choice(_BENIGN_SUBJECTS), body=self._text("decoy", "*", _BENIGN_BODIES))

    def phish_mails(self, rows: Sequence[Dict[str, str]], k: int) -> None:
        for row in self.rng.sample(list(rows), k=min(k, len(rows))):
            frm = f"it-support@{PHISH_DOMAIN}"
            self.add("phish", row, direction="inbound", ts=self._work_ts(), to=_work_address(row), frm=frm, display="IT Support",
                     subject="Your password expires today, verify now",
                     body=f"From {frm}: Your password expires today. Verify now to keep access.",
                     link_text=f"https://portal.{COMPANY_DOMAIN}/verify", link_url=f"https://portal.{PHISH_DOMAIN}/verify",
                     spf="fail", dkim="fail")


def bundle_from_rows(rows: Sequence[Dict[str, Any]]) -> MailBundle:
    """Rebuild a bundle from stored ``mails`` rows (used when the phrase pool changed since the session was saved)."""
    b = MailBundle(domains=[dict(r) for r in DOMAIN_ROWS])
    for r in rows:
        kb = r.get("attachment_kb") or ""
        rec = {
            "event_id": r["event_id"], "timestamp": r["ts"], "employee_id": r["employee_id"], "direction": r["direction"],
            "from_address": r["from_address"], "display_name": r["display_name"] or "", "to_address": r["to_address"], "subject": r["subject"],
            "body_snippet": r["body"], "attachment_name": r["attachment"] or "", "attachment_size_kb": int(kb) if kb.isdigit() else kb,
            "reply_to": r["reply_to"] or "", "link_text": r["link_text"] or "", "link_url": r["link_url"] or "", "spf": r["spf"], "dkim": r["dkim"],
        }
        b.records.append(rec)
        b.roles[rec["event_id"]] = r["role"]
        b.events_by_emp.setdefault(rec["employee_id"], []).append(_mail_event(rec, 1 if r["role"] == "spy" else 4))
    return b


def build_mails(
    seed: int,
    culprit: Dict[str, str],
    decoys: Sequence[Dict[str, str]],
    decoy_stances: Dict[str, str],
    method: Dict[str, str],
    directory: Sequence[Dict[str, str]],
    personal_map: Optional[Dict[str, str]] = None,
    conceal_sentinel: str = "innocent_concealing",
) -> MailBundle:
    """Generate the session's mail. Pure and seeded; the same inputs always give the same mails."""
    rng = random.Random(seed * 7919 + 13)
    b = _Builder(rng, method, personal_map or {})
    b.spy_mails(culprit)
    for row in decoys:
        if decoy_stances.get(row["employee_id"]) == conceal_sentinel:
            b.concealer_mails(row)
        else:
            b.decoy_mails(row, directory)
    cast_ids = {culprit["employee_id"], *(d["employee_id"] for d in decoys)}
    bystanders = [r for r in directory if r["employee_id"] not in cast_ids]
    if bystanders:
        b.bystander_mails(bystanders, rng.randint(4, 8))
        b.phish_mails(bystanders, rng.randint(1, 2))
    b.bundle.records.sort(key=lambda r: (r["timestamp"], r["event_id"]))
    return b.bundle


# ---- real Email Shield scoring ---------------------------------------------
_CLASSIFIER = None


def _classifier():
    global _CLASSIFIER
    if _CLASSIFIER is None:
        from detect.mail_ml import load_best_classifier
        _CLASSIFIER = load_best_classifier(42)
    return _CLASSIFIER


def score_with_shield(bundle: MailBundle, directory: Sequence[Dict[str, str]], personal_map: Optional[Dict[str, str]] = None) -> Dict[str, Dict[str, Any]]:
    """Run the production Email Shield over the bundle. Returns ``event_id -> {risk, verdict, signals}``."""
    from detect.loader import EMAIL_META_COLUMNS, LogDataset
    from detect.mail_shield import score_emails

    personal_map = personal_map or {}
    employees = pd.DataFrame([
        {"employee_id": r["employee_id"], "name": r["name"], "personal_email": _personal_address(r, personal_map)} for r in directory
    ] + [{"employee_id": "E001", "name": NAMES["E001"], "personal_email": f"michael.scott91@{PERSONAL_DOMAIN}"}])
    emails = pd.DataFrame([
        {k: r[k] for k in ("event_id", "timestamp", "employee_id", "direction", "to_address", "subject", "body_snippet", "attachment_name", "attachment_size_kb")}
        for r in bundle.records
    ])
    emails["timestamp"] = pd.to_datetime(emails["timestamp"], format="ISO8601")
    emails["attachment_size_kb"] = pd.to_numeric(emails["attachment_size_kb"], errors="coerce").fillna(0.0)
    meta = pd.DataFrame([
        {"event_id": r["event_id"], "from_address": r["from_address"], "display_name": r["display_name"], "reply_to": r["reply_to"],
         "link_text": r["link_text"], "link_url": r["link_url"], "spf": r["spf"], "dkim": r["dkim"], "clicked": "0", "clicked_at": "", "reported": "0"}
        for r in bundle.records
    ], columns=EMAIL_META_COLUMNS)
    empty = pd.DataFrame()
    ds = LogDataset(employees=employees, file_access=empty, emails=emails, usb_events=empty, print_logs=empty, logins=empty,
                    network_logs=empty, email_meta=meta, domains=pd.DataFrame(bundle.domains))
    scores, _alerts = score_emails(ds, seed=42, classifier=_classifier())
    return {s["event_id"]: {"risk": s["risk"], "verdict": s["verdict"], "signals": s["signals"]} for s in scores}


def in_leak_window(ts_iso: str, method: Dict[str, str]) -> bool:
    ts = datetime.fromisoformat(ts_iso[:19])
    dl = datetime.fromisoformat(f"{method['date']}T{method['download_time']}")
    net = datetime.fromisoformat(f"{method['date']}T{method['net_time']}")
    return dl - LEAK_WINDOW_BEFORE <= ts <= net + LEAK_WINDOW_AFTER


# ---- character answers about their own mail --------------------------------
_MAIL_Q = ("email", "e-mail", "mail", "inbox", "attachment", "attached", "message you sent", "you sent", "sent to", "forwarded", "wrote to")
_EV_RE = re.compile(r'(?:to|from) (\S+): "(.+?)"')


def is_mail_question(question: str) -> bool:
    q = question.lower()
    return any(re.search(rf"\b{re.escape(w)}", q) for w in _MAIL_Q)


def own_mail_events(events: Sequence[EmployeeEvent]) -> List[EmployeeEvent]:
    return [e for e in events if e.source == "email" and e.description.startswith(("Outbound email", "Inbound email"))]


def describe_mail_event(ev: EmployeeEvent) -> Tuple[str, str, bool]:
    """Return ``(address, subject, is_outbound)`` parsed from a mail event line."""
    m = _EV_RE.search(ev.description)
    if not m:
        return "", "", ev.description.startswith("Outbound")
    return m.group(1), m.group(2), ev.description.startswith("Outbound")
