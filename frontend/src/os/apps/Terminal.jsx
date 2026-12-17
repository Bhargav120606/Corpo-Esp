import { useEffect, useRef, useState } from 'react';
import { useData } from '../../DataContext.jsx';
import { useStory } from '../../story/StoryContext.jsx';
import { useOs } from '../OsContext.js';
import { runCommand } from '../terminal.js';

const HELLO = [{ lines: ['ShieldOS terminal. Type help and press Enter.'] }];

export default function Terminal() {
  const { client, mode, campaigns, quarantine, refresh } = useData();
  const { open } = useOs();
  const { update } = useStory();
  const [log, setLog] = useState(HELLO);
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const past = useRef({ list: [], at: 0 });
  const end = useRef(null);
  const input = useRef(null);
  const latest = useRef(campaigns.data);
  latest.current = campaigns.data;

  useEffect(() => { end.current.scrollTop = end.current.scrollHeight; }, [log, busy]);
  useEffect(() => { if (!busy) input.current?.focus({ preventScroll: true }); }, [busy]);

  async function submit(event) {
    event.preventDefault();
    if (busy || !client) return;
    const typed = line;
    if (typed.trim()) past.current.list.push(typed);
    past.current.at = past.current.list.length;
    setLine('');
    setBusy(true);
    const result = await runCommand(typed, {
      client, mode, quarantine, open,
      campaigns: () => latest.current,
      scan: async () => {
        if (mode === 'demo') return null;
        const done = await client.run();
        refresh();
        return done;
      },
      onVerified: (id) => update(id, { verified: true }),
    });
    setLog((old) => (result.clear ? [] : [...old, { typed, ...result }]));
    setBusy(false);
  }

  function history(event) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const p = past.current;
    p.at = Math.max(0, Math.min(p.list.length, p.at + step));
    setLine(p.list[p.at] ?? '');
  }

  return (
    <div className="term" ref={end} onClick={() => !window.getSelection().toString() && input.current?.focus({ preventScroll: true })}>
      <div role="log">
        {log.map((entry, i) => (
          <div key={i}>
            {entry.typed !== undefined && <p className="term-typed">shield&gt; {entry.typed}</p>}
            {entry.lines.map((text, j) => <p key={j} className={entry.bad ? 'term-bad' : ''}>{text}</p>)}
          </div>
        ))}
      </div>
      {busy && <p>Working<span className="cursor" aria-hidden="true" /></p>}
      <form onSubmit={submit} hidden={busy}>
        <label htmlFor="term-input">shield&gt;</label>
        <input id="term-input" ref={input} value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={history}
          autoComplete="off" autoCapitalize="off" spellCheck="false" aria-label="Command" />
      </form>
    </div>
  );
}
