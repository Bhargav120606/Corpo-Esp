"""Entry point: python -m datagen.generate --out data/generated --seed 42"""
from __future__ import annotations

import argparse
import csv
import json
import random
import re
from pathlib import Path

from . import config as C
from .cases import plant_all
from .domains import COLUMNS as DOMAIN_COLUMNS, domain_rows
from .events import COLUMNS, FILES, PREFIX, EventLog
from .mail import META_COLUMNS, build_mail
from .noise import simulate_normal
from .people import Person, build_people
from .story import build_story
from .story2 import CH2_INVOLVED, chapter2

GROUND_TRUTH = [
    ("GT-1", False, "insider", C.E_RESIGNER, "resigning employee bulk download, email to personal address, print",
     "Sales rep downloads 312 confidential client and pricing files at ~02:10-02:41, emails 3 attachments to their own "
     "personal address next morning, prints the client list (46 pages) at 19:30, and leaves the company on 6 Dec. A PaperPlex recruiter email on 27 Nov and an 'off the record' reply precede it."),
    ("GT-2", False, "insider", C.E_FINANCE_THIEF, "unregistered USB copy",
     "Finance analyst inserts a never-seen, unregistered USB at ~19:40 and copies ~1.2 GB of /finance/bid-2026/ (confidential). A friendly PaperPlex email asking for 'the Scranton numbers' arrived 2 days earlier."),
    ("GT-3", False, "victim", C.E_ADMIN, "stolen account and network exfiltration",
     "IT admin is a victim: a phishing email on 4 Dec led to account takeover. 6 failed logins from a foreign IP at 03:00, then a successful login, then ~885 MB leaves the "
     "admin's device at ~03:20 to the unknown domain paper-share-drop.example."),
    ("D-1", True, "decoy", None, "legitimate bulk download",
     "Sales manager bulk-downloads 200 files at 11:00 on a weekday for the quarterly review. Business hours, expected role, no exfiltration."),
    ("D-2", True, "decoy", None, "oversized approved backup",
     "The nightly approved backup is unusually large one night (1.5 GB) but goes to the approved backup domain."),
]


def write_csv(path: Path, columns: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=columns, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def validate(people: list[Person], log: EventLog) -> None:
    ids = [e.event_id for e in log.events]
    assert len(ids) == len(set(ids)), "duplicate event ids"
    assert all(re.fullmatch(r"[feupln]-\d{5}", i) for i in ids), "bad event id format"
    assert len(ids) < 100_000, "too many events for 5-digit ids"
    devices = {p.device_id for p in people}
    emp = {p.employee_id for p in people}
    for e in log.events:
        if "device_id" in e.fields:
            assert e.fields["device_id"] in devices, e
        if "employee_id" in e.fields:
            assert e.fields["employee_id"] in emp, e
    assert len(devices) == len(people)
    resigned = [p for p in people if p.status == "resigned"]
    assert any(p.employee_id == C.E_RESIGNER and p.resignation_date for p in resigned)


def generate(out: Path, seed: int) -> dict:
    rng = random.Random(seed)
    people = build_people(rng)
    log = EventLog()
    simulate_normal(log, rng, people)
    plant_all(log, rng, people)
    log.finalize()
    validate(people, log)
    mail = build_mail(log, people, seed)      # CP2: after all CP1 generation, own RNG

    out.mkdir(parents=True, exist_ok=True)
    write_csv(out / "employees.csv",
              ["employee_id", "name", "department", "role", "device_id", "personal_email", "status", "resignation_date"],
              [{k: getattr(p, k) for k in ("employee_id", "name", "department", "role", "device_id",
                                           "personal_email", "status", "resignation_date")} for p in people])
    counts = {}
    for source, fname in FILES.items():
        rows = log.rows(source)
        if source == "email":
            rows = rows + mail.email_rows     # CP2: appended after all CP1 rows, old rows unchanged
        counts[fname] = len(rows)
        write_csv(out / fname, COLUMNS[source], rows)

    truth = [{"case_id": cid, "is_decoy": decoy, "story_role": role, "culprit_employee_id": culprit, "method": method,
              "event_ids": log.ids_for(cid), "description": desc} for cid, decoy, role, culprit, method, desc in GROUND_TRUTH]
    truth += mail.truth
    (out / "ground_truth.json").write_text(json.dumps(truth, indent=2) + "\n", encoding="utf-8")
    counts["ground_truth.json"] = len(truth)
    write_csv(out / "email_meta.csv", META_COLUMNS, mail.meta_rows)
    counts["email_meta.csv"] = len(mail.meta_rows)
    write_csv(out / "domains.csv", DOMAIN_COLUMNS, domain_rows())
    counts["domains.csv"] = len(domain_rows())
    story = build_story()
    for c in story["characters"]:
        if c["employee_id"] in CH2_INVOLVED:
            c["stance"], c["secret"] = CH2_INVOLVED[c["employee_id"]]
    story.update(chapter2())
    (out / "story.json").write_text(json.dumps(story, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    counts["story.json"] = len(C.EMPLOYEES)
    return counts


def main() -> None:
    ap = argparse.ArgumentParser(description="Generate synthetic Dunder Mifflin activity logs.")
    ap.add_argument("--out", default="data/generated")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    counts = generate(Path(args.out), args.seed)
    for name, n in counts.items():
        print(f"{name:20s} {n:6d}")


if __name__ == "__main__":
    main()
