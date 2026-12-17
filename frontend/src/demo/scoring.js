// Scores a final call in demo mode. In live mode the API does this against its own records.
export const CORRECT = {
  'CASE-001': { verdict: 'accuse', employee_id: 'E007', why: 'The downloads, the archive and the PaperPlex email all came from Ryan Howard, in one night.' },
  'CASE-002': { verdict: 'accuse', employee_id: 'E011', why: 'The USB copy and the print job happened after Erin Hannon had left the desk.' },
  'CASE-003': { verdict: 'clear', employee_id: 'E016', why: 'The failed logins and the outside address point to a stolen password, not to Pam Beesly.' },
};

/**
 * Same points as the API. A case without an email campaign has nothing to contain, so its evidence counts for more.
 * @param quarantined true when the sender of every linked email campaign is quarantined
 */
export function scoreCall(caseFile, { employee_id, verdict, evidence_ids, verified_chain, interviewed }, quarantined = true) {
  const hasCampaign = Boolean(caseFile.campaign_ids?.length);
  const contained = hasCampaign && quarantined;
  const evidencePoints = hasCampaign ? 20 : 32;
  const truth = CORRECT[caseFile.case_id];
  const right = verdict === truth.verdict && employee_id === truth.employee_id;
  const careful = verdict === 'need_more';
  const keys = caseFile.evidence.filter((e) => e.key).map((e) => e.evidence_id);
  const hits = keys.filter((id) => evidence_ids.includes(id)).length;
  const noise = evidence_ids.length - hits;

  const breakdown = {
    verdict: right ? 40 : careful ? 12 : 0,
    evidence: Math.round((evidencePoints * hits) / keys.length) + (hits && noise <= 1 ? evidencePoints / 4 : 0),
    verified_chain: verified_chain ? 10 : 0,
    interviewed: interviewed ? 10 : 0,
    contained: contained ? 15 : 0,
  };
  const score = Object.values(breakdown).reduce((sum, n) => sum + n, 0);

  const feedback = [
    truth.why,
    `You pinned ${hits} of ${keys.length} key evidence items${noise ? ` and ${noise} that did not matter much` : ''}.`,
    verified_chain ? 'You verified the evidence chain, so your evidence holds up.' : 'You did not verify the evidence chain. Anyone could question your evidence.',
    interviewed ? 'You heard from a person of interest before deciding.' : 'You decided without talking to anyone.',
  ];
  if (hasCampaign) {
    feedback.push(contained ? 'You quarantined the fake sender, so it cannot reach more staff.' : 'The fake sender is still active. Quarantine it in Campaigns.');
  }
  let outcome = 'wrong_call';
  if (right) outcome = score >= 75 ? 'case_solved' : 'partly_solved';
  else if (careful) outcome = 'partly_solved';
  return { score, outcome, correct_verdict: truth.verdict, feedback, contained, breakdown };
}
