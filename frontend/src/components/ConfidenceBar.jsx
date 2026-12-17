import { percent } from '../format.js';

export default function ConfidenceBar({ value }) {
  const text = percent(value);
  return (
    <div className="confidence">
      <span className="confidence-label">Confidence <strong>{text}</strong></span>
      <span className="confidence-track" aria-hidden="true"><i style={{ width: text === 'n/a' ? 0 : text }} /></span>
    </div>
  );
}
