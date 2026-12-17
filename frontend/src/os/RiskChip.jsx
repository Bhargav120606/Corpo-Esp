import { percent } from '../format.js';
import { riskChip } from './mailModel.js';

export default function RiskChip({ verdict, risk }) {
  const { label, tone } = riskChip(verdict);
  return <span className={`risk risk-${tone}`}>{label}{risk !== undefined && ` ${percent(risk)}`}</span>;
}
