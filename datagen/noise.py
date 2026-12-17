"""Normal day-to-day behaviour: the background noise detectors must see through."""
from __future__ import annotations

import random
from datetime import date, datetime, timedelta

from . import config as C
from .events import EventLog
from .people import Person


def at(day: date, hour: float, rng: random.Random | None = None) -> datetime:
    """Datetime on `day` at fractional `hour` (IST)."""
    secs = int(hour * 3600)
    return datetime(day.year, day.month, day.day, tzinfo=C.IST) + timedelta(seconds=secs)


def work_hour(rng: random.Random) -> float:
    return min(17.9, max(9.0, rng.gauss(13.0, 2.4)))


def size_kb(rng: random.Random, ext: str) -> int:
    base = {"xlsx": 300, "pdf": 600, "docx": 150, "yaml": 8, "md": 12, "txt": 6}.get(ext, 100)
    return max(1, int(rng.lognormvariate(0, 0.8) * base))


def pick_file(rng: random.Random, p: Person, want_conf: bool | None = None):
    own = C.FOLDERS[p.department]
    pool = own if rng.random() < 0.72 else C.SHARED_FOLDERS
    if want_conf is True:
        pool = [f for f in own if f.sensitivity == "confidential"] or pool
    elif want_conf is False or not p.needs_confidential:
        pool = [f for f in pool if f.sensitivity != "confidential"] or C.SHARED_FOLDERS
    folder = rng.choice(pool)
    idx = rng.randint(1, folder.count)
    return f"{folder.prefix}{folder.stem}_{idx:03d}.{folder.ext}", folder


def file_event(log: EventLog, rng: random.Random, p: Person, ts: datetime, tag=None, **kw) -> None:
    path, folder = kw.pop("pick", None) or pick_file(rng, p)
    action = kw.pop("action", None) or rng.choices(["open", "download", "copy", "delete"], [86, 8, 4, 2])[0]
    log.add("file_access", ts, tag, employee_id=p.employee_id, device_id=p.device_id,
            file_path=path, sensitivity=folder.sensitivity, action=action,
            size_kb=size_kb(rng, path.rsplit(".", 1)[-1]))


COLLEAGUE_SUBJECTS = ["Re: Weekly sync", "Quick question", "Meeting notes", "FYI: schedule update",
                      "Lunch on Friday?", "Updated numbers", "Action items", "Re: Vendor follow-up"]
CLIENT_SUBJECTS = ["Quote follow-up", "Delivery schedule", "Invoice attached", "Re: Order #{n}", "Meeting confirmation"]
SAFE_ATTACH = ["notes.docx", "agenda.pdf", "schedule.xlsx", "summary.pdf", "meeting_minutes.docx"]
PRINT_DOCS = ["Meeting agenda.pdf", "Weekly report.pdf", "Shipping label.pdf", "Org chart.pdf",
              "Training slides.pdf", "Expense form.pdf", "Lunch menu.pdf"]


def email_event(log: EventLog, rng: random.Random, people: list[Person], p: Person, ts: datetime) -> None:
    if rng.random() < 0.5:
        sender = rng.choice(people) if rng.random() < 0.6 else None
        frm = sender.work_email if sender else f"orders@{rng.choice(C.CLIENT_DOMAINS)}"
        log.add("email", ts, employee_id=p.employee_id, direction="inbound", to_address=p.work_email,
                subject=rng.choice(COLLEAGUE_SUBJECTS), body_snippet=f"From {frm}: thanks, please see below.",
                attachment_name="", attachment_size_kb="")
        return
    internal = rng.random() < 0.65
    to = rng.choice([x for x in people if x is not p]).work_email if internal else \
        f"{rng.choice(['accounts', 'orders', 'purchasing'])}@{rng.choice(C.CLIENT_DOMAINS)}"
    subj = rng.choice(COLLEAGUE_SUBJECTS if internal else CLIENT_SUBJECTS).replace("{n}", str(rng.randint(1000, 9999)))
    att = rng.random() < 0.22
    log.add("email", ts, employee_id=p.employee_id, direction="outbound", to_address=to, subject=subj,
            body_snippet="Hi, sharing the update as discussed. Let me know if anything is unclear.",
            attachment_name=rng.choice(SAFE_ATTACH) if att else "",
            attachment_size_kb=rng.randint(40, 2500) if att else "")


def network_event(log: EventLog, rng: random.Random, p: Person, ts: datetime) -> None:
    domain, port = rng.choice(C.NORMAL_DOMAINS)
    big = rng.random() < 0.01  # rare benign larger upload
    log.add("network", ts, device_id=p.device_id, src_ip=p.ip, dst_ip=f"52.{rng.randint(90, 120)}.{rng.randint(1, 250)}.{rng.randint(1, 250)}",
            dst_domain=domain, bytes_out=rng.randint(20_000_000, 80_000_000) if big else int(rng.lognormvariate(11, 1.2)),
            protocol="HTTPS", port=port)


def backup_event(log: EventLog, rng: random.Random, p: Person, day: date, bytes_out: int | None = None, tag=None) -> None:
    ts = at(day, 1.0 + rng.random() * 1.0)
    log.add("network", ts, tag, device_id=p.device_id, src_ip=p.ip, dst_ip="10.20.99.5",
            dst_domain=C.BACKUP_DOMAIN, bytes_out=bytes_out or int(max(60, rng.gauss(180, 45)) * 1024 * 1024),
            protocol="SFTP", port=22)


def simulate_normal(log: EventLog, rng: random.Random, people: list[Person]) -> None:
    resign = C.RESIGNATION_DATE
    day = C.START
    while day <= C.END:
        weekend = day.weekday() >= 5
        for p in people:
            if p.employee_id == C.E_RESIGNER and day > resign:
                continue
            h = p.habits
            if day.weekday() < 5 or (p.employee_id in C.WEEKEND_WORKERS and rng.random() < 0.3):
                scale = 1.0 if not weekend else 0.25
                _work_day(log, rng, people, p, day, scale)
                if p.employee_id in C.EVENING_WORKERS and not weekend and rng.random() < 0.25:
                    _evening(log, rng, people, p, day)
            if not (p.employee_id == C.E_BACKUP_BIG and day == C.D2_DAY):
                backup_event(log, rng, p, day)
        day += timedelta(days=1)


def _work_day(log, rng, people, p: Person, day: date, scale: float) -> None:
    h = p.habits
    log.add("login", at(day, rng.uniform(8.7, 9.6)), employee_id=p.employee_id, device_id=p.device_id,
            ip=p.ip, success="true", location=C.OFFICE_LOCATION)
    if rng.random() < 0.04:  # typo'd password, then success
        t = at(day, rng.uniform(8.4, 8.69))
        log.add("login", t, employee_id=p.employee_id, device_id=p.device_id, ip=p.ip, success="false", location=C.OFFICE_LOCATION)
    for _ in range(max(0, int(rng.gauss(h.files_per_day, h.files_per_day * 0.3) * scale))):
        file_event(log, rng, p, at(day, work_hour(rng)))
    for _ in range(max(0, int(rng.gauss(h.emails_per_day, 2) * scale))):
        email_event(log, rng, people, p, at(day, work_hour(rng)))
    if rng.random() < h.print_prob * scale:
        for _ in range(rng.randint(1, 3)):
            log.add("print", at(day, work_hour(rng)), employee_id=p.employee_id, document_name=rng.choice(PRINT_DOCS),
                    pages=rng.randint(1, 14), sensitivity=rng.choices(["public", "internal"], [40, 60])[0])
    for _ in range(max(0, int(rng.gauss(10, 3) * scale))):
        network_event(log, rng, p, at(day, work_hour(rng)))
    if p.employee_id in C.REGISTERED_USB_OWNERS and rng.random() < 0.06 * scale:
        t = at(day, work_hour(rng))
        log.add("usb", t, employee_id=p.employee_id, device_id=p.device_id, usb_serial=p.usb_serial,
                action="insert", files_copied=0, size_mb=0, registered="true")
        log.add("usb", t + timedelta(minutes=1), employee_id=p.employee_id, device_id=p.device_id, usb_serial=p.usb_serial,
                action="copy", files_copied=rng.randint(1, 6), size_mb=rng.randint(1, 40), registered="true")


def _evening(log, rng, people, p: Person, day: date) -> None:
    for _ in range(rng.randint(2, 6)):
        file_event(log, rng, p, at(day, rng.uniform(18.5, 21.0)), pick=pick_file(rng, p, want_conf=False), action="open")
    email_event(log, rng, people, p, at(day, rng.uniform(18.5, 20.5)))
