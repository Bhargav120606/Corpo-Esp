// Points a careful investigator can get for each part. They add up to 100.
const PARTS = [
  ['verdict', 'Right verdict', 40], ['evidence', 'Key evidence', 25], ['verified_chain', 'Verified chain', 10],
  ['interviewed', 'Interview', 10], ['contained', 'Contained', 15],
];
const ALIASES = { verified_chain: ['verified', 'chain', 'verification'], interviewed: ['interview'], contained: ['containment'] };
/** The API may name a part a little differently, so look at the known other names too. */
export const breakdownRows = (breakdown) => PARTS.map(([key, label, max]) => {
  const found = [key, ...(ALIASES[key] ?? [])].map((k) => breakdown?.[k]).find((v) => v !== undefined);
  return { key, label, max, points: typeof found === 'object' ? found?.points ?? found?.score : found };
}).filter((row) => Number.isFinite(Number(row.points)) && row.points !== null);
