import { useData } from '../DataContext.jsx';
import DownloadReport from '../components/DownloadReport.jsx';
import { breakdownRows } from './breakdown.js';
import { VERDICTS } from './CallPanel.jsx';
import Dialog from './Dialog.jsx';

const OUTCOMES = {
  case_solved: ['CASE SOLVED', 'stamp-valid'],
  partly_solved: ['PARTLY SOLVED', 'stamp-partly'],
  wrong_call: ['WRONG CALL', 'stamp-broken'],
};

export default function CallResult({ caseId, result, counted, onClose }) {
  const { campaigns } = useData();
  const hasCampaign = campaigns.data.some((c) => c.linked_case_ids.includes(caseId));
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
            {breakdownRows(result.breakdown, hasCampaign).map((r) => <div key={r.key}><dt>{r.label}</dt><dd>{Number(r.points)} of {r.max}</dd></div>)}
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
