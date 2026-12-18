// What the player did in this campaign, for the score card at the end (Case Closed).
// Each checkpoint writes its numbers when it finishes, or when it is failed. A checkpoint that was skipped writes nothing,
// and the card counts it as missed. Kept in the local database, so a new campaign starts empty.
import db from '../localDb.js';
import { getEmployeeBadge } from '../demo/suspects.js';
import { getMission, STAGES } from './pamMission.js';

const TABLE = 'game';
const KEY = 'campaignStats';
const VAULT_LEAKS = 3; // the same as THREATS in vaultGame.js
const VAULT_LIVES = 3; // the same as LIVES in vaultGame.js

export const loadStats = () => db.get(TABLE, KEY, {}) ?? {};

/** Merges a patch into the saved numbers. */
export function recordStat(patch) {
  db.set(TABLE, KEY, { ...loadStats(), ...patch });
}

/** A suspect call: { picked, right, culprit } (culprit is null when only the server knows it). */
export function recordSuspect(caseId, call) {
  const s = loadStats();
  recordStat({ suspects: { ...s.suspects, [caseId]: call } });
}

const fullName = (id) => getEmployeeBadge(id).name;
const firstName = (id) => fullName(id).split(' ')[0].toUpperCase();
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const MAX_PER_CHECKPOINT = 250;

// Each checkpoint's part of the report: a line for the card, a sentence for Jim, and its points out of 250.

function checkpoint1(stats) {
  const saved = stats.suspects?.['CASE-001'];
  const call = typeof saved === 'string' ? { picked: saved, right: true } : saved; // older saves kept only the right pick
  if (!call) return { card: 'SPY: MISSED', said: 'Checkpoint 1: you never named a suspect for the price plan leak.', points: 0 };
  if (call.right) return { card: `SPY: ${firstName(call.picked)}`, said: `Checkpoint 1: you caught ${fullName(call.picked)}, the spy who leaked the price plan.`, points: MAX_PER_CHECKPOINT };
  const who = call.picked === 'nobody' ? 'nobody' : fullName(call.picked);
  const real = call.culprit && call.culprit !== 'nobody' ? `, but the spy was ${fullName(call.culprit)}` : '';
  return { card: 'SPY: MISSED', said: `Checkpoint 1: you named ${who}${real}. The spy got away.`, points: 0 };
}

function checkpoint2(stats) {
  const half = MAX_PER_CHECKPOINT / 2;
  const parts = [];
  let points = 0;
  let card;
  let extra;
  if (stats.mail) {
    const { caught, scams, wrong } = stats.mail;
    points += Math.round((half * Math.max(0, caught - wrong * 0.5)) / Math.max(1, scams));
    card = `MAIL ${caught}/${scams}`;
    parts.push(`you found ${caught === scams ? 'all' : `only ${caught} of`} ${plural(scams, 'scam email')}${wrong ? ` and flagged ${plural(wrong, 'good one')} by mistake` : ''}`);
  } else {
    card = 'MAIL: NONE';
    parts.push('you never sent in the scam report');
  }
  if (stats.scan) {
    const { fixed, found, spyware } = stats.scan;
    points += found ? Math.round((half * fixed) / found) : half;
    extra = `THREATS ${fixed}/${found}`;
    parts.push(`ScanOS found ${plural(found, 'threat')} and you fixed ${fixed === found ? 'all of them' : `only ${fixed}`}${spyware ? `, ${spyware} of them spyware` : ''}`);
  } else {
    extra = 'THREATS: 0';
    parts.push('the spyware was never cleaned up');
  }
  return { card, extra, said: `Checkpoint 2: ${parts.join(', and ')}.`, points };
}

function checkpoint3(mission) {
  const at = mission ? STAGES.indexOf(mission.stage) : -1;
  const first = STAGES.indexOf('compose'); // the cutscenes before this earn nothing
  const last = STAGES.length - 1;
  if (at >= last) return { card: 'CODE: CRACKED', said: 'Checkpoint 3: Pam got the message through and cracked the coded reply.', points: MAX_PER_CHECKPOINT };
  const points = at > first ? Math.round((MAX_PER_CHECKPOINT * (at - first)) / (last - first)) : 0;
  const how = at >= STAGES.indexOf('sent') ? 'the message got out, but the coded reply was never cracked' : 'the message to the other branch never got through';
  return { card: 'CODE: NO', said: `Checkpoint 3: ${how}.`, points };
}

function checkpoint4(stats) {
  const v = stats.vault;
  if (!v) return { card: `LEAKS 0/${VAULT_LEAKS}`, said: 'Checkpoint 4: you never did the vault audit, so the leaks walked right out.', points: 0 };
  if (v.lost) {
    return { card: `LEAKS ${v.caught}/${VAULT_LEAKS}`, said: `Checkpoint 4: you ran out of staplers and caught only ${v.caught} of ${VAULT_LEAKS} vault leaks.`, points: Math.round((100 * v.caught) / VAULT_LEAKS) };
  }
  const wrong = VAULT_LIVES - v.lives;
  return {
    card: `LEAKS ${VAULT_LEAKS}/${VAULT_LEAKS}`,
    said: `Checkpoint 4: you caught all ${VAULT_LEAKS} vault leaks${wrong ? ` after ${plural(wrong, 'wrong flag')}` : ' without a single wrong flag'}.`,
    points: Math.round((MAX_PER_CHECKPOINT * v.points) / 1000),
  };
}

export function rankOf(total) {
  if (total >= 900) return 'Regional Manager material';
  if (total >= 700) return 'Assistant to the Regional Manager';
  if (total >= 450) return 'Solid Scranton employee';
  return 'Toby-level. Sorry.';
}

/**
 * The report on the card Jim holds up at the end: six short lines (about 12 letters each) and what he says,
 * checkpoint by checkpoint, misses included, then the total out of 1000.
 */
export function campaignReport(stats = loadStats(), mission = getMission()) {
  const parts = [checkpoint1(stats), checkpoint2(stats), checkpoint3(mission), checkpoint4(stats)];
  const total = parts.reduce((sum, p) => sum + p.points, 0);
  const card = [parts[0].card, parts[1].card, parts[1].extra, parts[2].card, parts[3].card, `TOTAL ${total}`];
  const text = `Your score card. ${parts.map((p) => p.said).join(' ')} Total: ${total} out of 1000. Rank: ${rankOf(total).replace(/\.$/, '')}.`;
  return { card, text, total, points: parts.map((p) => p.points) };
}
