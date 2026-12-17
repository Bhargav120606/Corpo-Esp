"""CP2 mail layer: phishing campaign, CEO fraud, decoys, noise mail and email_meta.csv.

Runs AFTER all CP1 generation and uses its own RNG, so every existing row, id and random draw stays
identical. New rows are appended to emails.csv with ids that continue after the highest existing id.
Click and report facts exist only in email_meta.csv (there is no click event row).
"""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from . import config as C
from .events import EventLog
from .noise import COLLEAGUE_SUBJECTS, CLIENT_SUBJECTS, at
from .people import Person

META_COLUMNS = ["event_id", "from_address", "display_name", "reply_to", "link_text", "link_url",
                "spf", "dkim", "clicked", "clicked_at", "reported"]
EMAIL_COLUMNS = ["event_id", "timestamp", "employee_id", "direction", "to_address", "subject",
                 "body_snippet", "attachment_name", "attachment_size_kb"]

CAMPAIGN_DAY = date(2026, 12, 4)
CEO_DAY = date(2026, 12, 8)
CAMPAIGN_SENDER = f"it-support@{C.PHISH_DOMAIN}"
CAMPAIGN_SUBJECT = "Your password expires today, verify now"
CAMPAIGN_LINK_TEXT = f"https://portal.{C.COMPANY_DOMAIN}/verify"
CAMPAIGN_LINK_URL = f"https://portal.{C.PHISH_DOMAIN}/verify"
# Existing CP1 phishing mail to Pam Beesly (E016) is reused as the first email of the campaign.
CAMPAIGN_RECIPIENTS = ["E016", "E014", "E018", "E003", "E009", "E020", "E024", "E029"]
SECOND_CLICKER = "E014"      # Gabe Lewis, Accountant
REPORTER = "E018"            # Clark Green, Support Engineer
CEO_RECIPIENT = "E013"       # Erin Hannon, Finance Analyst
CEO_DOMAIN = "dundermifflin-corp.example"
CEO_REPLY_TO = "michael.scott@dundermifflin-ceo.example"


@dataclass
class _Row:
    ts: datetime
    employee_id: str
    direction: str
    to_address: str
    subject: str
    body: str
    from_address: str
    display_name: str
    reply_to: str = ""
    link_text: str = ""
    link_url: str = ""
    spf: str = "pass"
    dkim: str = "pass"
    clicked: int = 0
    clicked_at: str = ""
    reported: int = 0
    attachment_name: str = ""
    attachment_kb: object = ""
    tag: str = ""              # P-1, P-2, P-D1.. never written to CSV
    event_id: str = ""


@dataclass
class MailResult:
    email_rows: list[dict] = field(default_factory=list)   # new rows for emails.csv
    meta_rows: list[dict] = field(default_factory=list)    # one per row of the FINAL emails.csv
    truth: list[dict] = field(default_factory=list)


def _pretty_name(addr: str, by_addr: dict[str, Person]) -> str:
    if addr in by_addr:
        return by_addr[addr].name
    local, domain = addr.split("@")
    if "." in local:
        return local.replace(".", " ").title()
    return f"{local.title()} at {domain.split('.')[0].title()}"


def _body_from(body: str) -> str | None:
    if body.startswith("From ") and ":" in body:
        return body[5:body.index(":")].strip()
    return None


def _existing_meta(log: EventLog, people: list[Person]) -> list[dict]:
    by_id = {p.employee_id: p for p in people}
    by_addr = {p.work_email: p for p in people}
    metas = []
    for ev in log.events:
        if ev.source != "email":
            continue
        f = ev.fields
        m = {"event_id": ev.event_id, "from_address": "", "display_name": "", "reply_to": "", "link_text": "", "link_url": "",
             "spf": "pass", "dkim": "pass", "clicked": 0, "clicked_at": "", "reported": 0}
        if f["direction"] == "outbound":
            p = by_id[f["employee_id"]]
            m["from_address"], m["display_name"] = p.work_email, p.name
        else:
            frm = _body_from(f["body_snippet"]) or f"noreply@{C.COMPANY_DOMAIN}"
            m["from_address"], m["display_name"] = frm, _pretty_name(frm, by_addr)
        if ev.tag == "GT-3" and f["subject"] == CAMPAIGN_SUBJECT:
            # the reused CP1 phishing mail: attach the campaign metadata to the existing event
            click = ev.ts + timedelta(minutes=2)   # CP1 network log: device contacts the look-alike domain 2 min later
            m.update(from_address=CAMPAIGN_SENDER, display_name="IT Support", link_text=CAMPAIGN_LINK_TEXT,
                     link_url=CAMPAIGN_LINK_URL, spf="fail", dkim="fail", clicked=1, clicked_at=click.isoformat())
        metas.append(m)
    return metas


def _campaign_rows(rng: random.Random, by_id: dict[str, Person], existing_id: str) -> list[_Row]:
    rows = []
    body = f"From {CAMPAIGN_SENDER}: Your password expires today. Verify now to keep access."
    others = [e for e in CAMPAIGN_RECIPIENTS if e != "E016"]
    for i, eid in enumerate(others):
        ts = at(CAMPAIGN_DAY, 9.0 + (i * 3.4 + rng.uniform(0, 1.5)) / 60 * 1.0)
        r = _Row(ts, eid, "inbound", by_id[eid].work_email, CAMPAIGN_SUBJECT, body, CAMPAIGN_SENDER, "IT Support",
                 link_text=CAMPAIGN_LINK_TEXT, link_url=CAMPAIGN_LINK_URL, spf="fail", dkim="fail", tag="P-1")
        if eid == SECOND_CLICKER:
            r.clicked, r.clicked_at = 1, (ts + timedelta(minutes=31)).isoformat()
        if eid == REPORTER:
            r.reported = 1
        rows.append(r)
    return rows


def _ceo_row(by_id: dict[str, Person]) -> _Row:
    body = (f"From michael.scott@{CEO_DOMAIN}: URGENT. I need the Scranton bid file sent to me within the hour, "
            "it is for a meeting I cannot discuss. Do not talk to anyone about this. Reply to me directly.")
    return _Row(at(CEO_DAY, 10.33), CEO_RECIPIENT, "inbound", by_id[CEO_RECIPIENT].work_email,
                "Urgent: need the Scranton bid file now", body, f"michael.scott@{CEO_DOMAIN}", "Michael Scott",
                reply_to=CEO_REPLY_TO, spf="fail", dkim="fail", reported=1, tag="P-2")


def _decoy_rows(by_id: dict[str, Person]) -> list[_Row]:
    d = C.COMPANY_DOMAIN
    return [
        _Row(at(date(2026, 12, 3), 15.08), "E022", "inbound", by_id["E022"].work_email,
             "Urgent: scheduled maintenance tonight",
             f"From it-support@{d}: URGENT: scheduled maintenance tonight 22:00 to 23:30. Save your work and log off immediately. Action required, see the notice.",
             f"it-support@{d}", "IT Support", link_text=f"portal.{d}/maintenance", link_url=f"https://portal.{d}/maintenance", tag="P-D1"),
        _Row(at(date(2026, 12, 5), 11.33), "E025", "inbound", by_id["E025"].work_email,
             "Limited time offer: 20% off staples this week",
             "From news@staplerco.example: Limited time offer! Order now and save 20% on staples and binders. Offer ends Friday.",
             "news@staplerco.example", "StaplerCo Newsletter", link_text="staplerco.example/offers",
             link_url="https://staplerco.example/offers", tag="P-D2"),
        _Row(at(date(2026, 12, 9), 14.67), "E010", "inbound", by_id["E010"].work_email,
             "Fwd: Quarterly review pack",
             f"From michael.scott@{d}: Forwarding this for your review, thanks. Mike",
             f"michael.scott@{d}", "Mike (Regional Manager)", tag="P-D3"),
    ]


def _noise_rows(rng: random.Random, people: list[Person], n: int = 50) -> list[_Row]:
    by_id = {p.employee_id: p for p in people}
    active = [p for p in people if p.status == "active"]
    days = [C.START + timedelta(days=i) for i in range((C.END - C.START).days + 1)]
    days = [x for x in days if x.weekday() < 5]
    vendors = ["staplerco.example", "primestationery.example", "vancepaper.example", "scrantonbiz.example", "lackawanna.example", "officedepotly.example"]
    kinds = ["internal_in"] * 18 + ["internal_out"] * 12 + ["client_out"] * 8 + ["vendor_in"] * 8 + ["client_in"] * 4
    assert len(kinds) == n
    urgent_subjects = ["Urgent: approve the quote by EOD", "Action required: timesheets due today", "Urgent: client call moved to 3 PM"]
    rows: list[_Row] = []
    for k, kind in enumerate(kinds):
        p = rng.choice(active)
        ts = at(rng.choice(days), rng.uniform(9, 17.5))
        if kind == "internal_in":
            s = rng.choice([x for x in active if x is not p])
            subj = rng.choice(urgent_subjects) if k % 6 == 0 else rng.choice(COLLEAGUE_SUBJECTS)
            body = f"From {s.work_email}: " + ("Need your input today, thanks." if k % 6 == 0 else "thanks, please see below.")
            rows.append(_Row(ts, p.employee_id, "inbound", p.work_email, subj, body, s.work_email, s.name))
        elif kind in ("internal_out", "client_out"):
            if kind == "internal_out":
                to = rng.choice([x for x in active if x is not p]).work_email
                subj = rng.choice(COLLEAGUE_SUBJECTS)
            else:
                to = f"{rng.choice(['accounts', 'orders', 'purchasing'])}@{rng.choice(C.CLIENT_DOMAINS)}"
                subj = rng.choice(CLIENT_SUBJECTS).replace("{n}", str(rng.randint(1000, 9999)))
            att = rng.random() < 0.2
            rows.append(_Row(ts, p.employee_id, "outbound", to, subj, "Hi, sharing the update as discussed. Let me know if anything is unclear.",
                             p.work_email, p.name, attachment_name="summary.pdf" if att else "",
                             attachment_kb=rng.randint(40, 2000) if att else ""))
        elif kind == "vendor_in":
            v = rng.choice(vendors)
            frm = f"{rng.choice(['news', 'billing', 'orders'])}@{v}"
            tracking = k % 4 == 0
            text = f"{v}/catalogue"
            url = f"https://{'click.' if tracking else ''}{v}/{'r/8F3A' if tracking else 'catalogue'}"
            rows.append(_Row(ts, p.employee_id, "inbound", p.work_email, rng.choice(["Our new catalogue is out", "Special offer on paper this month", "Invoice reminder"]),
                             f"From {frm}: Please find our latest catalogue and prices. Special offer valid this month.", frm,
                             _pretty_name(frm, {}), link_text=text, link_url=url))
        else:
            frm = f"{rng.choice(['accounts', 'orders'])}@{rng.choice(C.CLIENT_DOMAINS)}"
            rows.append(_Row(ts, p.employee_id, "inbound", p.work_email, rng.choice(CLIENT_SUBJECTS).replace("{n}", str(rng.randint(1000, 9999))),
                             f"From {frm}: Confirming the details of our last conversation.", frm, _pretty_name(frm, {})))
    return rows


def build_mail(log: EventLog, people: list[Person], seed: int) -> MailResult:
    """Return new email rows, meta rows for every email row, and ground truth entries."""
    rng = random.Random(seed * 1000 + 2)      # independent of the CP1 RNG
    by_id = {p.employee_id: p for p in people}
    existing_meta = _existing_meta(log, people)
    phish_old = next(m for m in existing_meta if m["from_address"] == CAMPAIGN_SENDER)

    new = _campaign_rows(rng, by_id, phish_old["event_id"]) + [_ceo_row(by_id)] + _decoy_rows(by_id) + _noise_rows(rng, people)
    new.sort(key=lambda r: (r.ts, r.employee_id, r.subject))
    next_n = max(int(e.event_id[2:]) for e in log.events) + 1
    for r in new:
        r.event_id = f"e-{next_n:05d}"
        next_n += 1

    res = MailResult()
    res.meta_rows = list(existing_meta)
    for r in new:
        res.email_rows.append({"event_id": r.event_id, "timestamp": r.ts.isoformat(), "employee_id": r.employee_id,
                               "direction": r.direction, "to_address": r.to_address, "subject": r.subject,
                               "body_snippet": r.body, "attachment_name": r.attachment_name,
                               "attachment_size_kb": r.attachment_kb})
        res.meta_rows.append({"event_id": r.event_id, "from_address": r.from_address, "display_name": r.display_name,
                              "reply_to": r.reply_to, "link_text": r.link_text, "link_url": r.link_url, "spf": r.spf,
                              "dkim": r.dkim, "clicked": r.clicked, "clicked_at": r.clicked_at, "reported": r.reported})
    ids = {t: [r.event_id for r in new if r.tag == t] for t in ("P-1", "P-2", "P-D1", "P-D2", "P-D3")}
    p1 = [phish_old["event_id"]] + ids["P-1"]
    res.truth = [
        {"case_id": "P-1", "is_decoy": False, "story_role": "phishing_campaign", "culprit_employee_id": None,
         "method": "phishing campaign from look-alike domain", "event_ids": p1, "email_event_ids": p1,
         "clicked_employee_ids": ["E016", SECOND_CLICKER], "reported_employee_ids": [REPORTER],
         "description": "Fake IT email 'Your password expires today, verify now' from it-support@dundermifflin-helpdesk.example to 8 employees on 4 Dec. "
                        "Display name 'IT Support', SPF and DKIM fail, link text shows the real domain but the url goes to the look-alike. "
                        "Two employees clicked (E016, E014), one reported (E018). Clickers are victims to support."},
        {"case_id": "P-2", "is_decoy": False, "story_role": "impersonation", "culprit_employee_id": None,
         "method": "CEO fraud from look-alike domain", "event_ids": ids["P-2"], "email_event_ids": ids["P-2"],
         "clicked_employee_ids": [], "reported_employee_ids": [CEO_RECIPIENT],
         "description": "On 8 Dec a mail with display name 'Michael Scott' from michael.scott@dundermifflin-corp.example urgently asks finance employee E013 for the "
                        "Scranton bid file. Reply-to is a second look-alike address. SPF and DKIM fail. The file was not sent and the mail was reported."},
        {"case_id": "P-D1", "is_decoy": True, "story_role": "decoy", "culprit_employee_id": None, "method": "real internal IT notice with urgency words",
         "event_ids": ids["P-D1"], "email_event_ids": ids["P-D1"], "clicked_employee_ids": [], "reported_employee_ids": [],
         "description": "Genuine maintenance notice from it-support@dundermifflin.example, SPF and DKIM pass, link matches the company domain."},
        {"case_id": "P-D2", "is_decoy": True, "story_role": "decoy", "culprit_employee_id": None, "method": "real vendor newsletter with sales wording",
         "event_ids": ids["P-D2"], "email_event_ids": ids["P-D2"], "clicked_employee_ids": [], "reported_employee_ids": [],
         "description": "StaplerCo newsletter with 'Limited time offer' wording, SPF and DKIM pass, link matches the sender domain."},
        {"case_id": "P-D3", "is_decoy": True, "story_role": "decoy", "culprit_employee_id": None, "method": "real forward with nickname display name",
         "event_ids": ids["P-D3"], "email_event_ids": ids["P-D3"], "clicked_employee_ids": [], "reported_employee_ids": [],
         "description": "Real forward from Michael's correct address with the display name 'Mike (Regional Manager)'. Name differs, address is right, SPF and DKIM pass."},
    ]
    return res
