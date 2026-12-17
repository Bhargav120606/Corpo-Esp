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


URGENCY_PATTERNS = (
    "expires today",
    "verify now",
    "urgent",
    "immediately",
    "wire",
    "gift card",
    "confidential bid file",
    "action required",
    "password expires",
    "account suspended",
    "before end of day",
)

SENSITIVE_ASK_PATTERNS = (
    "verify your password",
    "password",
    "credentials",
    "login",
    "bid file",
    "scranton bid",
    "price plan",
    "pricing",
    "client list",
    "confidential",
    "wire transfer",
)


def check_reply_to_mismatch(reply_to: str, sender_domain: str) -> MailSignal | None:
    """Flag when reply-to domain differs from sender domain."""
    rt_domain = extract_domain(reply_to)
    if not rt_domain or not sender_domain or rt_domain == sender_domain:
        return None
    return MailSignal(
        name="reply_to_mismatch",
        weight=0.16,
        detail=f"Reply-To domain {rt_domain} differs from sender domain {sender_domain}",
    )


def check_link_mismatch(link_text: str, link_url: str) -> MailSignal | None:
    """Flag when visible link text shows one domain but actual URL points elsewhere."""
    text_dom = extract_domain(link_text)
    url_dom = extract_domain(link_url)
    if not text_dom or not url_dom:
        return None
    if "." not in text_dom or text_dom == url_dom:
        return None
    if url_dom.endswith(f".{text_dom}"):
        return None
    return MailSignal(
        name="link_mismatch",
        weight=0.24,
        detail=f"Link text shows {text_dom} but URL points to {url_dom}",
    )


def check_auth_fail(spf: str, dkim: str) -> MailSignal | None:
    """Flag failed SPF or DKIM email authentication checks."""
    spf_val = str(spf or "").strip().lower()
    dkim_val = str(dkim or "").strip().lower()
    failed = [label for label, val in (("SPF", spf_val), ("DKIM", dkim_val)) if val == "fail"]
    if not failed:
        return None
    weight = 0.25 if len(failed) == 2 else 0.16
    return MailSignal(
        name="auth_fail",
        weight=weight,
        detail=f"Email authentication failed ({' and '.join(failed)} fail)",
    )


def check_urgency_language(subject: str, body_snippet: str) -> MailSignal | None:
    """Flag urgency wording with low standalone weight."""
    combined = f"{subject or ''} {body_snippet or ''}".lower()
    hits = [pat for pat in URGENCY_PATTERNS if pat in combined]
    if not hits:
        return None
    return MailSignal(
        name="urgency_language",
        weight=0.10,
        detail=f"Urgency wording detected ({', '.join(hits[:3])})",
    )


def check_first_time_sender(
    sender_domain: str,
    trusted_domains: set[str],
    first_seen_day: str,
    email_day: str,
) -> MailSignal | None:
    """Flag emails from an untrusted domain on the first day that domain appears."""
    if not sender_domain or sender_domain in trusted_domains:
        return None
    if first_seen_day and email_day and email_day == first_seen_day:
        return MailSignal(
            name="first_time_sender",
            weight=0.08,
            detail=f"First day seeing sender domain {sender_domain}",
        )
    return None


def check_young_domain(
    sender_domain: str,
    email_day: str,
    domain_dates: dict[str, str],
) -> MailSignal | None:
    """Flag sender domains registered within 30 days prior to the email."""
    reg_raw = str(domain_dates.get(sender_domain, "")).strip()[:10]
    if not reg_raw or not email_day:
        return None
    try:
        reg_dt = date.fromisoformat(reg_raw)
        mail_dt = date.fromisoformat(email_day[:10])
    except ValueError:
        return None
    age_days = (mail_dt - reg_dt).days
    if 0 <= age_days <= 30:
        return MailSignal(
            name="young_domain",
            weight=0.18,
            detail=f"Domain {sender_domain} was registered {age_days} day(s) before this email",
        )
    return None


def check_sensitive_ask(subject: str, body_snippet: str, attachment_name: str = "") -> MailSignal | None:
    """Flag requests for credentials, bids, pricing, or confidential files."""
    combined = f"{subject or ''} {body_snippet or ''} {attachment_name or ''}".lower()
    hits = [pat for pat in SENSITIVE_ASK_PATTERNS if pat in combined]
    if not hits:
        return None
    return MailSignal(
        name="sensitive_ask",
        weight=0.16,
        detail=f"Requests sensitive action or file ({', '.join(hits[:3])})",
    )


def _build_domain_dates(dataset: LogDataset) -> dict[str, str]:
    if dataset.domains.empty:
        return {}
    dates: dict[str, str] = {}
    for _, row in dataset.domains.iterrows():
        dom = extract_domain(row.get("domain", ""))
        reg = str(row.get("registered_date", "")).strip()
        if dom and reg:
            dates[dom] = reg
    return dates


def _resolve_email_fields(
    row: pd.Series,
    meta_by_id: dict[str, dict[str, str]],
    emp_by_id: dict[str, dict[str, str]],
) -> dict[str, str]:
    event_id = str(row.get("event_id", "")).strip()
    meta = meta_by_id.get(event_id, {})
    direction = str(row.get("direction", "")).strip().lower()
    emp_id = str(row.get("employee_id", "")).strip()
    snippet = str(row.get("body_snippet", "") or "")

    from_addr = str(meta.get("from_address", "")).strip().lower()
    if not from_addr:
        if direction == "outbound" and emp_id in emp_by_id:
            from_addr = f"{emp_by_id[emp_id]['expected_local']}@{COMPANY_DOMAIN}"
        else:
            from_addr = _parse_sender_from_snippet(snippet)

    return {
        "event_id": event_id,
        "timestamp": str(row.get("timestamp", "")),
        "employee_id": emp_id,
        "direction": direction,
        "to_address": str(row.get("to_address", "") or "").strip().lower(),
        "subject": str(row.get("subject", "") or ""),
        "body_snippet": snippet,
        "attachment_name": str(row.get("attachment_name", "") or ""),
        "from_address": from_addr,
        "display_name": str(meta.get("display_name", "") or "").strip(),
        "reply_to": str(meta.get("reply_to", "") or "").strip().lower(),
        "link_text": str(meta.get("link_text", "") or "").strip(),
        "link_url": str(meta.get("link_url", "") or "").strip(),
        "spf": str(meta.get("spf", "") or "").strip().lower(),
        "dkim": str(meta.get("dkim", "") or "").strip().lower(),
    }


def classify_verdict(risk: float, signals: list[MailSignal]) -> str:
    """Map blended risk score and triggered signals to safe, suspicious, phishing, or impersonation."""
    if risk < 0.4:
        return "safe"
    names = {s.name for s in signals}
    if risk < 0.7:
        if "display_name_mismatch" in names and "lookalike_domain" in names:
            return "impersonation"
        if {"lookalike_domain", "link_mismatch", "auth_fail"} <= names:
            return "phishing"
        return "suspicious"
    if "display_name_mismatch" in names and "link_mismatch" not in names:
        return "impersonation"
    if "link_mismatch" in names or "auth_fail" in names or "lookalike_domain" in names:
        return "phishing"
    if "display_name_mismatch" in names:
        return "impersonation"
    return "suspicious"


def score_email_rules(
    fields: dict[str, str],
    *,
    trusted_domains: set[str],
    directory: dict[str, dict[str, str]],
    domain_dates: dict[str, str],
    first_seen_by_domain: dict[str, str],
) -> tuple[float, list[MailSignal]]:
    """Compute transparent rule risk and signal list for one resolved email."""
    direction = fields["direction"]
    sender_domain = extract_domain(fields["from_address"])
    email_day = str(fields["timestamp"])[:10]

    # Outbound messages from the company's own domain are not inbound phishing/impersonation lures.
    if direction == "outbound" and sender_domain == COMPANY_DOMAIN:
        return 0.0, []

    signals: list[MailSignal] = []

    lookalike = check_lookalike_domain(sender_domain, trusted_domains)
    if lookalike is not None:
        signals.append(lookalike)

    display_sig = check_display_name_mismatch(fields["display_name"], fields["from_address"], directory)
    if display_sig is not None:
        signals.append(display_sig)

    reply_sig = check_reply_to_mismatch(fields["reply_to"], sender_domain)
    if reply_sig is not None:
        signals.append(reply_sig)

    link_sig = check_link_mismatch(fields["link_text"], fields["link_url"])
    if link_sig is not None:
        signals.append(link_sig)

    auth_sig = check_auth_fail(fields["spf"], fields["dkim"])
    if auth_sig is not None:
        signals.append(auth_sig)

    # Only add low-weight context signals when untrusted or paired with stronger indicators,
    # while still keeping standalone urgency_language visible at 0.10.
    urgency_sig = check_urgency_language(fields["subject"], fields["body_snippet"])
    if urgency_sig is not None:
        signals.append(urgency_sig)

    first_sig = check_first_time_sender(
        sender_domain,
        trusted_domains,
        first_seen_by_domain.get(sender_domain, ""),
        email_day,
    )
    if first_sig is not None:
        signals.append(first_sig)

    young_sig = check_young_domain(sender_domain, email_day, domain_dates)
    if young_sig is not None:
        signals.append(young_sig)

    # Sensitive ask only fires on inbound messages from untrusted domains or with spoof/auth signals.
    if sender_domain not in trusted_domains or lookalike or display_sig or auth_sig or link_sig:
        sens_sig = check_sensitive_ask(fields["subject"], fields["body_snippet"], fields["attachment_name"])
        if sens_sig is not None:
            signals.append(sens_sig)

    rule_risk = round(min(1.0, sum(s.weight for s in signals)), 4)
    return rule_risk, signals


def prepare_mail_context(dataset: LogDataset) -> dict[str, Any]:
    """Precompute lookups and resolved email rows for rule and ML scoring."""
    trusted_domains = build_trusted_domains(dataset)
    directory = build_employee_directory(dataset)
    emp_by_id = {info["employee_id"]: info for info in directory.values()}
    domain_dates = _build_domain_dates(dataset)

    meta_by_id: dict[str, dict[str, str]] = {}
    if not dataset.email_meta.empty:
        for _, row in dataset.email_meta.iterrows():
            eid = str(row.get("event_id", "")).strip()
            if eid:
                meta_by_id[eid] = {col: str(row.get(col, "")).strip() for col in dataset.email_meta.columns}

    resolved_rows: list[dict[str, str]] = []
    first_seen_by_domain: dict[str, str] = {}
    if not dataset.emails.empty:
        for _, row in dataset.emails.iterrows():
            fields = _resolve_email_fields(row, meta_by_id, emp_by_id)
            resolved_rows.append(fields)
            dom = extract_domain(fields["from_address"])
            day = str(fields["timestamp"])[:10]
            if dom and day:
                prev = first_seen_by_domain.get(dom)
                if prev is None or day < prev:
                    first_seen_by_domain[dom] = day

    return {
        "trusted_domains": trusted_domains,
        "directory": directory,
        "domain_dates": domain_dates,
        "first_seen_by_domain": first_seen_by_domain,
        "resolved_rows": resolved_rows,
    }
