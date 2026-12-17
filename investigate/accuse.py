"""Scoring logic for the investigator's final accusation call."""

from __future__ import annotations

from typing import Any, Dict, List

from investigate.classify import CASE_TYPE_INSIDER, CASE_TYPE_TAKEOVER

VALID_VERDICTS = {"accuse", "clear", "need_more"}


def evaluate_accusation(
    case: Dict[str, Any],
    employee_id: str,
    verdict: str,
    evidence_ids: List[str],
    verified_chain: bool,
    interviewed: bool,
) -> Dict[str, Any]:
    """Score the investigator's final call from case data only."""
    case_type = case.get("case_type", CASE_TYPE_INSIDER)
    pois = case.get("persons_of_interest", [])
    top_poi_id = pois[0]["employee_id"] if pois else ""
    top_poi_name = pois[0].get("name", top_poi_id) if pois else employee_id

    feedback: List[str] = []

    # 1. Verdict (50 points)
    if case_type == CASE_TYPE_TAKEOVER:
        correct_verdict = "clear"
        if verdict == "clear":
            verdict_pts = 50
            feedback.append(
                f"Correctly cleared {top_poi_name} ({employee_id}): login or phishing indicators point to an account takeover rather than an insider leak."
            )
        elif verdict == "need_more":
            verdict_pts = 35
            feedback.append(
                "Cautious call requesting more evidence: suspicious login or phishing activity before the transfer suggests an account takeover, so clearing the owner is the stronger call."
            )
        else:
            verdict_pts = 0
            feedback.append(
                f"Accusing {employee_id} missed the takeover indicators: suspicious login or phishing activity preceded the exfiltration, pointing away from the account owner."
            )
    elif case_type == CASE_TYPE_INSIDER:
        correct_verdict = "accuse"
        if verdict == "accuse" and (not top_poi_id or employee_id == top_poi_id):
            verdict_pts = 50
            feedback.append(
                f"Correctly identified and accused {top_poi_name} ({employee_id}) based on the insider exfiltration evidence."
            )
        elif verdict == "accuse":
            verdict_pts = 0
            feedback.append(
                f"Accused {employee_id}, but the primary suspect in this case is {top_poi_name} ({top_poi_id})."
            )
        elif verdict == "need_more":
            verdict_pts = 20
            feedback.append(
                f"Requested more evidence, though the multi-channel trail already points directly to {top_poi_name} ({top_poi_id})."
            )
        else:
            verdict_pts = 0
            feedback.append(
                f"Cleared {employee_id}, missing clear insider exfiltration activity linked to {top_poi_name} ({top_poi_id})."
            )
    else:
        correct_verdict = "need_more"
        if verdict == "need_more":
            verdict_pts = 50
            feedback.append("Correctly requested more evidence for an inconclusive case.")
        elif verdict == "clear":
            verdict_pts = 25
            feedback.append("Cleared the subject, though additional corroboration was warranted.")
        else:
            verdict_pts = 0
            feedback.append("Accused without sufficient high-confidence exfiltration evidence.")

    # 2. Evidence selection (30 points)
    evidence_items = case.get("evidence", [])
    key_ids = {ev["evidence_id"] for ev in evidence_items if ev.get("key")}
    submitted = set(evidence_ids)
    matched_key = len(submitted & key_ids)
    non_key = len(submitted - key_ids)

    if key_ids:
        raw_ev_pts = (30.0 * matched_key / len(key_ids)) - (5.0 * non_key)
    else:
        raw_ev_pts = 30.0 if submitted else 0.0
    evidence_pts = max(0.0, raw_ev_pts)

    if key_ids:
        feedback.append(
            f"Cited {matched_key} of {len(key_ids)} key evidence item(s)"
            + (f" (with {non_key} non-key item(s) penalized)." if non_key else ".")
        )

    # 3. Verification (10 points) & Interview (10 points)
    verify_pts = 10 if verified_chain else 0
    interview_pts = 10 if interviewed else 0

    if not verified_chain:
        feedback.append("Missed verifying the SHA-256 evidence chain before closing the case.")
    if not interviewed:
        feedback.append("Missed interrogating the suspect before making the final call.")

    score = min(100, max(0, round(verdict_pts + evidence_pts + verify_pts + interview_pts)))
    if score >= 75:
        outcome = "case_solved"
    elif score >= 45:
        outcome = "partly_solved"
    else:
        outcome = "wrong_call"

    return {
        "score": score,
        "outcome": outcome,
        "correct_verdict": correct_verdict,
        "feedback": feedback,
    }
