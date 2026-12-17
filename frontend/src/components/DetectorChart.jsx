import { DETECTORS, detectorLabel, SEVERITIES } from '../format.js';

/** Alerts per detector type as plain CSS bars. Each row links to the filtered Alerts tab. */
export default function DetectorChart({ alerts }) {
  // Known detectors always show, even at zero. New types from later versions are added after them.
  const types = [...new Set([...Object.keys(DETECTORS), ...alerts.map((a) => a.detector_type)])];
  const rows = types.map((type) => {
    const found = alerts.filter((a) => a.detector_type === type);
    const split = SEVERITIES
      .map((s) => [found.filter((a) => a.severity === s).length, s])
      .filter(([n]) => n)
      .map(([n, s]) => `${n} ${s}`)
      .join(', ');
    return { type, count: found.length, split: split || 'no alerts' };
  });
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <ul className="chart">
      {rows.map(({ type, count, split }) => (
        <li key={type}>
          <a className="chart-row" href={`#/alerts?detector=${encodeURIComponent(type)}`}
            aria-label={`${detectorLabel(type)}: ${count} alerts (${split}). Show them.`}>
            <span className="chart-name">{detectorLabel(type)}</span>
            <span className="chart-plot">
              <i style={{ width: `${(count / max) * 100}%` }} />
              <strong>{count}</strong>
            </span>
            <span className="chart-split">{split}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
