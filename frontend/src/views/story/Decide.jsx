import { useEffect, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { useData } from '../../DataContext.jsx';
import { ContinueButton } from '../../story/Campaign.jsx';
import { getEmployeeBadge } from '../../demo/suspects.js';
import { arms, boss } from '../../story/pixel/bossRoom.js';
import { toCanvas } from '../../story/pixel/grid.js';
import { activityOf, checkDecision, culpritOf, NOBODY } from '../../story/decide.js';
import { suspicion } from '../../story/suspicion.js';
import { useStory } from '../../story/StoryContext.jsx';
import { useTypewriter } from '../../story/useTypewriter.js';
import { recordSuspect } from '../../story/campaignStats.js';
import Reveal, { failShots } from './Reveal.jsx';

const BOSS_LINE = "Okay everybody, coffee table. Now. We've heard enough. Let's decide the suspect.";
const SEATS = ['#ff5470', '#36d6f2', '#86e35b', '#ffb52e', '#b98cff'];

/**
 * The end of the investigation. Michael calls everyone to the coffee table,
 * each person sits with what they did, and you pick who did it.
 */
export default function Decide({ c, cast, back }) {
  const [stage, setStage] = useState('boss');
  return stage === 'boss'
    ? <BossCall onDone={() => setStage('table')} />
    : <CoffeeTable c={c} cast={cast} back={back} />;
}

/** Stock-market Michael Scott sprite (body + folded arms) from the opening boss room. */
function StockMarketMichael({ talking }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return undefined;
    ctx.imageSmoothingEnabled = false;
    const draw = (mouth, blink) => {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(toCanvas(boss({ mood: 'angry', mouth, blink })), 0, 0);
      ctx.drawImage(toCanvas(arms('folded')), 0, 0);
    };
    draw(0, false);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let tick = 0;
    const timer = setInterval(() => {
      tick += 1;
      draw(talking && tick % 2 ? 1 : 0, tick % 28 === 0);
    }, 120);
    return () => clearInterval(timer);
  }, [talking]);

  return (
    <canvas
      ref={ref}
      width={160}
      height={150}
      style={{ width: 'min(360px, 60vw)', height: 'auto', imageRendering: 'pixelated', display: 'block' }}
      aria-hidden="true"
    />
  );
}

/** Michael says it is time to decide, in the box of the opening cutscene. */
export function BossCall({ onDone }) {
  const [text, done] = useTypewriter(BOSS_LINE, { speed: 30 });
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return;
      if (e.target.closest?.('button, a, input, textarea')) return;
      e.preventDefault();
      onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);
  return (
    <section className="boss-call" onClick={onDone} aria-label="Michael calls everyone to the coffee table">
      <span className="blinds blinds-left" aria-hidden="true" />
      <span className="blinds blinds-right" aria-hidden="true" />
      <span className="wainscot" aria-hidden="true" />
      <figure className="boss-call-actor"><StockMarketMichael talking={!done} /></figure>
      <div className="stage-line boss-line">
        <strong>Michael Scott</strong>
        <p aria-hidden="true">{text}{!done && <span className="cursor" />}</p>
        <p className="sr-only">{BOSS_LINE}</p>
      </div>
      <button type="button" className="button button-main boss-go" onClick={onDone}>To the coffee table ▸</button>
    </section>
  );
}

/** Everyone around the coffee table, each with their likely-suspect score and what they did. */
function CoffeeTable({ c, cast, back }) {
  const { progress, update } = useStory();
  const [answer, setAnswer] = useState(null);
  const [picked, setPicked] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const [failed, setFailed] = useState(null); // 'cutscene', then 'screen'
  // The meter the player filled while investigating. With nothing pointed out yet, the case's own lead stands out.
  const mine = progress(c.case_id);
  const scores = Object.fromEntries(cast.map((p) => [p.employee_id, suspicion(mine, p.employee_id).score]));
  const top = Math.max(0, ...Object.values(scores));
  const leadTop = Math.max(...cast.map((p) => (p.isLead ? p.confidence ?? 0 : 0)));
  const isObvious = (p) => (top > 0 ? scores[p.employee_id] === top : p.isLead && p.confidence === leadTop && leadTop > 0);

  const { client } = useData();
  const [checking, setChecking] = useState(false);

  // The Mystery Spy is drawn at random on the server, so only the server knows who it is: ask it.
  async function check(id) {
    if (!c.is_mystery || !client?.accuse) return checkDecision(c, id);
    const verdict = id === NOBODY ? 'clear' : 'accuse';
    const res = await client.accuse(c.case_id, { employee_id: id === NOBODY ? '' : id, verdict, evidence_ids: [], verified_chain: false, interviewed: true });
    const right = verdict === 'accuse' && res?.outcome !== 'wrong_call';
    return { right, why: right ? 'The logs, the USB copy and the late-night export all lead to them.' : '' };
  }

  async function decide(id) {
    if (checking) return;
    setChecking(true);
    let next;
    try { next = await check(id); } catch { next = { right: false, why: '' }; } finally { setChecking(false); }
    setAnswer({ ...next, id });
    if (next.right && id !== NOBODY) setRevealing(true); // the big moment plays first
    // For the score card at the end: who was named, and whether it was right. A wrong call loses this case, not the campaign.
    recordSuspect(c.case_id, { picked: id, right: next.right, culprit: c.is_mystery ? null : culpritOf(c) });
    if (!next.right) { setFailed('cutscene'); return; }
    update(c.case_id, (old) => {
      if (!next.right) return { missed: true };
      const score = old.firstScore ?? (old.missed ? 50 : 100); // full points only on the first try
      return { firstScore: score, result: { outcome: 'case_solved', score, correct_verdict: id === NOBODY ? 'clear' : 'accuse' } };
    });
  }

  const name = (id) => (id === NOBODY ? 'nobody at this table' : getEmployeeBadge(id).name);
  const chosen = picked && (picked === NOBODY ? null : cast.find((p) => p.employee_id === picked));

  if (failed === 'cutscene') return <Reveal c={c} cast={cast} culpritId={answer.id} shots={failShots(cast, answer.id)} label="The wrong person is named" onDone={() => setFailed('screen')} />;
  if (failed === 'screen') return <CaseLost name={name(answer.id)} caseId={c.case_id} back={back} />;
  if (revealing) return <Reveal c={c} cast={cast} culpritId={answer.id} onDone={() => setRevealing(false)} />;

  return (
    <section className="table-room" aria-labelledby="table-title">
      <header className="lineup-head">
        <div>
          <span className="lineup-kicker">{c.case_id} · The coffee table</span>
          <h2 id="table-title">Who is the suspect?</h2>
          <p>Everyone is at the table. Look at what each of them did, then make your call.</p>
        </div>
        <a className="button" href={back}>← Question more</a>
      </header>

      <div className="table-scene">
        <ul className="table-seats">
          {cast.map((p, i) => {
            const badge = getEmployeeBadge(p.employee_id, p);
            const sus = scores[p.employee_id];
            const obvious = isObvious(p);
            return (
              <li key={p.employee_id} style={{ '--seat': SEATS[i % SEATS.length], '--delay': `${i * 120}ms` }}>
                <button
                  type="button"
                  className={`seat ${obvious ? 'is-obvious' : ''} ${picked === p.employee_id ? 'is-picked' : ''}`}
                  aria-pressed={picked === p.employee_id}
                  disabled={answer?.right}
                  onClick={() => setPicked(p.employee_id)}
                >
                  <span className="seat-name">{badge.name}</span>
                  <span className="seat-photo"><Avatar id={p.employee_id} size={150} detailed /></span>
                  <span className="sus" aria-label={`Likely suspect: ${sus} percent`}>
                    <span className="sus-label">Likely suspect</span>
                    <span className="sus-bar"><i style={{ width: `${sus}%` }} /></span>
                    <span className="sus-num">{sus}%</span>
                  </span>
                  <span className="seat-activity-title">{obvious ? 'Suspect activity' : 'Activity'}</span>
                  <ul className="seat-activity">
                    {activityOf(c, p).map((line) => <li key={line}>{line}</li>)}
                  </ul>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="coffee-table" aria-hidden="true">
          <span className="mug mug-1" /><span className="mug mug-2" /><span className="mug mug-3" />
          <span className="table-file">CASE FILE</span>
        </div>
      </div>

      <div className="table-call" aria-live="polite">
        {!answer?.right && (
          <>
            <button type="button" className={`button nobody ${picked === NOBODY ? 'is-picked' : ''}`} aria-pressed={picked === NOBODY} onClick={() => setPicked(NOBODY)}>
              None of them did it
            </button>
            <button type="button" className="button button-main" disabled={!picked || checking} onClick={() => decide(picked)}>
              {picked ? `Name ${chosen ? chosen.name ?? getEmployeeBadge(picked).name : 'nobody'} as the suspect ▸` : 'Pick a person first'}
            </button>
          </>
        )}
        {answer?.right && (
          <div className="table-solved">
            <p className="stamp stamp-valid">CASE SOLVED</p>
            <p>You named <strong>{name(answer.id)}</strong>. {answer.why}</p>
            <p className="who-note">This is a lead for a person to check, not a final verdict.</p>
            <ContinueButton from={1} />
          </div>
        )}
      </div>
    </section>
  );
}

/** After a wrong call: this case is lost, but the campaign goes on. The miss shows on the score card at the end. */
function CaseLost({ name, caseId, back }) {
  const checkpoint = caseId === 'CASE-001' ? 1 : null; // the Mystery case is not a campaign checkpoint
  return (
    <section className="campaign-failed" aria-labelledby="failed-title">
      <div className="campaign-failed-card">
        <p className="stamp stamp-fail">CASE LOST</p>
        <h2 id="failed-title">You named the wrong person</h2>
        <p>You named <strong>{name}</strong>, but the logs never pointed there. The real spy got away this time.</p>
        <p>It goes on your record: the score card at the end will show this miss.</p>
        {checkpoint
          ? <ContinueButton from={checkpoint}>On to the next checkpoint</ContinueButton>
          : <a className="button button-main" href={back}>Back to the case</a>}
      </div>
    </section>
  );
}
