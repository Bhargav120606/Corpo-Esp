import { useEffect, useMemo, useState } from 'react';
import { ContinueButton, SkipCheckpoint } from '../../story/Campaign.jsx';
import { recordStat } from '../../story/campaignStats.js';
import PamPortrait from '../../story/PamPortrait.jsx';
import { blip } from '../../story/sfx.js';
import {
  auditLost, auditWon, BRIEF, buildLog, flagRow, LIVES, OFFICE_RULES, rank, score, startAudit, THREATS,
} from '../../story/vaultGame.js';
import '../../styles/vault.css';

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Checkpoint 4: The Insider Threat & Corporate Vault. One night at the vault: read the badge log and flag the real leaks.
 * brief -> audit -> done.
 */
export default function Vault() {
  const [seed, setSeed] = useState(newSeed);
  const [phase, setPhase] = useState('brief');
  const [lives, setLives] = useState(LIVES);

  const again = () => { setSeed(newSeed()); setLives(LIVES); setPhase('brief'); };

  return (
    <main className="vault">
      <header className="vault-top">
        <strong className="vault-logo">DUNDER MIFFLIN SECURITY</strong>
        <span className="vault-step">
          {['brief', 'audit', 'done'].map((p, i) => <i key={p} className={phase === p ? 'on' : ''}>{i + 1}</i>)}
        </span>
        <span className="vault-exit"><SkipCheckpoint /> <a className="button" href="#/start">Exit to Homepage</a></span>
      </header>
      {phase === 'brief' && <Brief onStart={() => setPhase('audit')} />}
      {phase === 'audit' && <Audit key={seed} seed={seed} onLost={again} onWon={(left) => { setLives(left); recordStat({ vault: { points: score({ lives: left }), lives: left, caught: THREATS } }); setPhase('done'); }} />}
      {phase === 'done' && <Done points={score({ lives })} lives={lives} onAgain={again} />}
    </main>
  );
}

/** Michael talks from the corner, like the guides in the other checkpoints. */
function Boss({ text, mood = 'calm', children }) {
  return (
    <aside className="vault-boss" aria-label="Michael Scott">
      <div className="vault-bubble"><strong>Michael Scott</strong><p>{text}</p>{children}</div>
      <PamPortrait who="michael" mood={mood} talking className="vault-face" />
    </aside>
  );
}

function Brief({ onStart }) {
  return (
    <section className="vault-brief">
      <div className="vault-card">
        <h1>The Insider Threat &amp; Corporate Vault</h1>
        <p className="vault-sub">One night shift: spot the leaks before the Q3 price plan walks out the door.</p>
        <h2>Office rules (what normal looks like)</h2>
        <ul>{OFFICE_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        <p className="vault-note">{BRIEF.warning}</p>
        <button type="button" className="button button-main" onClick={onStart}>Start the night shift</button>
      </div>
      <Boss text={BRIEF.michael} mood="worried" />
    </section>
  );
}

/** The badge log. Click FLAG on a line you think is a real leak. */
function Audit({ seed, onWon, onLost }) {
  const log = useMemo(() => buildLog(seed), [seed]);
  const [state, setState] = useState(startAudit);
  const [verdict, setVerdict] = useState(null);

  const flag = (id) => {
    const { state: next, row } = flagRow(state, log, id);
    if (!row) return;
    setState(next);
    setVerdict(row);
    blip(row.kind === 'leak');
  };
  const won = auditWon(state, log);
  const lost = auditLost(state);
  // Out of staplers counts as a miss on the score card, unless a new night is won later.
  useEffect(() => { if (lost) recordStat({ vault: { points: 0, lives: 0, caught: state.found.length, lost: true } }); }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="vault-play">
      <div className="vault-bar">
        <h2>Night Shift Audit</h2>
        <span aria-label={`${state.lives} of ${LIVES} staplers left`}>
          Staplers: {Array.from({ length: LIVES }, (_, i) => <i key={i} className={`stapler ${i < state.lives ? '' : 'gone'}`} />)}
        </span>
        <span>Leaks found: <b>{state.found.length}/{THREATS}</b></span>
      </div>
      <div className="vault-split">
        <div className="vault-logwrap">
          <table className="vault-log">
            <thead><tr><th>Time</th><th>Who</th><th>What</th><th>Where</th><th>Size</th><th /></tr></thead>
            <tbody>
              {log.rows.map((row) => {
                const hit = state.found.includes(row.id);
                const miss = state.wrong.includes(row.id);
                return (
                  <tr key={row.id} className={hit ? 'hit' : miss ? 'miss' : ''}>
                    <td>{row.time}</td>
                    <td>{row.who}<small>{row.dept}</small></td>
                    <td>{row.what}</td>
                    <td>{row.where}</td>
                    <td>{row.size}</td>
                    <td>
                      {hit ? <b className="tag bad">LEAK</b> : miss ? <b className="tag ok">{row.kind === 'decoy' ? 'OK' : 'NORMAL'}</b>
                        : <button type="button" className="button" disabled={won || lost} onClick={() => flag(row.id)}>FLAG</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <aside className="vault-side">
          <h3>Office rules</h3>
          <ul>{OFFICE_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
          <div className={`vault-verdict ${verdict ? (verdict.kind === 'leak' ? 'good' : 'bad') : ''}`} role="status" aria-live="polite">
            {verdict
              ? <><strong>{verdict.kind === 'leak' ? 'Caught one! ' : 'Oops! '}{verdict.title}</strong><p>{verdict.who}: {verdict.why}</p></>
              : <p>Click FLAG on a line that breaks the rules.</p>}
          </div>
          {won && <button type="button" className="button button-main" onClick={() => onWon(state.lives)}>Finish the shift &gt;</button>}
          {lost && (
            <div className="vault-lost">
              <p>Out of staplers! Michael sends you home. You caught {state.found.length} of {THREATS} leaks.</p>
              <button type="button" className="button button-main" onClick={onLost}>Try again (new night)</button>
              <ContinueButton from={4} className="button">Move on to the ending</ContinueButton>
            </div>
          )}
        </aside>
      </div>
      {won && <Boss text={BRIEF.won} />}
    </section>
  );
}

function Done({ points, lives, onAgain }) {
  return (
    <section className="vault-brief">
      <div className="vault-card">
        <h1>Shift over</h1>
        <p className="vault-sub">Every leak is caught, and the Q3 price plan is still in the vault.</p>
        <p className="vault-score"><b>{points}</b> / 1000</p>
        <p className="vault-rank">Rank: {rank(points)}</p>
        <ul>
          <li>Leaks caught: {THREATS} of {THREATS}</li>
          <li>Wrong flags: {LIVES - lives}</li>
          <li>Staplers left: {lives} of {LIVES}</li>
        </ul>
        <button type="button" className="button" onClick={onAgain}>Play again (new night)</button>
        <ContinueButton from={4} />
      </div>
      <Boss text="That is why I hired you. Well, Dwight did. Anyway, great job!" />
    </section>
  );
}
