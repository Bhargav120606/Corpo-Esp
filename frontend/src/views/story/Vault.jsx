import { useMemo, useState } from 'react';
import { ContinueButton } from '../../story/Campaign.jsx';
import { recordStat } from '../../story/campaignStats.js';
import PamPortrait from '../../story/PamPortrait.jsx';
import { blip } from '../../story/sfx.js';
import {
  auditLost, auditWon, BRIEF, buildLog, DOCS, flagRow, LIVES, makeVault, OFFICE_RULES, penTest, rank, ROLES, score, startAudit, THREATS, toggleCell,
} from '../../story/vaultGame.js';
import '../../styles/vault.css';

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Checkpoint 4: The Insider Threat & Corporate Vault. A two-round office mini game.
 * brief -> audit (flag the real leaks) -> vault (fix who can open what) -> done.
 */
export default function Vault() {
  const [seed, setSeed] = useState(newSeed);
  const [phase, setPhase] = useState('brief');
  const [failedLocks, setFailedLocks] = useState(0);
  const [lives, setLives] = useState(LIVES);

  const again = () => { setSeed(newSeed()); setFailedLocks(0); setLives(LIVES); setPhase('brief'); };

  return (
    <main className="vault">
      <header className="vault-top">
        <strong className="vault-logo">DUNDER MIFFLIN SECURITY</strong>
        <span className="vault-step">
          {['brief', 'audit', 'vault', 'done'].map((p, i) => <i key={p} className={phase === p ? 'on' : ''}>{i + 1}</i>)}
        </span>
        <a className="button vault-exit" href="#/start">Exit to Homepage</a>
      </header>
      {phase === 'brief' && <Brief onStart={() => setPhase('audit')} />}
      {phase === 'audit' && <Audit key={seed} seed={seed} onLost={again} onWon={(left) => { setLives(left); setPhase('vault'); }} />}
      {phase === 'vault' && <VaultRound key={seed} seed={seed} onLocked={(fails) => { setFailedLocks(fails); recordStat({ vault: { points: score({ lives, failedLocks: fails }), lives, fails } }); setPhase('done'); }} />}
      {phase === 'done' && <Done points={score({ lives, failedLocks })} lives={lives} failedLocks={failedLocks} onAgain={again} />}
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
        <p className="vault-sub">Round 1: spot the leak. Round 2: lock the vault.</p>
        <h2>Office rules (what normal looks like)</h2>
        <ul>{OFFICE_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        <p className="vault-note">{BRIEF.warning}</p>
        <button type="button" className="button button-main" onClick={onStart}>Start the night shift</button>
      </div>
      <Boss text={BRIEF.michael} mood="worried" />
    </section>
  );
}

/** Round 1: the badge log. Click FLAG on a line you think is a real leak. */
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

  return (
    <section className="vault-play">
      <div className="vault-bar">
        <h2>Round 1: Night Shift Audit</h2>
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
          {won && <button type="button" className="button button-main" onClick={() => onWon(state.lives)}>Lock the vault &gt;</button>}
          {lost && (
            <div className="vault-lost">
              <p>Out of staplers! Michael sends you home. A new night, a new log.</p>
              <button type="button" className="button button-main" onClick={onLost}>Try again</button>
            </div>
          )}
        </aside>
      </div>
      {won && <Boss text={BRIEF.vault} />}
    </section>
  );
}

/** Round 2: the permission table. Toggle cells, then Dwight tries to break in. */
function VaultRound({ seed, onLocked }) {
  const [matrix, setMatrix] = useState(() => makeVault(seed));
  const [fails, setFails] = useState(0);
  const [test, setTest] = useState(null);

  const toggle = (docId, role) => { setMatrix((m) => toggleCell(m, docId, role)); setTest(null); blip(true); };
  const run = () => {
    const result = penTest(matrix, seed + fails);
    setTest(result);
    blip(result.passed);
    if (!result.passed) setFails(fails + 1);
  };

  return (
    <section className="vault-play">
      <div className="vault-bar">
        <h2>Round 2: Vault Keeper</h2>
        <span>Failed pen-tests: <b>{fails}</b></span>
      </div>
      <div className="vault-split">
        <div className="vault-logwrap">
          <table className="vault-matrix">
            <thead><tr><th>File</th>{ROLES.map((role) => <th key={role}>{role}</th>)}</tr></thead>
            <tbody>
              {DOCS.map((doc) => (
                <tr key={doc.id}>
                  <th scope="row">{doc.name}</th>
                  {ROLES.map((role) => {
                    const yes = matrix[doc.id][role];
                    return (
                      <td key={role}>
                        <button type="button" className={`cell ${yes ? 'yes' : 'no'}`} aria-pressed={yes} aria-label={`${role} ${yes ? 'can' : 'cannot'} open ${doc.name}`} onClick={() => toggle(doc.id, role)}>
                          {yes ? 'OPEN' : 'LOCKED'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="vault-note">Rule: each file is opened only by the departments that need it. Managers see sales and finance files. IT looks after backups. Temps see nothing secret.</p>
        </div>
        <aside className="vault-side">
          <button type="button" className="button button-main" onClick={run}>Run Dwight&apos;s pen-test</button>
          <div className="vault-verdict" role="status" aria-live="polite">
            {!test && <p>Dwight is waiting at the vault door in a ski mask.</p>}
            {test && (
              <>
                <strong>{test.passed ? 'Vault secure! Dwight gave up.' : `Dwight found ${test.wrong} problem${test.wrong === 1 ? '' : 's'}.`}</strong>
                <ul className="vault-results">
                  {test.results.map((r) => (
                    <li key={`${r.docId}-${r.role}`} className={r.ok ? 'pass' : 'fail'}>
                      {r.ok ? 'OK' : 'FAIL'} - {r.who} ({r.role}) {r.granted ? 'opened' : 'was blocked from'} {r.doc}
                      {!r.ok && <small>{r.shouldAllow ? ' They need this file.' : ' They should not get in.'}</small>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {test?.passed && <button type="button" className="button button-main" onClick={() => onLocked(fails)}>Finish the shift &gt;</button>}
        </aside>
      </div>
    </section>
  );
}

function Done({ points, lives, failedLocks, onAgain }) {
  return (
    <section className="vault-brief">
      <div className="vault-card">
        <h1>Case closed</h1>
        <p className="vault-sub">The leak is stopped and the vault is locked.</p>
        <p className="vault-score"><b>{points}</b> / 1000</p>
        <p className="vault-rank">Rank: {rank(points)}</p>
        <ul>
          <li>Staplers left: {lives} of {LIVES}</li>
          <li>Failed pen-tests: {failedLocks}</li>
        </ul>
        <button type="button" className="button" onClick={onAgain}>Play again (new night)</button>
        <ContinueButton from={4} />
      </div>
      <Boss text="That is why I hired you. Well, Dwight did. Anyway, great job!" />
    </section>
  );
}
