import { CASE_TYPES } from '../format.js';
import Window from './Window.jsx';

/** The story version of a case. Shows nothing until the data has a narrative. */
export default function CaseFile({ c }) {
  if (!c.narrative) return null;
  return (
    <Window file="case-file.txt" title="Case file">
      <div className="case-file">
        <p>{c.narrative}</p>
        {CASE_TYPES[c.case_type] && <span className={`stamp stamp-${c.case_type}`}>{CASE_TYPES[c.case_type]}</span>}
      </div>
    </Window>
  );
}
