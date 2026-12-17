// Points a careful investigator can get for each part. They add up to 100.
const PARTS = [
  ['verdict', 'Right verdict', 40], ['evidence', 'Key evidence', 25], ['verified_chain', 'Verified chain', 10],
  ['interviewed', 'Interview', 10], ['contained', 'Contained', 15],
];
const ALIASES = { verified_chain: ['verified', 'chain', 'verification'], interviewed: ['interview'], contained: ['containment'] };
/**
 * The API may name a part a little differently, so look at the known other names too.
 * A case without an email campaign has nothing to contain. Its 15 points move to the evidence.
 */
export const breakdownRows = (breakdown, hasCampaign = true) => PARTS.filter(([key]) => hasCampaign || key !== 'contained').map(([key, label, usual]) => {
  const max = key === 'evidence' && !hasCampaign ? 40 : usual;
  const found = [key, ...(ALIASES[key] ?? [])].map((k) => breakdown?.[k]).find((v) => v !== undefined);
  return { key, label, max, points: typeof found === 'object' ? found?.points ?? found?.score : found };
}).filter((row) => Number.isFinite(Number(row.points)) && row.points !== null);
