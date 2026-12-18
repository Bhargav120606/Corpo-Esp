// What the player did in this campaign, for the score card at the end (Case Closed).
// Each checkpoint writes its numbers when it finishes. Kept in the local database, so a new campaign starts empty.
import db from '../localDb.js';
import { getEmployeeBadge } from '../demo/suspects.js';
import { getMission, stageAtLeast } from './pamMission.js';

const TABLE = 'game';
const KEY = 'campaignStats';

export const loadStats = () => db.get(TABLE, KEY, {}) ?? {};

/** Merges a patch into the saved numbers. */
export function recordStat(patch) {
  db.set(TABLE, KEY, { ...loadStats(), ...patch });
}

/** Checkpoint 1 (or the Mystery case): the suspect the player named correctly. */
export function recordSuspect(caseId, employeeId) {
  const s = loadStats();
  recordStat({ suspects: { ...s.suspects, [caseId]: employeeId } });
}

/** a, b, and c */
const listOf = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`);

const firstName = (id) => getEmployeeBadge(id).name.split(' ')[0];

/**
 * The report: short lines for the card (about 12 letters each) and one sentence for Michael to read out.
 * Anything the player never got to is left out.
 */
export function campaignReport(stats = loadStats(), mission = getMission()) {
  const card = [];
  const said = [];
  const spy = stats.suspects?.['CASE-001'];
  if (spy) {
    card.push(`SPY: ${firstName(spy).toUpperCase()}`);
    said.push(`we named ${getEmployeeBadge(spy).name} as the spy`);
  }
  if (stats.mail) {
    const { caught, scams, wrong } = stats.mail;
    card.push(`MAIL ${caught}/${scams}`);
    said.push(`we found ${caught} of ${scams} scam emails${wrong ? ` (and flagged ${wrong} good one${wrong === 1 ? '' : 's'} by mistake)` : ''}`);
  }
  if (stats.scan) {
    const { fixed, found, spyware, phishing } = stats.scan;
    card.push(`FIXED ${fixed}/${found}`);
    if (spyware) card.push(`SPYWARE ${spyware}`);
    said.push(`ScanOS found ${found} threat${found === 1 ? '' : 's'} and we fixed ${fixed}: ${spyware} spyware and system threat${spyware === 1 ? '' : 's'}${phishing ? ` and ${phishing} phishing campaign${phishing === 1 ? '' : 's'} blocked` : ''}`);
  }
  if (stageAtLeast(mission, 'done')) {
    card.push('CODE: CRACKED');
    said.push('Pam cracked the coded reply from the other branch');
  }
  if (stats.vault) {
    card.push(`VAULT ${stats.vault.points}`);
    said.push(`we caught every vault leak for ${stats.vault.points} of 1000 points`);
  }
  const mystery = stats.suspects?.['CASE-MYSTERY'];
  if (mystery) {
    card.push(`MOLE: ${firstName(mystery).toUpperCase()}`);
    said.push(`we caught ${getEmployeeBadge(mystery).name} as the undercover mole`);
  }
  const text = said.length
    ? `The report. ${listOf(said).replace(/^./, (c) => c.toUpperCase())}.`
    : 'The report. Huh. It is blank. Did we do anything at all?';
  return { card: card.slice(0, 6), text };
}
