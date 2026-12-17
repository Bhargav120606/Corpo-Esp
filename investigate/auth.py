"""Investigator authentication and multi-submitter management."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

TOKEN_TTL_SECONDS = 86400
_FALLBACK_SECRET = secrets.token_hex(32)

DEFAULT_SUBMITTERS = [
    ("alton", "Alton", "Lead Forensic Analyst", "shield-alton"),
    ("surya", "Surya", "Detection Engineer", "shield-surya"),
    ("bhargav", "Bhargav", "Case Investigator", "shield-bhargav"),
    ("advait", "Advait", "Triage Analyst", "shield-advait"),
]


def _secret_key() -> bytes:
    return os.environ.get("CORPO_AUTH_SECRET", _FALLBACK_SECRET).encode("utf-8")


def _hash_password(password: str, salt: Optional[str] = None) -> Dict[str, str]:
    salt_hex = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        100_000,
    ).hex()
    return {"salt": salt_hex, "hash": digest}


def _verify_password(password: str, salt_hex: str, expected_hash: str) -> bool:
    computed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        100_000,
    ).hex()
    return hmac.compare_digest(computed, expected_hash)


def _submitters_path(output_dir: Path) -> Path:
    return output_dir / "submitters.json"


def _revoked_path(output_dir: Path) -> Path:
    return output_dir / "revoked_tokens.json"


def _load_submitters(output_dir: Path) -> Dict[str, Dict[str, Any]]:
    path = _submitters_path(output_dir)
    if path.exists():
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and data:
            return data

    seeded: Dict[str, Dict[str, Any]] = {}
    for username, display_name, role, password in DEFAULT_SUBMITTERS:
        pw = _hash_password(password)
        seeded[username] = {
            "username": username,
            "display_name": display_name,
            "role": role,
            "salt": pw["salt"],
            "password_hash": pw["hash"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    _save_submitters(output_dir, seeded)
    return seeded


def _save_submitters(output_dir: Path, submitters: Dict[str, Dict[str, Any]]) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    with _submitters_path(output_dir).open("w", encoding="utf-8") as fh:
        json.dump(submitters, fh, indent=2)


def _public_user(record: Dict[str, Any]) -> Dict[str, str]:
    return {
        "username": record["username"],
        "display_name": record["display_name"],
        "role": record["role"],
    }


def list_submitters(output_dir: Path) -> List[Dict[str, str]]:
    """Return all registered submitters without password hashes."""
    submitters = _load_submitters(output_dir)
    return [_public_user(rec) for rec in submitters.values()]


def register_submitter(
    output_dir: Path,
    username: str,
    display_name: str,
    role: str,
    password: str,
) -> Dict[str, str]:
    """Create a new submitter account and return its public profile."""
    clean_user = username.strip().lower()
    if not clean_user or not clean_user.replace("_", "").replace("-", "").isalnum():
        raise ValueError("Username must be alphanumeric (dashes/underscores allowed)")
    if len(password.strip()) < 4:
        raise ValueError("Password must be at least 4 characters")

    submitters = _load_submitters(output_dir)
    if clean_user in submitters:
        raise ValueError(f"Submitter '{clean_user}' already exists")

    pw = _hash_password(password)
    record = {
        "username": clean_user,
        "display_name": display_name.strip() or clean_user,
        "role": role.strip() or "Investigator",
        "salt": pw["salt"],
        "password_hash": pw["hash"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    submitters[clean_user] = record
    _save_submitters(output_dir, submitters)
    return _public_user(record)


def issue_token(user: Dict[str, str]) -> str:
    """Create a signed HMAC-SHA256 bearer token for ``user``."""
    payload = {
        "sub": user["username"],
        "exp": int(datetime.now(timezone.utc).timestamp()) + TOKEN_TTL_SECONDS,
        "jti": secrets.token_hex(8),
    }
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(_secret_key(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def authenticate_submitter(output_dir: Path, username: str, password: str) -> Optional[Dict[str, Any]]:
    """Verify credentials and return ``{token, user}`` or ``None``."""
    submitters = _load_submitters(output_dir)
    record = submitters.get(username.strip().lower())
    if not record:
        return None
    if not _verify_password(password, record["salt"], record["password_hash"]):
        return None
    user = _public_user(record)
    return {"token": issue_token(user), "user": user}


def _load_revoked(output_dir: Path) -> List[str]:
    path = _revoked_path(output_dir)
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return data if isinstance(data, list) else []


def revoke_token(output_dir: Path, token: str) -> None:
    """Mark a bearer token as revoked."""
    revoked = set(_load_revoked(output_dir))
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    revoked.add(token_hash)
    output_dir.mkdir(parents=True, exist_ok=True)
    with _revoked_path(output_dir).open("w", encoding="utf-8") as fh:
        json.dump(sorted(revoked), fh, indent=2)


def verify_token(output_dir: Path, token: str) -> Optional[Dict[str, str]]:
    """Validate a bearer token and return the public user record, or ``None``."""
    if "." not in token:
        return None
    b64, sig = token.split(".", 1)
    expected_sig = hmac.new(_secret_key(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    if token_hash in _load_revoked(output_dir):
        return None

    padding = "=" * (-len(b64) % 4)
    try:
        payload = json.loads(base64.urlsafe_b64decode(b64 + padding).decode("utf-8"))
    except (ValueError, json.JSONDecodeError):
        return None

    if int(payload.get("exp", 0)) < int(datetime.now(timezone.utc).timestamp()):
        return None

    submitters = _load_submitters(output_dir)
    record = submitters.get(payload.get("sub", ""))
    return _public_user(record) if record else None
