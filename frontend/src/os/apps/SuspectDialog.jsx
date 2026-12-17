import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { offsetsIn, overlaps, pieces } from '../reportStore.js';

const KINDS = [['phishing', 'Phishing'], ['suspicious', 'Suspicious'], ['impersonation', 'Impersonation']];
const PARTS = [['from', 'From'], ['subject', 'Subject'], ['body', 'Message'], ['link', 'Link']];

/** Floating form: pick a kind, underline what looks wrong by selecting it, say why. */
export default function SuspectDialog({ mail, onCancel, onSubmit }) {
  const [kind, setKind] = useState('phishing');
  const [marks, setMarks] = useState([]);   // { part, start, end, text }
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const box = useRef(null);

  // Selecting text inside one part of the email underlines it.
  const underline = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const host = (range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest('[data-part]');
    if (!host || !box.current?.contains(host)) return;
    const part = host.dataset.part;
    const { start, end } = offsetsIn(host, range);
    const text = mail[part].slice(start, end);
    const trimmed = text.trim();
    if (!trimmed) return;
    const lead = text.length - text.trimStart().length;
    const mark = { part, start: start + lead, end: start + lead + trimmed.length, text: trimmed };
    sel.removeAllRanges();
    if (overlaps(marks.filter((m) => m.part === part), mark)) {
      setNote('That part is already underlined. Click an underline to remove it.');
      return;
    }
    setNote('');
    setMarks([...marks, mark]);
  };

  const remove = (mark) => setMarks(marks.filter((m) => m !== mark));
  const ready = marks.length > 0 && why.trim().length > 0;

  return createPortal(
    <div className="suspect-back" role="presentation">
      <div className="suspect" role="dialog" aria-modal="true" aria-labelledby="suspect-title" ref={box}>
        <header className="suspect-head">
          <h3 id="suspect-title">Why do you think this email is not safe?</h3>
          <button type="button" className="button" onClick={onCancel} aria-label="Close">x</button>
        </header>

        <fieldset className="suspect-kinds">
          <legend>What do you think it is?</legend>
          {KINDS.map(([id, label]) => (
            <label key={id} className="check"><input type="radio" name="kind" checked={kind === id} onChange={() => setKind(id)} /> {label}</label>
          ))}
        </fieldset>

        <p className="soft suspect-help">Select the words that look wrong with your mouse. They get underlined. Click an underline to remove it.</p>
        <div className="suspect-mail" onMouseUp={underline}>
          {PARTS.filter(([id]) => mail[id]).map(([id, label]) => (
            <div key={id} className="suspect-line">
              <span className="suspect-label">{label}</span>
              <span className={`suspect-text ${id === 'link' ? 'fake-link' : ''}`} data-part={id}>
                {pieces(mail[id], marks.filter((m) => m.part === id)).map((p, i) => (p.mark
                  ? <u key={i} className="suspect-mark" title="Click to remove" onClick={(e) => { e.stopPropagation(); remove(marks.find((m) => m.part === id && m.start === p.mark.start)); }}>{p.text}</u>
                  : <span key={i}>{p.text}</span>))}
              </span>
            </div>
          ))}
        </div>
        {note && <p className="suspect-note" role="status">{note}</p>}
        <p className="soft">{marks.length ? `Underlined: ${marks.length}` : 'Nothing underlined yet.'}</p>

        <label className="suspect-why">
          <span>Why do you think so?</span>
          <textarea rows="4" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Write your reason here" />
        </label>

        <div className="suspect-actions">
          <button type="button" className="button" onClick={onCancel}>Cancel</button>
          <button type="button" className="button button-main" disabled={!ready}
            onClick={() => onSubmit({ kind, marks, why: why.trim() })}>Send report</button>
        </div>
        {!ready && <p className="soft suspect-need">To send: underline at least one place and write your reason.</p>}
      </div>
    </div>,
    document.body,
  );
}
