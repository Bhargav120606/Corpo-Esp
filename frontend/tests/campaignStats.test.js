// The score card at the end of the campaign: every checkpoint is scored, misses and skips included.
import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignReport, MAX_PER_CHECKPOINT } from '../src/story/campaignStats.js';

const PERFECT = {
  suspects: { 'CASE-001': { picked: 'E007', right: true, culprit: 'E007' } },
  mail: { caught: 3, scams: 3, wrong: 0 },
  scan: { found: 5, fixed: 5, spyware: 4 },
  vault: { points: 1000, lives: 3, caught: 3 },
};

test('test_scorecard_perfect_run_scores_full_marks', () => {
  // Arrange: every checkpoint finished with no mistakes
  const mission = { stage: 'done' };
  // Act
  const report = campaignReport(PERFECT, mission);
  // Assert
  assert.deepEqual(report.points, [MAX_PER_CHECKPOINT, MAX_PER_CHECKPOINT, MAX_PER_CHECKPOINT, MAX_PER_CHECKPOINT]);
  assert.equal(report.total, 1000);
  assert.equal(report.card.at(-1), 'TOTAL 1000');
});

test('test_scorecard_wrong_suspect_names_the_real_spy_and_scores_zero', () => {
  // Arrange: Dwight named, Ryan was the spy
  const stats = { ...PERFECT, suspects: { 'CASE-001': { picked: 'E002', right: false, culprit: 'E007' } } };
  // Act
  const report = campaignReport(stats, { stage: 'done' });
  // Assert
  assert.equal(report.points[0], 0);
  assert.equal(report.card[0], 'SPY: MISSED');
  assert.match(report.text, /you named Dwight Schrute, but the spy was Ryan Howard/);
});

test('test_scorecard_skipped_campaign_counts_every_checkpoint_as_missed', () => {
  // Arrange: nothing recorded, no mission started
  // Act
  const report = campaignReport({}, null);
  // Assert
  assert.equal(report.total, 0);
  assert.deepEqual(report.card, ['SPY: MISSED', 'MAIL: NONE', 'THREATS: 0', 'CODE: NO', 'LEAKS 0/3', 'TOTAL 0']);
  assert.match(report.text, /never named a suspect/);
  assert.match(report.text, /never did the vault audit/);
});

test('test_scorecard_partial_mail_and_lost_vault_give_partial_points', () => {
  // Arrange: 1 of 3 scams with 1 wrong flag, no scan, vault lost with 1 leak caught
  const stats = { mail: { caught: 1, scams: 3, wrong: 1 }, vault: { points: 0, lives: 0, caught: 1, lost: true } };
  // Act
  const report = campaignReport(stats, null);
  // Assert
  assert.equal(report.points[1], 21); // 125 * (1 - 0.5) / 3
  assert.equal(report.points[3], 33); // 100 * 1 / 3
  assert.match(report.text, /only 1 of 3 scam emails/);
  assert.match(report.text, /caught only 1 of 3 vault leaks/);
});

test('test_scorecard_card_lines_fit_on_the_paper', () => {
  // Arrange / Act
  const report = campaignReport(PERFECT, { stage: 'done' });
  // Assert: six lines, each short enough for the drawn card
  assert.equal(report.card.length, 6);
  report.card.forEach((line) => assert.ok(line.length <= 13, `"${line}" is too long for the card`));
});
