import { detectorLabel } from '../format.js';
import SeverityBadge from './SeverityBadge.jsx';
import { Empty } from './States.jsx';

export default function RelatedAlerts({ alerts }) {
  if (!alerts.length) return <Empty>No alerts are linked to this case.</Empty>;
  return (
    <ul className="alert-list">
      {alerts.map((a) => (
        <li key={a.alert_id}>
          <div className="alert-top">
            <SeverityBadge severity={a.severity} />
            <span className="soft">{a.alert_id}</span>
          </div>
          <h3>{a.title}</h3>
          <p>{a.explanation}</p>
          <p className="soft">{detectorLabel(a.detector_type)}, score {a.score.toFixed(2)}</p>
        </li>
      ))}
    </ul>
  );
}
