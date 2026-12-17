import { useState } from 'react';
import { detectorLabel, formatMoment, plural, severityRank } from '../format.js';
import SeverityBadge from './SeverityBadge.jsx';
import { usePaged } from './ShowMore.jsx';

// `sort` compares in the column's most useful first order; a second click reverses it.
const COLUMNS = [
  { key: 'severity', label: 'Severity', order: 'descending', sort: (a, b) => severityRank(a.severity) - severityRank(b.severity) || b.score - a.score },
  { key: 'alert', label: 'Alert' },
  { key: 'employee', label: 'Employee', order: 'ascending', sort: (a, b) => a.employee_id.localeCompare(b.employee_id) },
  { key: 'detector', label: 'Detector', order: 'ascending', sort: (a, b) => detectorLabel(a.detector_type).localeCompare(detectorLabel(b.detector_type)) },
  { key: 'score', label: 'Score', order: 'descending', sort: (a, b) => b.score - a.score },
  { key: 'time', label: 'First seen', order: 'descending', sort: (a, b) => Date.parse(b.first_seen) - Date.parse(a.first_seen) },
];
const opposite = { ascending: 'descending', descending: 'ascending' };

export default function AlertsTable({ alerts, names }) {
  const [{ key, reversed }, setSort] = useState({ key: 'severity', reversed: false });
  const { sort } = COLUMNS.find((c) => c.key === key);
  const sorted = [...alerts].sort((a, b) => (reversed ? sort(b, a) : sort(a, b)));
  const { visible, more } = usePaged(sorted);

  return (
    <>
      <div className="table-wrap">
        <table className="alerts-table">
          <thead>
            <tr>
              {COLUMNS.map((c) => {
                if (!c.sort) return <th key={c.key} scope="col">{c.label}</th>;
                const active = c.key === key;
                const direction = active && reversed ? opposite[c.order] : c.order;
                return (
                  <th key={c.key} scope="col" aria-sort={active ? direction : undefined}>
                    <button type="button" className="sort" onClick={() => setSort({ key: c.key, reversed: active && !reversed })}>
                      {c.label}<span aria-hidden="true">{active ? (direction === 'ascending' ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((a) => (
              <tr key={a.alert_id}>
                <td><SeverityBadge severity={a.severity} /></td>
                <td className="alert-cell">
                  <strong>{a.title}</strong>
                  <p>{a.explanation}</p>
                  <p className="soft">{a.alert_id}, {plural(a.event_ids.length, 'event')}</p>
                </td>
                <td>{a.employee_id}{names.has(a.employee_id) && <><br /><span className="soft">{names.get(a.employee_id)}</span></>}</td>
                <td>{detectorLabel(a.detector_type)}</td>
                <td>{a.score.toFixed(2)}</td>
                <td className="nowrap">{formatMoment(a.first_seen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more}
    </>
  );
}
