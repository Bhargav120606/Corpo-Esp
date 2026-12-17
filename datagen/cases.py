"""Planted leak cases (GT-1..GT-3), decoys (D-1, D-2) and harmless oddities."""
from __future__ import annotations

import random
from datetime import timedelta

from . import config as C
from .events import EventLog
from .noise import at, backup_event, email_event, file_event, size_kb
from .people import Person

MB = 1024 * 1024
FOREIGN_IP = "185.220.101.47"


def _by_id(people: list[Person]) -> dict[str, Person]:
    return {p.employee_id: p for p in people}


def _spread(rng: random.Random, day, start_h: float, end_h: float, n: int):
    return sorted(at(day, rng.uniform(start_h, end_h)) for _ in range(n))


def gt1_resigning_rep(log: EventLog, rng: random.Random, p: Person) -> None:
    tag = "GT-1"
    clients = rng.sample(range(1, 401), 230)
    pricing = rng.sample(range(1, 121), 82)
    paths = [(f"/sales/clients/client_{i:03d}.xlsx", "clients") for i in clients] + \
            [(f"/sales/pricing/price_sheet_{i:03d}.xlsx", "pricing") for i in pricing]
    rng.shuffle(paths)
    for (path, _), ts in zip(paths, _spread(rng, C.GT1_DAY, 2 + 10 / 60, 2 + 40 / 60, len(paths))):
        log.add("file_access", ts, tag, employee_id=p.employee_id, device_id=p.device_id, file_path=path,
                sensitivity="confidential", action="download", size_kb=size_kb(rng, "xlsx"))
    for hh, mm, name, kb, subj in [
        (9, 12, "client_list_master.xlsx", 2150, "Client list"),
        (9, 15, "price_plan_2027.xlsx", 980, "Price plan"),
        (9, 19, "bid_proposal_final.docx", 1420, "Bid proposal"),
    ]:
        log.add("email", at(C.GT1_DAY, hh + mm / 60), tag, employee_id=p.employee_id, direction="outbound",
                to_address=p.personal_email, subject=subj, body_snippet="For my reference.",
                attachment_name=name, attachment_size_kb=kb)
    log.add("print", at(C.GT1_DAY, 19.5), tag, employee_id=p.employee_id, document_name="Client List - Master.xlsx",
            pages=46, sensitivity="confidential")


def gt1_clues(log: EventLog, p: Person) -> None:
    tag = "GT-1"
    log.add("email", at(C.GT1_CLUE_DAY, 10.4), tag, employee_id=p.employee_id, direction="inbound", to_address=p.work_email,
            subject="An exciting opportunity at PaperPlex",
            body_snippet="From talent@paperplex.example: We admire your client relationships. Would you be open to a conversation about a senior role?",
            attachment_name="", attachment_size_kb="")
    log.add("email", at(C.GT1_CLUE_DAY, 12.1), tag, employee_id=p.employee_id, direction="outbound",
            to_address=f"talent@{C.PAPERPLEX_DOMAIN}", subject="Re: An exciting opportunity at PaperPlex",
            body_snippet="Interested. Can we talk off the record? Please use my personal email.",
            attachment_name="", attachment_size_kb="")


def gt2_clue(log: EventLog, p: Person) -> None:
    log.add("email", at(C.GT2_CLUE_DAY, 11.2), "GT-2", employee_id=p.employee_id, direction="inbound", to_address=p.work_email,
            subject="Long time no see!",
            body_snippet=f"From sam.carter@{C.PAPERPLEX_DOMAIN}: Hey, great to catch up last month! Any chance you could share the Scranton numbers? Coffee is on me.",
            attachment_name="", attachment_size_kb="")


def gt3_clues(log: EventLog, rng: random.Random, p: Person) -> None:
    tag = "GT-3"
    ts = at(C.GT3_CLUE_DAY, 15.2)
    log.add("email", ts, tag, employee_id=p.employee_id, direction="inbound", to_address=p.work_email,
            subject="Your password expires today, verify now",
            body_snippet=f"From it-support@{C.PHISH_DOMAIN}: Your password expires today. Verify now to keep access.",
            attachment_name="", attachment_size_kb="")
    log.add("network", ts + timedelta(minutes=2), tag, device_id=p.device_id, src_ip=p.ip, dst_ip="203.0.113.45",
            dst_domain=C.PHISH_DOMAIN, bytes_out=18_432, protocol="HTTPS", port=443)


def gt2_usb_copy(log: EventLog, rng: random.Random, p: Person) -> None:
    tag, serial = "GT-2", "USB-UNK-7F3A9C21"
    log.add("usb", at(C.GT2_DAY, 19 + 40 / 60), tag, employee_id=p.employee_id, device_id=p.device_id,
            usb_serial=serial, action="insert", files_copied=0, size_mb=0, registered="false")
    for i, (mm, files, mb) in enumerate([(42, 150, 400), (47, 130, 395), (52, 170, 415)]):
        log.add("usb", at(C.GT2_DAY, 19 + mm / 60), tag, employee_id=p.employee_id, device_id=p.device_id,
                usb_serial=serial, action="copy", files_copied=files, size_mb=mb, registered="false")
    for ts, i in zip(_spread(rng, C.GT2_DAY, 19 + 41 / 60, 19 + 55 / 60, 48), rng.sample(range(1, 151), 48)):
        log.add("file_access", ts, tag, employee_id=p.employee_id, device_id=p.device_id,
                file_path=f"/finance/bid-2026/bid_costing_{i:03d}.xlsx", sensitivity="confidential",
                action="copy", size_kb=size_kb(rng, "xlsx"))


def gt3_stolen_account(log: EventLog, rng: random.Random, p: Person) -> None:
    tag = "GT-3"
    for k in range(6):
        log.add("login", at(C.GT3_DAY, 3.0 + k * 8 / 3600), tag, employee_id=p.employee_id, device_id=p.device_id,
                ip=FOREIGN_IP, success="false", location="Bucharest, RO")
    log.add("login", at(C.GT3_DAY, 3 + 2 / 60), tag, employee_id=p.employee_id, device_id=p.device_id,
            ip=FOREIGN_IP, success="true", location="Bucharest, RO")
    for mm, mb in [(20, 340), (22, 310), (25, 235)]:
        log.add("network", at(C.GT3_DAY, 3 + mm / 60), tag, device_id=p.device_id, src_ip=p.ip,
                dst_ip="198.51.100.77", dst_domain=C.LEAK_DOMAIN, bytes_out=mb * MB, protocol="HTTPS", port=443)


def d1_manager_bulk_download(log: EventLog, rng: random.Random, p: Person, colleague: Person) -> None:
    tag = "D-1"
    clients = rng.sample(range(1, 401), 120)
    pricing = rng.sample(range(1, 121), 80)
    paths = [f"/sales/clients/client_{i:03d}.xlsx" for i in clients] + [f"/sales/pricing/price_sheet_{i:03d}.xlsx" for i in pricing]
    rng.shuffle(paths)
    for path, ts in zip(paths, _spread(rng, C.D1_DAY, 11.0, 11.25, len(paths))):
        log.add("file_access", ts, tag, employee_id=p.employee_id, device_id=p.device_id, file_path=path,
                sensitivity="confidential", action="download", size_kb=size_kb(rng, "xlsx"))
    log.add("email", at(C.D1_DAY, 11.5), tag, employee_id=p.employee_id, direction="outbound",
            to_address=colleague.work_email, subject="Quarterly review pack",
            body_snippet="Pulling the client and pricing files together for the quarterly review.",
            attachment_name="q4_review_pack.pdf", attachment_size_kb=3200)


def d2_big_backup(log: EventLog, rng: random.Random, p: Person) -> None:
    backup_event(log, rng, p, C.D2_DAY, bytes_out=1536 * MB, tag="D-2")


def harmless_oddities(log: EventLog, rng: random.Random, people: list[Person]) -> None:
    by = _by_id(people)
    late = by[C.E_LATE]
    day = C.START + timedelta(days=10)  # Thu 26 Nov
    for ts in _spread(rng, day, 21.5, 22.7, 8):
        file_event(log, rng, late, ts, action="open", pick=_internal_pick(rng, late))
    log.add("email", at(day, 22.2), employee_id=late.employee_id, direction="outbound",
            to_address=by["E010"].work_email, subject="Month-end reconciliation", body_snippet="Finished late tonight, numbers attached.",
            attachment_name="reconciliation.xlsx", attachment_size_kb=410)
    pm = by[C.E_PERSONAL_MAIL]
    log.add("email", at(C.START + timedelta(days=4), 12.7), employee_id=pm.employee_id, direction="outbound",
            to_address=pm.personal_email, subject="Diwali party photos", body_snippet="Photos from the office party.",
            attachment_name="party_photos.zip", attachment_size_kb=1800)
    hotel = by[C.E_HOTEL]
    log.add("login", at(C.START + timedelta(days=9), 8.7), employee_id=hotel.employee_id, device_id=hotel.device_id,
            ip="49.37.112.20", success="true", location="Pune, IN (hotel)")


def _internal_pick(rng, p):
    folder = next(f for f in C.FOLDERS[p.department] if f.sensitivity == "internal")
    return f"{folder.prefix}{folder.stem}_{rng.randint(1, folder.count):03d}.{folder.ext}", folder


def plant_all(log: EventLog, rng: random.Random, people: list[Person]) -> None:
    by = _by_id(people)
    gt1_resigning_rep(log, rng, by[C.E_RESIGNER])
    gt1_clues(log, by[C.E_RESIGNER])
    gt2_clue(log, by[C.E_FINANCE_THIEF])
    gt3_clues(log, rng, by[C.E_ADMIN])
    gt2_usb_copy(log, rng, by[C.E_FINANCE_THIEF])
    gt3_stolen_account(log, rng, by[C.E_ADMIN])
    d1_manager_bulk_download(log, rng, by[C.E_SALES_MANAGER], by["E010"])
    d2_big_backup(log, rng, by[C.E_BACKUP_BIG])
    harmless_oddities(log, rng, people)
