import { useMemo, useState } from 'react';
import { LEVELS } from './analyze.js';
import { inspectAttachment, inspectHeaders, SAMPLE_FILES, SAMPLE_HEADERS } from './inspect.js';
import { addLog } from './shieldLog.js';
import { CheckRow } from './ShieldUi.jsx';

/** Paste email headers and attachment names: Thor checks SPF, DKIM, DMARC, mismatches and risky files. */
export default function HeaderLab() {
  const [headers, setHeaders] = useState(SAMPLE_HEADERS['Fake HR offer']);
  const [files, setFiles] = useState(SAMPLE_FILES);
  const hdr = useMemo(() => inspectHeaders(headers), [headers]);
  const atts = useMemo(() => files.split(/\r?\n|,/).map((f) => f.trim()).filter(Boolean).map(inspectAttachment), [files]);

  const logHeader = () => hdr && addLog({ type: 'header', target: hdr.from, level: hdr.level, score: hdr.score, action: hdr.level === 'safe' ? 'allowed' : 'blocked', notes: hdr.checks.filter((c) => !c.ok).map((c) => c.name).join('; ') });
  const logFiles = () => atts.forEach((a) => addLog({ type: 'attachment', target: a.name, level: a.level, score: a.level === 'dangerous' ? 80 : a.level === 'suspicious' ? 40 : 0, action: a.level === 'safe' ? 'allowed' : 'blocked', notes: a.reasons[0] }));

  return (
    <div className="shield-grid">
      <h2 style={{ margin: 0 }}>Email Header &amp; Attachment Inspector</h2>
      <p style={{ margin: 0, color: '#475569' }}>Paste the raw headers of a suspicious email, and the names of its attachments. Nothing leaves Thor.</p>

      <div className="shield-card">
        <h3>1. Headers</h3>
        <div className="shield-chips" style={{ marginBottom: 8 }}>
          {Object.keys(SAMPLE_HEADERS).map((k) => (
            <button key={k} type="button" className="button" style={{ fontSize: 12 }} onClick={() => setHeaders(SAMPLE_HEADERS[k])}>Sample: {k}</button>
          ))}
        </div>
        <textarea className="shield-field" rows={8} value={headers} onChange={(e) => setHeaders(e.target.value)} aria-label="Raw email headers" spellCheck={false} />
        {!hdr && <p style={{ color: '#b91c1c', fontSize: 13 }}>Thor needs at least a From: line.</p>}
        {hdr && (
          <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
            <strong style={{ color: LEVELS[hdr.level].color }}>Header risk {hdr.score}/100 · {LEVELS[hdr.level].label}</strong>
            {hdr.checks.map((c) => <CheckRow key={c.name} ok={c.ok} name={c.name} why={c.why} />)}
            <div><button type="button" className="button" onClick={logHeader}>Save result to Security Log</button></div>
          </div>
        )}
      </div>

      <div className="shield-card">
        <h3>2. Attachments</h3>
        <textarea className="shield-field" rows={4} value={files} onChange={(e) => setFiles(e.target.value)} aria-label="Attachment file names, one per line" spellCheck={false} />
        <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
          {atts.map((a) => <CheckRow key={a.name} ok={a.level === 'safe'} warn={a.level === 'suspicious'} name={`${a.name} · ${LEVELS[a.level].label}`} why={a.reasons.join(' ')} />)}
          {atts.length > 0 && <div><button type="button" className="button" onClick={logFiles}>Save results to Security Log</button></div>}
        </div>
      </div>
    </div>
  );
}
