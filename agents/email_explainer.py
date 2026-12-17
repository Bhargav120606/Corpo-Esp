"""Plain-English email risk explainer for the Mail app."""

from __future__ import annotations

from typing import Any, Mapping, Optional, Sequence

from agents.llm import generate_llm_reply


def _format_signal_details(signals: Sequence[Mapping[str, Any]] | None) -> str:
    if not signals:
        return ""
    details = [str(s.get("detail", "")).strip().rstrip(".") for s in signals if s.get("detail")]
    details = [d for d in details if d]
    if not details:
        return ""
    if len(details) == 1:
        return details[0]
    if len(details) == 2:
        return f"{details[0]} and {details[1]}"
    return f"{details[0]}, {details[1]}, and {details[2]}"


def _scripted_explanation(
    email_row: Mapping[str, Any],
    signals: Sequence[Mapping[str, Any]] | None = None,
) -> str:
    sender = str(email_row.get("from_address") or "an unknown sender").strip()
    display_name = str(email_row.get("display_name") or "").strip()
    verdict = str(email_row.get("verdict") or "").strip().lower()
    subject = str(email_row.get("subject") or "").strip()
    reason_text = _format_signal_details(signals)

    sender_label = f"{display_name} ({sender})" if display_name else sender
    subject_note = f' with subject "{subject}"' if subject else ""

    if verdict == "impersonation":
        base = f"This email from {sender_label}{subject_note} is flagged as impersonation."
        if reason_text:
            return f"{base} Key indicators: {reason_text}. Treat this as a lead for human review, and note the recipient is not at fault."
        return f"{base} Treat this as a lead for human review."

    if verdict == "phishing":
        base = f"This email from {sender_label}{subject_note} is flagged as phishing."
        if reason_text:
            return f"{base} Key indicators: {reason_text}. Any employee who clicked is a victim to support, not a suspect."
        return f"{base} Review links and sender headers carefully."

    if verdict == "suspicious":
        base = f"This email from {sender_label}{subject_note} looks suspicious and warrants a quick check."
        if reason_text:
            return f"{base} Signals observed: {reason_text}."
        return base

    if verdict == "safe":
        if reason_text:
            return f"This email from {sender_label} appears safe ({reason_text})."
        return f"This email from {sender_label} appears safe with no phishing or impersonation indicators."

    # No verdict provided in data: summarize only the observed signals without inventing a verdict.
    if reason_text:
        return f"Email from {sender_label}{subject_note} shows the following signals: {reason_text}."
    return f"Email from {sender_label}{subject_note} has no recorded risk signals."


def explain_email(
    email_row: Mapping[str, Any],
    signals: Optional[Sequence[Mapping[str, Any]]] = None,
    use_llm: bool = True,
) -> str:
    """Return a short plain-English explanation of an email and its signals.

    Works offline using deterministic templates and optionally refines wording with
    the configured LLM while preserving the data-backed verdict.
    """
    fallback = _scripted_explanation(email_row, signals)
    if not use_llm:
        return fallback

    verdict = str(email_row.get("verdict") or "").strip().lower()
    verdict_clause = (
        f"Use only the recorded verdict '{verdict}' (do not change or invent a verdict)."
        if verdict
        else "No verdict is present in the data; do not state or invent any verdict."
    )
    system_prompt = (
        "You summarize email security findings in 2 concise, plain-English sentences (at most 50 words). "
        f"{verdict_clause} "
        "Never blame an employee who clicked a phishing link. "
        "Format your reply as two lines: first line `MOOD: cooperative`, second line your explanation."
    )
    question = (
        f"Email: from={email_row.get('from_address', '')}, "
        f"display_name={email_row.get('display_name', '')}, "
        f"subject={email_row.get('subject', '')}, "
        f"verdict={verdict or 'unspecified'}, "
        f"signals={_format_signal_details(signals) or 'none'}."
    )
    llm_res = generate_llm_reply(
        system_prompt=system_prompt,
        question=question,
        history=None,
        default_mood="cooperative",
    )
    if llm_res is not None and llm_res[0].strip():
        return llm_res[0].strip()
    return fallback
