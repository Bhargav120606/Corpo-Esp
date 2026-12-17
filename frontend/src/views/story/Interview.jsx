import { useEffect, useMemo, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import {
  defaultThought, getCharacterProfile, getEmployeeBadge, greetingLine, inferAnswerCheck,
} from '../../demo/suspects.js';
import { formatMoment, formatTime, headline } from '../../format.js';
import BossGuide from '../../story/BossGuide.jsx';
import { doorCast } from '../../story/doorCast.js';
import { askAboutEmail, askAboutLog, personFile } from '../../story/personFile.js';
import { getProblem } from '../../story/problem.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';
import { useTypewriter } from '../../story/useTypewriter.js';
import '../../styles/papercut.css';
import Decide from './Decide.jsx';

const TURNS_SENT = 6;

const CHECK_STYLES = {
  Consistent: { cls: 'check-consistent', label: 'Consistent' },
  'Nervous partial': { cls: 'check-partial', label: 'Nervous' },
  Evasive: { cls: 'check-evasive', label: 'Evasive' },
  Defensive: { cls: 'check-defensive', label: 'Defensive' },
};

const caseLink = (c, id) => `#/interview/${encodeURIComponent(c.case_id)}${id ? `/${encodeURIComponent(id)}` : ''}`;

/**
 * The investigation at the office door.
 * #/interview/CASE        a short briefing, then everyone on the case standing in a row
 * #/interview/CASE/E007   their ID card drops in, then a face-to-face talk with their logs and emails at hand
 * #/interview/CASE/decide Michael calls everyone to the coffee table to name the suspect
 */
export default function Interview({ route }) {
  const { currentCase } = useStory();
  const targetId = route.id || currentCase || '';
  const found = useCase(targetId);
  const activeId = found.data?.c?.case_id ?? targetId;

  return (
    <StoryShell caseId={activeId} title={found.data ? `The Door: ${headline(found.data.c)}` : 'The Door'}>
      <Resource from={found} what="the office door">
        {(payload) => {
          if (!payload) return <Empty>No cases yet. Pick or generate a case first.</Empty>;
          const { c, flagged } = payload;
          const cast = doorCast(c);
          const person = cast.find((p) => p.employee_id === route.sub);
          if (!cast.length) return <Empty>Nobody is at the office door right now.</Empty>;
          return (
            <div className="door-screen">
              {route.sub === 'decide' && <Decide c={c} cast={cast} back={caseLink(c)} />}
              {route.sub !== 'decide' && (person
                ? <Visit key={`${c.case_id}:${person.employee_id}`} c={c} person={person} flagged={flagged} />
                : <Lineup c={c} cast={cast} />)}
            </div>
          );
        }}
      </Resource>
    </StoryShell>
  );
}

// Each spot in the lineup has its own colour, so a person is easy to find again.
const SLOT_COLOURS = ['#ff5470', '#36d6f2', '#86e35b', '#ffb52e'];
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const BRIEFED = 'branch_shield_briefed';

function seenBriefing(caseId) {
  try { return JSON.parse(window.sessionStorage.getItem(BRIEFED) ?? '[]').includes(caseId); } catch { return false; }
}
function markBriefing(caseId) {
  try {
    const seen = JSON.parse(window.sessionStorage.getItem(BRIEFED) ?? '[]');
    window.sessionStorage.setItem(BRIEFED, JSON.stringify([...new Set([...seen, caseId])]));
  } catch { /* storage is blocked: the briefing shows again next time */ }
}

/** Calls onDone on Enter, Space or Escape, unless a button or field has the focus. */
function useContinueKeys(onDone) {
  const latest = useRef(onDone);
  latest.current = onDone;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return;
      if (e.target.closest?.('button, a, input, textarea')) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Step 1: the briefing the first time, then everyone on the case standing side by side. */
function Lineup({ c, cast }) {
  const [briefing, setBriefing] = useState(() => !calm() && !seenBriefing(c.case_id));
  const done = () => { markBriefing(c.case_id); setBriefing(false); };
  return briefing ? <Briefing c={c} cast={cast} onDone={done} /> : <Crew c={c} cast={cast} />;
}

/** The investigation opens: a dramatic title and the people who will be questioned. */
function Briefing({ c, cast, onDone }) {
  useContinueKeys(onDone);
  useEffect(() => {
    const timer = setTimeout(onDone, 4200);
    return () => clearTimeout(timer);
  }, []);
  const leads = cast.filter((p) => p.isLead).length;
  return (
    <section className="briefing" onClick={onDone} aria-label="The investigation begins">
      <p className="briefing-kicker">{c.case_id}</p>
      <h2 className="briefing-title" aria-label="Investigation">
        {[...'INVESTIGATION'].map((ch, i) => <span key={i} aria-hidden="true" style={{ '--i': i }}>{ch}</span>)}
      </h2>
      <p className="briefing-line">
        {leads ? `${leads === 1 ? 'One of them is' : `${leads} of them are`} under suspicion.` : 'Someone here knows something.'} Find out who.
      </p>
      <ul className="briefing-cast" aria-hidden="true">
        {cast.map((p, i) => (
          <li key={p.employee_id} style={{ '--delay': `${1500 + i * 160}ms`, '--slot': SLOT_COLOURS[i % SLOT_COLOURS.length] }}>
            <Avatar id={p.employee_id} size={150} detailed className="briefing-face" />
            <span>{p.name.split(' ')[0]}</span>
          </li>
        ))}
      </ul>
      <p className="briefing-skip">Click or press Enter</p>
    </section>
  );
}

/** Everyone on the case, standing in a row. Pick one to call to the door. */
function Crew({ c, cast }) {
  const { progress } = useStory();
  const chats = progress(c.case_id).chats;
  const talked = cast.filter((p) => chats[p.employee_id]?.length).length;
  const guided = c.case_id === 'CASE-001' && getProblem() === 'paper-cut';
  return (
    <section className={`lineup ${guided ? 'lineup-guided' : ''}`} aria-labelledby="lineup-title">
      <header className="lineup-head">
        <div>
          <span className="lineup-kicker">{c.case_id} · Investigation</span>
          <h2 id="lineup-title">Who do you want to question?</h2>
          <p>Pick someone. Their file comes first, then they come to the door.</p>
        </div>
        <span className="lineup-actions">
          <a className="button" href="#/office">Back to office</a>
          <a className={`button ${talked ? 'button-main' : ''}`} href={caseLink(c, 'decide')}>Decide the suspect ▸</a>
        </span>
      </header>
      <ul className="crew-row">
        {cast.map((p, i) => {
          const badge = getEmployeeBadge(p.employee_id, p);
          const talked = (chats[p.employee_id] ?? []).length > 0;
          const sus = p.isLead && Number.isFinite(p.confidence) ? Math.round(p.confidence * 100) : null;
          return (
            <li key={p.employee_id} style={{ '--slot': SLOT_COLOURS[i % SLOT_COLOURS.length], '--delay': `${i * 90}ms` }}>
              <a className={`crew ${p.isLead ? 'is-lead' : ''}`} href={caseLink(c, p.employee_id)} aria-label={`Question ${badge.name}, ${badge.role}`}>
                <span className="crew-name">{badge.name}</span>
                <span className="crew-photo">
                  <Avatar id={p.employee_id} size={230} detailed />
                </span>
                <span className="crew-card">
                  <span className="crew-tags">
                    <span className="crew-tag">{p.isLead ? 'Person of interest' : 'Witness'}</span>
                    {talked && <span className="crew-done">Questioned</span>}
                  </span>
                  <span className="crew-role">{badge.role}</span>
                  <span className="crew-meta">{p.employee_id} · {badge.department}</span>
                  {sus !== null && (
                    <span className="sus" aria-label={`Likely suspect: ${sus} percent`}>
                      <span className="sus-label">Likely suspect</span>
                      <span className="sus-bar"><i style={{ width: `${sus}%` }} /></span>
                      <span className="sus-num">{sus}%</span>
                    </span>
                  )}
                  <span className="crew-cta" aria-hidden="true">Question ▸</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {guided && (
        <BossGuide text={!talked ? 'One at a time. Pick a person and ask them about that night.'
          : talked < cast.length ? 'Good. Pick the next person, or we decide the suspect.'
            : 'We talked to everyone. Coffee table. Let us decide the suspect.'}
        >
          {talked > 0 && <a className="button button-main" href={caseLink(c, 'decide')}>Decide the suspect ▸</a>}
        </BossGuide>
      )}
    </section>
  );
}

/** Step 2 then 3: their ID card drops in, then the face-to-face talk. */
function Visit({ c, person, flagged }) {
  const [stage, setStage] = useState('card');
  return stage === 'card'
    ? <IdDrop c={c} person={person} onDone={() => setStage('room')} />
    : <Room c={c} person={person} flagged={flagged} />;
}

/** Their ID card falls in on its lanyard and says who they are. */
function IdDrop({ c, person, onDone }) {
  const story = useResource((api) => api.story());
  const badge = getEmployeeBadge(person.employee_id, person);
  const profile = getCharacterProfile(person.employee_id, story.data?.characters ?? []);
  useContinueKeys(onDone);

  return (
    <section className="id-drop" aria-label={`ID card for ${badge.name}`}>
      <div className="id-hang">
        <span className="id-strap" aria-hidden="true" />
        <span className="id-clip" aria-hidden="true" />
        <article className="id-big">
          <header className="id-card-head">
            <strong>DUNDER MIFFLIN · EMPLOYEE ID</strong>
            <span className={`id-card-status ${badge.resigned ? 'is-resigned' : ''}`}>{badge.resigned ? 'Resigned' : 'Active'}</span>
          </header>
          <div className="id-big-body">
            <div className="id-big-photo">
              <Avatar id={person.employee_id} size={210} detailed />
            </div>
            <div className="id-big-facts">
              <div className="id-card-name">
                <strong>{badge.name}</strong>
                <span>{badge.role}</span>
              </div>
              <IdFacts badge={badge} />
            </div>
          </div>
          {profile.bio && <p className="id-bio">{profile.bio}</p>}
          {person.isLead && <span className="id-stamp">Person of interest</span>}
        </article>
      </div>
      <div className="id-drop-actions">
        <a className="button" href={caseLink(c)}>← Everyone</a>
        <button type="button" className="button button-main" onClick={onDone}>Call {badge.name.split(' ')[0]} in ▸</button>
      </div>
    </section>
  );
}

/** Step 3: face to face. The manager on the left, them on the right, their logs and emails at hand. */
function Room({ c, person, flagged }) {
  const { client } = useData();
  const { progress, update } = useStory();
  const mine = progress(c.case_id);
  const id = person.employee_id;
  const lines = mine.chats[id] ?? [];
  const [question, setQuestion] = useState('');
  const [waiting, setWaiting] = useState(null); // the question being answered
  const [error, setError] = useState(null);
  const [fresh, setFresh] = useState(-1); // index of the line that types itself out
  const log = useRef(null);

  const badge = useMemo(() => getEmployeeBadge(id, person), [id, person]);
  const file = useMemo(() => personFile(c, id), [c, id]);
  const hello = useMemo(() => greetingLine(id), [id]);
  const first = badge.name.split(' ')[0];
  const lastReply = lines.findLast((l) => l.role === 'suspect');
  const mood = waiting ? 'nervous' : lastReply?.mood ?? hello.mood;
  const asked = new Set(lines.filter((l) => l.role === 'investigator').map((l) => l.text));
  const firstFlagged = c.timeline.find((t) => flagged.has(t.event_id) && t.employee_id === id);

  const ideas = person.isLead
    ? [
        firstFlagged ? `Where were you at ${formatTime(firstFlagged.timestamp).slice(0, 5)}?` : 'Where were you that night?',
        'Why did you need those files?',
        'Do you know anyone at PaperPlex?',
      ]
    : [
        'Did you notice anything odd lately?',
        'Who was using the printer or USB drives?',
        'Where were you when the files moved?',
      ];

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [lines.length, waiting, error]);

  async function ask(text) {
    const said = text.trim();
    if (!said || waiting) return;
    setWaiting(said);
    setQuestion('');
    setError(null);
    try {
      const reply = await client.interrogate(c.case_id, {
        employee_id: id,
        question: said,
        history: lines.slice(-TURNS_SENT).map(({ role, text: line }) => ({ role, text: line })),
      });
      const replyMood = reply.mood ?? 'calm';
      setFresh(lines.length + 1);
      update(c.case_id, (old) => ({
        interviewed: true,
        chats: {
          ...old.chats,
          [id]: [
            ...(old.chats[id] ?? []),
            { role: 'investigator', text: said },
            {
              role: 'suspect',
              text: reply.answer,
              mood: replyMood,
              source: reply.source,
              answer_check: reply.answer_check || inferAnswerCheck(replyMood, reply.answer),
              thought: reply.thought || defaultThought(id, replyMood),
            },
          ],
        },
      }));
    } catch (problem) {
      setQuestion(said); // keep the question so it can be sent again
      setError(problem);
    } finally {
      setWaiting(null);
    }
  }

  // What is said on stage right now: the question being asked, else their latest answer, else their hello.
  const onStage = { guest: lastReply?.text ?? hello.text, typing: lastReply ? fresh === lines.length - 1 : true };

  return (
    <div className="meet">
      <FilePanel badge={badge} person={person} file={file} asked={asked} busy={Boolean(waiting)} onAsk={ask} />

      <section className="meet-main" aria-label={`Talking with ${badge.name}`}>
        <header className="door-bar">
          <a className="button" href={caseLink(c)}>← Everyone</a>
          <h2>{badge.name}</h2>
          <span className="door-bar-links">
            <a className="button" href={getProblem() === 'paper-cut' ? '#/logs' : '#/os/cases'}>Computer</a>
            <a className="button" href="#/office">Office</a>
          </span>
        </header>

        {/* Seen through the manager's eyes: only the person being questioned, across the desk */}
        <div className="meet-stage">
          <span className="blinds blinds-left" aria-hidden="true" />
          <span className="blinds blinds-right" aria-hidden="true" />
          <span className="wainscot" aria-hidden="true" />
          <figure className="meet-actor meet-guest">
            <Avatar id={id} mood={mood} size={300} detailed bare />
          </figure>
          <span className="meet-desk" aria-hidden="true" />
          <StageLine
            key={waiting ?? onStage.guest}
            who={waiting ? 'You' : badge.name}
            mood={waiting ? null : mood}
            text={waiting ?? onStage.guest}
            typing={!waiting && onStage.typing}
          />
        </div>

        <div className="chat-log" ref={log} role="log" aria-live="polite">
          <div className="line line-suspect line-hello"><p>{hello.text}</p></div>
          {lines.map((line, i) => (line.role === 'investigator'
            ? <p key={i} className="line line-investigator">{line.text}</p>
            : <SuspectLine key={i} line={line} typing={i === fresh} log={log} />
          ))}
          {waiting && <p className="line line-investigator">{waiting}</p>}
          {waiting && <p className="door-thinking" role="status">{first} is thinking<span className="cursor" aria-hidden="true" /></p>}
          {error && (
            <p className="chat-error" role="alert">
              No reply yet. {[404, 405, 501].includes(error.status) ? 'Door chat is not set up on this server.' : error.message}
            </p>
          )}
        </div>

        <form className="ask" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <div className="ideas">
            {ideas.map((text) => (
              <button key={text} type="button" className="chip" disabled={Boolean(waiting)} onClick={() => ask(text)}>{text}</button>
            ))}
          </div>
          <div className="ask-row">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              aria-label={`Message ${badge.name}`}
              placeholder={`Ask ${first} a question, or pick an email or log on the left...`}
            />
            <button type="submit" className="button button-main" disabled={!question.trim() || Boolean(waiting)}>Ask</button>
          </div>
        </form>
      </section>
    </div>
  );
}

/** The line being said, in a box at the bottom of the scene like the opening cutscene. A new answer types itself out. */
function StageLine({ who, mood, text, typing }) {
  const [shown, done] = useTypewriter(text, { active: typing, speed: 22 });
  return (
    <div className={`stage-line ${who === 'You' ? 'is-you' : ''}`} aria-hidden="true">
      <strong>{who}{mood && <i className={`mood mood-${mood}`}>{mood}</i>}</strong>
      <p>{shown}{!done && <span className="cursor" />}</p>
    </div>
  );
}

/** Their emails and logs. Pick one to see it, then ask them about it. */
function FilePanel({ badge, person, file, asked, busy, onAsk }) {
  const [tab, setTab] = useState(file.emails.length ? 'emails' : 'logs');
  const [open, setOpen] = useState(null);
  const items = tab === 'emails' ? file.emails : file.logs;

  return (
    <aside className="file-panel" aria-label={`${badge.name}'s file`}>
      <header className="file-who">
        <Avatar id={person.employee_id} head />
        <div>
          <strong>{badge.name}</strong>
          <span>{badge.role} · {badge.employee_id}</span>
          <span className="file-mail">{badge.email}</span>
        </div>
      </header>

      <div className="file-tabs" role="group" aria-label="What to check">
        <button type="button" aria-pressed={tab === 'emails'} onClick={() => { setTab('emails'); setOpen(null); }}>
          Emails <b>{file.emails.length}</b>
        </button>
        <button type="button" aria-pressed={tab === 'logs'} onClick={() => { setTab('logs'); setOpen(null); }}>
          Logs <b>{file.logs.length}</b>
        </button>
      </div>

      <ul className="file-list">
        {!items.length && <li className="file-none">No {tab} for {badge.name.split(' ')[0]} in this case.</li>}
        {items.map((item) => {
          const q = tab === 'emails' ? askAboutEmail(item) : askAboutLog(item);
          const isOpen = open === item.id;
          return (
            <li key={item.id} className={isOpen ? 'is-open' : ''}>
              <button type="button" className="file-item" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : item.id)}>
                <span className="file-when">
                  {tab === 'emails' ? (item.sent ? 'Sent' : 'Received') : item.kind} · {formatMoment(item.time)}
                  {asked.has(q) && <em>Asked ✓</em>}
                </span>
                <strong>{tab === 'emails' ? item.subject : item.text}</strong>
              </button>
              {isOpen && (
                <div className="file-detail">
                  {tab === 'emails' && (
                    <dl>
                      {item.address && <><dt>{item.sent ? 'To' : 'From'}</dt><dd>{item.address}</dd></>}
                      {item.file && <><dt>File</dt><dd>{item.file}</dd></>}
                    </dl>
                  )}
                  {item.text && tab === 'emails' && <p>{item.text}</p>}
                  <button type="button" className="button button-main" disabled={busy} onClick={() => onAsk(q)}>
                    {tab === 'emails' ? (item.sent ? 'Ask why they sent it ▸' : 'Ask about it ▸') : 'Ask why ▸'}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function IdFacts({ badge }) {
  return (
    <dl className="id-card-grid">
      <div><dt>Employee ID</dt><dd>{badge.employee_id}</dd></div>
      <div><dt>Department</dt><dd>{badge.department}</dd></div>
      <div><dt>Workstation</dt><dd>{badge.device_id}</dd></div>
      {badge.resigned && <div><dt>Resigned on</dt><dd>{badge.resignation_date}</dd></div>}
      <div className="id-span-2"><dt>Work email</dt><dd title={badge.email}>{badge.email}</dd></div>
      {badge.personal_email && (
        <div className="id-span-2"><dt>Personal email</dt><dd title={badge.personal_email}>{badge.personal_email}</dd></div>
      )}
    </dl>
  );
}

function SuspectLine({ line, typing, log }) {
  const [text, done, skip] = useTypewriter(line.text, { active: typing, speed: 22 });
  useEffect(() => { if (typing && log.current) log.current.scrollTop = log.current.scrollHeight; }, [text, typing, log]);
  const check = CHECK_STYLES[line.answer_check || inferAnswerCheck(line.mood, line.text)] ?? CHECK_STYLES.Consistent;

  return (
    <div className="line line-suspect">
      <p aria-hidden={!done} onClick={skip}>{text}{!done && <span className="cursor" />}</p>
      {!done && <p className="sr-only">{line.text}</p>}
      <div className="line-foot">
        <span className={`answer-check ${check.cls}`}>{check.label}</span>
        {line.source === 'scripted' && <span className="badge-scripted">Scripted</span>}
      </div>
    </div>
  );
}
