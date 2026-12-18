import { useCallback, useEffect, useState } from 'react';
import { useData } from '../../DataContext.jsx';
import { formatMoment } from '../../format.js';
import '../../styles/datareq.css';

const PLACES = [
  { channel: 'codebook', label: 'Desk drawer', hint: 'Open the red codebook' },
  { channel: 'phone', label: 'Desk phone', hint: 'Call the branch manager' },
  { channel: 'card', label: 'Courier envelope', hint: 'Read the printed card' },
];

/** Inter-branch data request: mail a branch, get a coded reply, find the key somewhere else and decode it. */
export default function BranchLink() {
  const { client } = useData();
  const [brief, setBrief] = useState(null);
  const [mails, setMails] = useState([]);
  const [chart, setChart] = useState(null);
  const [note, setNote] = useState('');
  const [letters, setLetters] = useState(['', '', '', '']);
  const [busy, setBusy] = useState(false);

  const begin = useCallback(async () => {
    if (!client) return;
    setBusy(true);
    try {
      const fresh = await client.datareqStart();
      setBrief(fresh); setMails([]); setChart(null); setLetters(['', '', '', '']);
      setNote('A new request is ready. Read the memo, then fill in the form.');
    } catch (error) {
      setNote(error.message);
    } finally {
      setBusy(false);
    }
  }, [client]);

  // Every time the app opens it is a new random request.
  useEffect(() => { begin(); }, [begin]);

  async function pick(choice) {
    if (!brief?.current || busy) return;
    setBusy(true);
    try {
      const res = await client.datareqSend(brief.session_id, brief.current.id, choice);
      setBrief(res); setNote(res.message);
      setMails(await client.datareqInbox(res.session_id));
    } catch (error) {
      setNote(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function look(channel) {
    const found = await client.datareqChart(brief.session_id, channel);
    if (!found) { setNote('You look there, but there is nothing useful.'); return; }
    setChart(found.chart);
    setNote('You found the key. Match each coded letter to its real letter.');
  }

  async function decode() {
    const res = await client.datareqAnswer(brief.session_id, letters.join(''));
    setBrief(res); setNote(res.message);
  }

  if (!brief) return <div className="dr-app"><p className="dr-note">{note || 'Opening the branch link...'}</p></div>;
  const strikes = Array.from({ length: brief.max_strikes }, (_, i) => i < brief.strikes);

  return (
    <div className="dr-app">
      <header className="dr-head">
        <p className="dr-memo">{brief.memo}</p>
        <div className="dr-strikes" aria-label={`${brief.strikes} of ${brief.max_strikes} strikes`}>
          {strikes.map((hit, i) => <span key={i} className={hit ? 'dr-strike hit' : 'dr-strike'} />)}
        </div>
      </header>

      <div className="dr-cols">
        <section className="dr-panel">
          <h3>Request form</h3>
          <ol className="dr-steps">
            {brief.steps.map((s) => (
              <li key={s.id} className={brief.done.includes(s.id) ? 'done' : brief.current?.id === s.id ? 'now' : ''}>{s.prompt}</li>
            ))}
          </ol>
          {brief.current && (
            <div className="dr-options">
              {brief.current.options.map((o) => (
                <button key={o} type="button" disabled={busy} onClick={() => pick(o)}>{o}</button>
              ))}
            </div>
          )}
          {brief.failed && <p className="dr-bad">The branch locked you out. <button type="button" onClick={begin}>Start a new request</button></p>}
        </section>

        <section className="dr-panel">
          <h3>Inbox</h3>
          {mails.length === 0 && <p className="dr-muted">No mail yet. Finish the form to send your request.</p>}
          {mails.map((m) => (
            <article key={m.event_id} className={`dr-mail ${m.direction}`}>
              <b>{m.subject}</b>
              <small>{m.direction === 'inbound' ? `From ${m.display_name}` : `To ${m.to_address}`} · {formatMoment(m.timestamp)}</small>
              <p>{m.body_snippet}</p>
            </article>
          ))}
        </section>
      </div>

      {brief.unlocked && !brief.solved && (
        <section className="dr-panel dr-decode">
          <h3>Find the key, then decode</h3>
          <div className="dr-places">
            {PLACES.map((p) => <button key={p.channel} type="button" onClick={() => look(p.channel)}>{p.label}<small>{p.hint}</small></button>)}
          </div>
          {chart && (
            <table className="dr-chart"><tbody>
              <tr>{Object.keys(chart).map((k) => <th key={k}>{k}</th>)}</tr>
              <tr>{Object.values(chart).map((v, i) => <td key={i}>{v}</td>)}</tr>
            </tbody></table>
          )}
          <div className="dr-answer">
            {letters.map((l, i) => (
              <input key={i} maxLength={1} value={l} aria-label={`Letter ${i + 1}`}
                onChange={(e) => setLetters((old) => old.map((x, j) => (j === i ? e.target.value.toUpperCase().replace(/[^A-Z]/g, '') : x)))} />
            ))}
            <button type="button" disabled={letters.some((l) => !l) || brief.failed} onClick={decode}>Submit code</button>
          </div>
        </section>
      )}

      {brief.solved && (
        <p className="dr-good">
          Code accepted. The branch released the data.{' '}
          <a className="dr-link" href="#/interview/CASE-MYSTERY">Continue to the spy interview</a>{' '}
          <button type="button" onClick={begin}>New request</button>
        </p>
      )}
      {!brief.solved && <p className="dr-muted"><a className="dr-link" href="#/interview/CASE-MYSTERY">Skip to the spy interview</a></p>}
      {note && <p className="dr-note" role="status">{note}</p>}
    </div>
  );
}
