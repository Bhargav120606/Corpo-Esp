export default function StatTile({ label, value, detail }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        <span className="stat-value">{value}</span>
        <span className="stat-detail">{detail}</span>
      </dd>
    </div>
  );
}
