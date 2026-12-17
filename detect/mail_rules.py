"""Transparent rule-based phishing and impersonation signals for emails."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date
from typing import Any

import pandas as pd

from detect.loader import LogDataset

COMPANY_DOMAIN = "dundermifflin.example"

# Common legitimate nicknames mapped to canonical first names.
NICKNAME_ALIASES: dict[str, set[str]] = {
    "michael": {"mike", "mikey"},
    "robert": {"rob", "bob", "bobby"},
    "william": {"will", "bill", "billy"},
    "richard": {"rick", "dick", "rich"},
    "james": {"jim", "jimmy"},
    "joseph": {"joe", "joey"},
    "thomas": {"tom", "tommy"},
    "katherine": {"kate", "katie", "kathy"},
    "elizabeth": {"liz", "beth", "betty"},
    "dwight": {"d"},
}


@dataclass(frozen=True)
class MailSignal:
    """Single explainable email detection signal."""

    name: str
    weight: float
    detail: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "weight": round(float(self.weight), 4),
            "detail": self.detail,
        }


def extract_domain(address_or_url: str) -> str:
    """Extract lowercase domain from an email address, URL, or host string."""
    raw = str(address_or_url or "").strip().lower()
    if not raw:
        return ""
    if "@" in raw and "://" not in raw:
        raw = raw.rsplit("@", 1)[1]
    raw = re.sub(r"^https?://", "", raw)
    raw = raw.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
    raw = raw.split(":", 1)[0]
    return raw.strip(" .>,;\"'")


def _domain_label(domain: str) -> str:
    """Return the main label before the TLD (for example 'dundermifflin' from 'dundermifflin.example')."""
    if "." in domain:
        return domain.rsplit(".", 1)[0]
    return domain


def _normalize_homoglyphs(text: str) -> str:
    """Normalize common visual spoofing substitutions."""
    return (
        text.lower()
        .replace("rn", "m")
        .replace("vv", "w")
        .replace("0", "o")
        .replace("1", "i")
        .replace("l", "i")
    )


def _edit_distance(a: str, b: str) -> int:
    """Compute Levenshtein edit distance between two strings."""
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ch_a in enumerate(a, start=1):
        curr = [i]
        for j, ch_b in enumerate(b, start=1):
            cost = 0 if ch_a == ch_b else 1
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


def _is_company_lookalike(domain: str) -> bool:
    """Check whether a domain resembles COMPANY_DOMAIN without being identical."""
    if not domain or domain == COMPANY_DOMAIN:
        return False
    base_label = _domain_label(COMPANY_DOMAIN)
    cand_label = _domain_label(domain)
    if not cand_label:
        return False
    if base_label in cand_label:
        return True
    if _normalize_homoglyphs(cand_label) == _normalize_homoglyphs(base_label):
        return True
    return 1 <= _edit_distance(cand_label, base_label) <= 3


def _parse_sender_from_snippet(snippet: str) -> str:
    match = re.match(r"^\s*From\s+([^:\s]+@[^:\s]+)\s*:", str(snippet or ""), re.IGNORECASE)
    return match.group(1).strip().lower() if match else ""


def build_trusted_domains(dataset: LogDataset) -> set[str]:
    """Build trusted domains from company domain, frequent email partners, and mature domains.csv rows."""
    trusted: set[str] = {COMPANY_DOMAIN}

    domain_counts: dict[str, int] = {}
    if not dataset.emails.empty:
        for _, row in dataset.emails.iterrows():
            to_dom = extract_domain(row.get("to_address", ""))
            if to_dom and not _is_company_lookalike(to_dom):
                domain_counts[to_dom] = domain_counts.get(to_dom, 0) + 1
            snip_dom = extract_domain(_parse_sender_from_snippet(row.get("body_snippet", "")))
            if snip_dom and not _is_company_lookalike(snip_dom):
                domain_counts[snip_dom] = domain_counts.get(snip_dom, 0) + 1

    # Vendors appearing in 3+ regular emails that do not look like company spoofs are trusted.
    for dom, count in domain_counts.items():
        if count >= 3 and not _is_company_lookalike(dom):
            trusted.add(dom)

    # Also include established domains from domains.csv (exclude lookalikes and recently registered ones).
    if not dataset.domains.empty:
        ref_date = date(2026, 12, 15)
        if not dataset.emails.empty and "timestamp" in dataset.emails.columns:
            max_ts = pd.to_datetime(dataset.emails["timestamp"], errors="coerce").max()
            if pd.notna(max_ts):
                ref_date = max_ts.date()
        for _, row in dataset.domains.iterrows():
            dom = extract_domain(row.get("domain", ""))
            if not dom or _is_company_lookalike(dom):
                continue
            reg_raw = str(row.get("registered_date", "")).strip()[:10]
            try:
                reg_dt = date.fromisoformat(reg_raw)
            except ValueError:
                continue
            if (ref_date - reg_dt).days > 30 and domain_counts.get(dom, 0) >= 1:
                trusted.add(dom)

    return trusted


def build_employee_directory(dataset: LogDataset) -> dict[str, dict[str, str]]:
    """Index employees by lowercase full name and expected company local-part."""
    by_name: dict[str, dict[str, str]] = {}
    if dataset.employees.empty:
        return by_name
    for _, row in dataset.employees.iterrows():
        full_name = str(row.get("name", "")).strip()
        if not full_name:
            continue
        parts = [p.lower() for p in full_name.split() if p]
        expected_local = ".".join(parts) if parts else ""
        personal_local = str(row.get("personal_email", "")).split("@", 1)[0].strip().lower()
        by_name[full_name.lower()] = {
            "employee_id": str(row.get("employee_id", "")).strip(),
            "name": full_name,
            "first": parts[0] if parts else "",
            "last": parts[-1] if parts else "",
            "expected_local": expected_local,
            "personal_local": personal_local,
        }
    return by_name


def check_lookalike_domain(sender_domain: str, trusted_domains: set[str]) -> MailSignal | None:
    """Detect domains mimicking the company domain or a trusted vendor domain."""
    if not sender_domain or sender_domain in trusted_domains:
        return None
    cand_label = _domain_label(sender_domain)
    if not cand_label:
        return None

    # Check primary company domain first, then other trusted domains.
    ordered_targets = [COMPANY_DOMAIN] + sorted(d for d in trusted_domains if d != COMPANY_DOMAIN)
    cand_norm = _normalize_homoglyphs(cand_label)

    for target in ordered_targets:
        target_label = _domain_label(target)
        if not target_label or len(target_label) < 4:
            continue
        if target_label in cand_label and cand_label != target_label:
            return MailSignal(
                name="lookalike_domain",
                weight=0.35,
                detail=f"{sender_domain} contains {target_label} with extra words or suffixes compared to {target}",
            )
        if cand_norm == _normalize_homoglyphs(target_label) and cand_label != target_label:
            return MailSignal(
                name="lookalike_domain",
                weight=0.35,
                detail=f"{sender_domain} uses homoglyph characters resembling {target}",
            )
        dist = _edit_distance(cand_label, target_label)
        if 1 <= dist <= 3 and len(cand_label) >= 5:
            return MailSignal(
                name="lookalike_domain",
                weight=0.35,
                detail=f"{sender_domain} is {dist} edit(s) away from {target}",
            )
    return None


def _matches_employee_display(display_name: str, emp: dict[str, str]) -> bool:
    dn = display_name.strip().lower()
    if not dn:
        return False
    if dn == emp["name"].lower():
        return True
    first = emp["first"]
    last = emp["last"]
    aliases = NICKNAME_ALIASES.get(first, set())
    for alias in aliases:
        if dn == f"{alias} {last}":
            return True
    return False


def check_display_name_mismatch(
    display_name: str,
    from_address: str,
    directory: dict[str, dict[str, str]],
) -> MailSignal | None:
    """Detect impersonation where display name matches an employee but sender address does not.

    A nickname in display_name paired with the employee's real company address is NOT flagged.
    """
    dn = str(display_name or "").strip()
    addr = str(from_address or "").strip().lower()
    if not dn or not addr or "@" not in addr:
        return None
    local_part, sender_domain = addr.split("@", 1)

    matched_emp: dict[str, str] | None = None
    if dn.lower() in directory:
        matched_emp = directory[dn.lower()]
    else:
        for emp in directory.values():
            if _matches_employee_display(dn, emp):
                matched_emp = emp
                break

    if matched_emp is None:
        return None

    expected_addr = f"{matched_emp['expected_local']}@{COMPANY_DOMAIN}"
    if addr == expected_addr:
        return None

    if sender_domain != COMPANY_DOMAIN:
        return MailSignal(
            name="display_name_mismatch",
            weight=0.32,
            detail=f"Display name '{dn}' matches {matched_emp['name']} but sender domain is {sender_domain}",
        )

    if local_part != matched_emp["expected_local"]:
        return MailSignal(
            name="display_name_mismatch",
            weight=0.28,
            detail=f"Display name '{dn}' does not match company mailbox '{local_part}@{COMPANY_DOMAIN}'",
        )
    return None
