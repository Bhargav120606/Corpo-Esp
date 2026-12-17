import { formatRange, headline, plural } from '../format.js';
import ConfidenceBar from './ConfidenceBar.jsx';
import SeverityBadge from './SeverityBadge.jsx';

export default function CaseCard({ summary: c }) {
  return (
    <a className="case-card" href={`#/cases/${encodeURIComponent(c.case_id)}`}>
      <span className="case-top">
        <span className="case-id">{c.case_id}</span>
        <SeverityBadge severity={c.severity} />
      </span>
      <span className="case-title">{headline(c)}</span>
      {c.chapter_title && <span className="case-sub">{c.title}</span>}
      {c.top_person ? (
        <span className="case-person">
          <span>Top lead: <strong>{c.top_person.name}</strong> ({c.top_person.employee_id})</span>
          <ConfidenceBar value={c.top_person.confidence} />
        </span>
      ) : <span className="case-person soft">No person of interest yet</span>}
      <span className="case-meta">
        <span>{plural(c.alert_count, 'alert')}</span>
        <span>{formatRange(c.first_seen, c.last_seen)}</span>
      </span>
    </a>
  );
}
