"""Employee roster and per-person habits."""
from __future__ import annotations

import random
from dataclasses import dataclass, field

from . import config as C


@dataclass
class Habits:
    files_per_day: float
    emails_per_day: float
    print_prob: float


@dataclass
class Person:
    employee_id: str
    name: str
    department: str
    role: str
    device_id: str
    ip: str
    personal_email: str
    work_email: str
    needs_confidential: bool
    habits: Habits
    usb_serial: str
    status: str = "active"
    resignation_date: str = ""


def build_people(rng: random.Random) -> list[Person]:
    people = []
    for i, (name, dept, role) in enumerate(C.EMPLOYEES, start=1):
        first, last = name.lower().split()[0], name.lower().split()[-1]
        p = Person(
            employee_id=f"E{i:03d}", name=name, department=dept, role=role, device_id=f"D{i:03d}",
            ip=f"10.20.{C.DEPARTMENTS.index(dept) + 1}.{10 + i}",
            personal_email=f"{first}.{last}{rng.randint(10, 99)}@mailbox.example",
            work_email=f"{first}.{last}@{C.COMPANY_DOMAIN}",
            needs_confidential=any(k in role for k in C.CONF_ROLES_KEYWORDS) or dept == "HR" and "Manager" in role,
            habits=Habits(files_per_day=rng.uniform(8, 24), emails_per_day=rng.uniform(3, 10), print_prob=rng.uniform(0.05, 0.3)),
            usb_serial=f"USB-REG-{i:03d}",
        )
        people.append(p)
    resigner = next(p for p in people if p.employee_id == C.E_RESIGNER)
    resigner.status, resigner.resignation_date = "resigned", C.RESIGNATION_DATE.isoformat()
    return people
