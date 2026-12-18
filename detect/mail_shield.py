"""End-to-end email risk scoring and alert generation combining rules and text ML."""

from __future__ import annotations

from typing import Any

from detect.base import Alert
from detect.loader import LogDataset
from detect.mail_ml import MailTextClassifier
from detect.mail_rules import (
    COMPANY_DOMAIN,
    classify_verdict,
    extract_domain,
    prepare_mail_context,
    score_email_rules,
)


def _mail_severity(risk: float) -> str:
    if risk > 0.9:
        return "critical"
    if risk > 0.75:
        return "high"
    if risk > 0.5:
        return "medium"
    return "low"


def score_emails(
    dataset: LogDataset,
    seed: int = 42,
    classifier: MailTextClassifier | None = None,
) -> tuple[list[dict[str, Any]], list[Alert]]:
    """Score every email in ``dataset`` and emit alerts for phishing or impersonation.

    Pass a pre-fitted ``classifier`` to skip re-training (used by per-session Mystery Spy mail).
    """
    context = prepare_mail_context(dataset)
    resolved_rows: list[dict[str, str]] = context["resolved_rows"]
    if not resolved_rows:
        return [], []

    classifier = classifier or MailTextClassifier(seed=seed)
    mail_scores: list[dict[str, Any]] = []
    alerts: list[Alert] = []

    for fields in resolved_rows:
        rule_risk, rule_signals = score_email_rules(
            fields,
            trusted_domains=context["trusted_domains"],
            directory=context["directory"],
            domain_dates=context["domain_dates"],
            first_seen_by_domain=context["first_seen_by_domain"],
        )

        sender_domain = extract_domain(fields["from_address"])
        is_trusted_outbound = fields["direction"] == "outbound" and sender_domain == COMPANY_DOMAIN

        if is_trusted_outbound and not rule_signals:
            final_risk = 0.0
            signals_out: list[dict[str, Any]] = []
            verdict = "safe"
        else:
            ml_prob = classifier.predict_proba(fields["subject"], fields["body_snippet"])
            ml_signal = classifier.make_signal(fields["subject"], fields["body_snippet"], blend_weight=0.3)
            final_risk = round(min(1.0, 0.7 * rule_risk + 0.3 * ml_prob), 4)
            verdict = classify_verdict(final_risk, rule_signals)

            signals_out = [
                {
                    "name": sig.name,
                    "weight": round(sig.weight * 0.7, 4),
                    "detail": sig.detail,
                }
                for sig in rule_signals
            ]
            if rule_signals or ml_prob >= 0.4:
                signals_out.append(ml_signal.to_dict())

        mail_scores.append(
            {
                "event_id": fields["event_id"],
                "risk": final_risk,
                "verdict": verdict,
                "signals": signals_out,
            }
        )

        if verdict in {"phishing", "impersonation"}:
            sender_label = fields["from_address"] or "unknown sender"
            subject = fields["subject"] or "(no subject)"
            top_details = "; ".join(s["detail"] for s in signals_out[:3]) or f"Detected {verdict} indicators."
            alerts.append(
                Alert(
                    detector="email_shield",
                    detector_type="email_shield",
                    severity=_mail_severity(final_risk),
                    score=final_risk,
                    employee_id=fields["employee_id"],
                    event_ids=[fields["event_id"]],
                    first_seen=fields["timestamp"],
                    last_seen=fields["timestamp"],
                    title=f"{verdict.capitalize()} email from {sender_label}: {subject}",
                    explanation=top_details,
                    category=verdict,
                    signals=signals_out,
                )
            )

    return mail_scores, alerts
