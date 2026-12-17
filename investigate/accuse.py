"""Scoring logic for the investigator's final accusation call."""

from __future__ import annotations

from typing import Any, Dict, List, Set

from investigate.classify import CASE_TYPE_INSIDER, CASE_TYPE_TAKEOVER

VALID_VERDICTS = {"accuse", "clear", "need_more"}


def evaluate_accusation(
    case: Dict[str, Any],
    employee_id: str,
    verdict: str,
    evidence_ids: List[str],
    verified_chain: bool,
    interviewed: bool,
    quarantined_campaign_ids: Set[str] | None = None,
) -> Dict[str, Any]:
    """Score the investigator's final call from case data only.

    Split:
      - verdict: 40
      - evidence: 25 (40 if no campaigns are linked to the case)
      - verified_chain: 10
      - interviewed: 10
      - contained: 15 (0 if no campaigns are linked)
    """
    case_type = case.get("case_type", CASE_TYPE_INSIDER)
    pois = case.get("persons_of_interest", [])
    top_poi_id = pois[0]["employee_id"] if pois else ""
    top_poi_name = pois[0].get("name", top_poi_id) if pois else employee_id
    campaign_ids = [str(cid) for cid in case.get("campaign_ids", []) if cid]
    quarantined_set = quarantined_campaign_ids or set()

    feedback: List[str] = []

    # 1. Verdict (40 points)
    if case_type in (CASE_TYPE_TAKEOVER, "phishing_victim"):
        correct_verdict = "clear"
        if verdict == "clear":
            verdict_pts = 40
            feedback.append(
                f"Correctly cleared {top_poi_name} ({employee_id}): login or phishing indicators point to a social-engineering victim or takeover rather than an insider leak."
            )
        elif verdict == "need_more":
            verdict_pts = 28
            feedback.append(
                "Cautious call requesting more evidence: suspicious login or phishing activity before the transfer suggests an account takeover, so clearing the owner is the stronger call."
            )
        else:
            verdict_pts = 0
            feedback.append(
                f"Accusing {employee_id} missed the takeover or phishing indicators pointing away from the account owner."
            )
    elif case_type == CASE_TYPE_INSIDER:
        correct_verdict = "accuse"
        if verdict == "accuse" and (not top_poi_id or employee_id == top_poi_id):
            verdict_pts = 40
            feedback.append(
                f"Correctly identified and accused {top_poi_name} ({employee_id}) based on the insider exfiltration evidence."
            )
        elif verdict == "accuse":
            verdict_pts = 0
            feedback.append(
                f"Accused {employee_id}, but the primary suspect in this case is {top_poi_name} ({top_poi_id})."
            )
        elif verdict == "need_more":
            verdict_pts = 16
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
            verdict_pts = 40
            feedback.append("Correctly requested more evidence for an inconclusive case.")
        elif verdict == "clear":
            verdict_pts = 20
            feedback.append("Cleared the subject, though additional corroboration was warranted.")
        else:
            verdict_pts = 0
            feedback.append("Accused without sufficient high-confidence exfiltration evidence.")

    # 2. Evidence selection (25 points, or 40 when no campaigns are linked)
    max_ev_pts = 25.0 if campaign_ids else 40.0
    evidence_items = case.get("evidence", [])
    key_ids = {ev["evidence_id"] for ev in evidence_items if ev.get("key")}
    submitted = set(evidence_ids)
    matched_key = len(submitted & key_ids)
    non_key = len(submitted - key_ids)

    if key_ids:
        raw_ev_pts = (max_ev_pts * matched_key / len(key_ids)) - (5.0 * non_key)
    else:
        raw_ev_pts = max_ev_pts if submitted else 0.0
    evidence_pts = round(max(0.0, raw_ev_pts))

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

    # 4. Containment (15 points when campaigns are linked)
    if campaign_ids:
        quarantined_linked = sum(1 for cid in campaign_ids if cid in quarantined_set)
        if quarantined_linked == len(campaign_ids):
            contained_pts = 15
            contained = True
            feedback.append("All linked phishing/impersonation campaigns were quarantined.")
        elif quarantined_linked > 0:
            contained_pts = 7
            contained = False
            feedback.append(
                f"Only {quarantined_linked} of {len(campaign_ids)} linked campaigns were quarantined."
            )
        else:
            contained_pts = 0
            contained = False
            feedback.append("Linked phishing/impersonation campaign was not quarantined before closing.")
    else:
        contained_pts = 0
        contained = False

    score = min(100, max(0, verdict_pts + evidence_pts + verify_pts + interview_pts + contained_pts))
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
        "contained": contained,
        "breakdown": {
            "verdict": verdict_pts,
            "evidence": evidence_pts,
            "verified_chain": verify_pts,
            "interviewed": interview_pts,
            "contained": contained_pts,
        },
        "feedback": feedback,
    }
