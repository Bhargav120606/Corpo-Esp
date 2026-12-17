import DownloadReport from '../components/DownloadReport.jsx';
import { VERDICTS } from './CallPanel.jsx';
import Dialog from './Dialog.jsx';

const OUTCOMES = {
  case_solved: ['CASE SOLVED', 'stamp-valid'],
  partly_solved: ['PARTLY SOLVED', 'stamp-partly'],
  wrong_call: ['WRONG CALL', 'stamp-broken'],
};

// Points a careful investigator can get for each part. They add up to 100.
const PARTS = [
  ['verdict', 'Right verdict', 40], ['evidence', 'Key evidence', 25], ['verified_chain', 'Verified chain', 10],
  ['interviewed', 'Interview', 10], ['contained', 'Contained', 15],
];
const ALIASES = { verified_chain: ['verified', 'chain', 'verification'], interviewed: ['interview'], contained: ['containment'] };
/** The API may name a part a little differently, so look at the known other names too. */
export const breakdownRows = (breakdown) => PARTS.map(([key, label, max]) => {
  const found = [key, ...(ALIASES[key] ?? [])].map((k) => breakdown?.[k]).find((v) => v !== undefined);
  return { key, label, max, points: typeof found === 'object' ? found?.points ?? found?.score : found };
}).filter((row) => Number.isFinite(Number(row.points)) && row.points !== null);

export default function CallResult({ caseId, result, counted, onClose }) {
  const [text, style] = OUTCOMES[result.outcome] ?? [result.outcome, ''];
  return (
    <Dialog file="verdict.txt" title={`Result for ${caseId}`} onClose={onClose}>
      <div className="result">
        <div className="result-top">
          <span className={`stamp result-stamp ${style}`}>{text}</span>
          <p className="result-score"><strong>{result.score}</strong> out of 100</p>
        </div>
        <p>The right call was: <strong>{VERDICTS[result.correct_verdict]?.[0] ?? result.correct_verdict}</strong>.{!counted && ' Only your first call on a case adds to your score.'}</p>
        {result.breakdown && (
          <dl className="breakdown">
            {breakdownRows(result.breakdown).map((r) => <div key={r.key}><dt>{r.label}</dt><dd>{Number(r.points)} of {r.max}</dd></div>)}
          </dl>
        )}
        <ul className="reasons">{(result.feedback ?? []).map((line) => <li key={line}>{line}</li>)}</ul>
        <div className="result-actions">
          <DownloadReport caseId={caseId} />
          <a className="button button-main" href="#/office" onClick={onClose}>Back to the office</a>
        </div>
      </div>
    </Dialog>
  );
}
