// Builds the Markdown report in the browser when the API is offline.
import { byTime, detectorLabel, formatDay, formatRange, formatTime, percent, sourceLabel } from './format.js';

const cell = (text) => String(text ?? '').replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ');

export function buildReport(c, alerts = []) {
  const related = alerts.filter((a) => c.alert_ids.includes(a.alert_id));
  return [
    `# ${c.case_id}: ${c.title}`,
    '',
    '> Built from demo data in the dashboard. All people and events are synthetic.',
    '',
    `- Severity: ${c.severity}`,
    `- Status: ${c.status}`,
    `- Period: ${formatRange(c.first_seen, c.last_seen)}`,
    '',
    '## Summary',
    '',
    c.summary,
    '',
    '## Persons of interest',
    '',
    'These are leads for human review, not verdicts.',
    '',
    ...c.persons_of_interest.flatMap((p) => [
      `### ${p.name} (${p.employee_id}), confidence ${percent(p.confidence)}`,
      '',
      ...p.reasons.map((r) => `- ${r}`),
      '',
    ]),
    '## Timeline',
    '',
    '| Date | Time | Source | Employee | Event | Description |',
    '|---|---|---|---|---|---|',
    ...[...c.timeline].sort(byTime).map((t) =>
      `| ${formatDay(t.timestamp)} | ${formatTime(t.timestamp)} | ${sourceLabel(t.source)} | ${t.employee_id} | ${t.event_id} | ${cell(t.description)} |`),
    '',
    '## Evidence chain',
    '',
    '| ID | Event | Summary | SHA-256 | Previous hash |',
    '|---|---|---|---|---|',
    ...c.evidence.map((e) => `| ${e.evidence_id} | ${e.event_id} | ${cell(e.summary)} | \`${e.sha256}\` | \`${e.prev_hash}\` |`),
    '',
    '## Related alerts',
    '',
    ...related.map((a) => `- **${a.alert_id}** (${detectorLabel(a.detector_type)}, score ${a.score.toFixed(2)}): ${a.explanation}`),
    '',
  ].join('\n');
}
