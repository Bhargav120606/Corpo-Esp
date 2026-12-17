"""Shared constants and domain helpers for Branch Shield Forensics detectors."""

from __future__ import annotations

COMPANY_EMAIL_DOMAIN = "dundermifflin.example"

# Domains considered legitimate for outbound network traffic.
APPROVED_DOMAIN_KEYWORDS = (
    "dundermifflin.example",
    "office365",
    "microsoft",
    "github",
    "slack",
    "google",
    "googleapis",
)


def is_company_email(address: str) -> bool:
    """Return True if the email address belongs to the company domain."""
    addr = address.strip().lower()
    if "@" not in addr:
        return False
    domain = addr.split("@", 1)[1]
    return domain == COMPANY_EMAIL_DOMAIN or domain.endswith(f".{COMPANY_EMAIL_DOMAIN}")


def is_approved_domain(domain: str) -> bool:
    """Return True if ``domain`` matches an approved corporate or SaaS domain."""
    dom = domain.strip().lower()
    if not dom:
        return False
    return any(kw in dom for kw in APPROVED_DOMAIN_KEYWORDS)
