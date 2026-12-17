import { SEVERITIES, severityRank } from '../format.js';

/** Severity as colour, word and a 1 to 4 bar meter, so it never relies on colour alone. */
export default function SeverityBadge({ severity }) {
  const level = SEVERITIES.length - severityRank(severity);
  return (
    <span className={`badge badge-${severity}`}>
      <span className="badge-meter" aria-hidden="true">
        {SEVERITIES.map((s, i) => <i key={s} className={i < level ? 'on' : ''} />)}
      </span>
      {severity}
    </span>
  );
}
