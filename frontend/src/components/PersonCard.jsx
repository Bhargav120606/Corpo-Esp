import ConfidenceBar from './ConfidenceBar.jsx';

export default function PersonCard({ person: p }) {
  return (
    <article className="person">
      <header>
        <h3>{p.name}</h3>
        {/* `department` is not in the shared contract yet. It appears here once the API sends it. */}
        <p className="soft">{[p.employee_id, p.department].filter(Boolean).join(', ')}</p>
      </header>
      <ConfidenceBar value={p.confidence} />
      <ul className="reasons">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <p className="person-note">{p.note || 'Lead for human review, not a verdict.'}</p>
    </article>
  );
}
