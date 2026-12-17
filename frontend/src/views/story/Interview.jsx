import { useEffect, useMemo, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import {
  defaultThought, getCharacterProfile, getEmployeeBadge, greetingLine, inferAnswerCheck,
} from '../../demo/suspects.js';
import { formatTime, headline } from '../../format.js';
import { doorCast } from '../../story/doorCast.js';
import BossGuide from '../../story/BossGuide.jsx';
import PEOPLE from '../../story/paperCut.json';
import { getProblem } from '../../story/problem.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';
import { useTypewriter } from '../../story/useTypewriter.js';
import { CASE_ID } from '../../story/whoDidIt.js';
import WhoDidIt from '../../story/WhoDidIt.jsx';
import '../../styles/papercut.css';

const TURNS_SENT = 6;
const INVESTIGATOR = { id: 'E001', name: 'Michael' };

const CHECK_STYLES = {
  Consistent: { cls: 'check-consistent', label: 'Consistent' },
  'Nervous partial': { cls: 'check-partial', label: 'Nervous' },
  Evasive: { cls: 'check-evasive', label: 'Evasive' },
  Defensive: { cls: 'check-defensive', label: 'Defensive' },
};

const caseLink = (c, id) => `#/interview/${encodeURIComponent(c.case_id)}${id ? `/${encodeURIComponent(id)}` : ''}`;

/**
 * The office door. Three steps:
 * #/interview/CASE        everyone you can talk to
 * #/interview/CASE/E007   a short scene as they walk in, then the questions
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
          return person
            ? <Visit key={`${c.case_id}:${person.employee_id}`} c={c} person={person} flagged={flagged} />
            : <Lineup c={c} cast={cast} />;
        }}
      </Resource>
    </StoryShell>
  );
}

/** Step 1: everyone on the case, side by side. */
function Lineup({ c, cast }) {
  const { progress } = useStory();
  const chats = progress(c.case_id).chats;
  const guided = c.case_id === CASE_ID && getProblem() === 'paper-cut';
  return (
    <section className={`lineup ${guided ? 'lineup-guided' : ''}`} aria-labelledby="lineup-title">
      <header className="lineup-head">
        <div>
          <h2 id="lineup-title">Who do you want to talk to?</h2>
          <p>Pick someone and they will come to the door.</p>
        </div>
        <a className="button" href="#/office">Back to office</a>
      </header>
      <ul className="lineup-grid">
        {cast.map((p) => {
          const badge = getEmployeeBadge(p.employee_id, p);
          const talked = (chats[p.employee_id] ?? []).length > 0;
          return (
            <li key={p.employee_id}>
              <a className={`lineup-card ${p.isLead ? 'is-lead' : ''}`} href={caseLink(c, p.employee_id)}>
                <span className="lineup-tag">{p.isLead ? 'Person of interest' : 'Coworker'}</span>
                <Avatar id={p.employee_id} size={140} detailed className="lineup-photo" />
                <strong>{badge.name}</strong>
                <span className="lineup-role">{badge.role}</span>
                <span className="lineup-meta">{p.employee_id} · {badge.department}</span>
                {talked && <span className="lineup-done">Talked</span>}
              </a>
            </li>
          );
        })}
      </ul>
      {guided && <LineupGuide talked={cast.filter((p) => chats[p.employee_id]?.length).length} total={cast.length} />}
    </section>
  );
}

/** Problem statement 1: the boss says what to do at the door. */
function LineupGuide({ talked, total }) {
  const [asking, setAsking] = useState(false);
  const text = !talked ? 'One at a time. Pick a person and ask them about that night.'
    : talked < total ? 'Good. Pick the next person, or tell me who did it.'
      : 'I talked to everyone. Now tell me who did it.';
  return (
    <>
      <BossGuide text={text}>
        {talked > 0 && <button type="button" className="button button-main" onClick={() => setAsking(true)}>Who did it?</button>}
      </BossGuide>
      {asking && <WhoDidIt people={PEOPLE} onClose={() => setAsking(false)} />}
    </>
  );
}

/** Step 2 then 3: the walk-in scene the first time, then the room. */
function Visit({ c, person, flagged }) {
  const { progress } = useStory();
  const talked = (progress(c.case_id).chats[person.employee_id] ?? []).length > 0;
  const [scene, setScene] = useState(!talked);
  return scene
    ? <Cutscene c={c} person={person} onDone={() => setScene(false)} />
    : <Room c={c} person={person} flagged={flagged} />;
}

function Cutscene({ c, person, onDone }) {
  const story = useResource((api) => api.story());
  const id = person.employee_id;
  const badge = getEmployeeBadge(id, person);
  const profile = getCharacterProfile(id, story.data?.characters ?? []);
  const first = badge.name.split(' ')[0];
  const hello = greetingLine(id);

  const beats = useMemo(() => [
    { who: null, text: `${badge.name}, ${badge.role.toLowerCase()} in ${badge.department}, steps through the door.` },
    {
      who: INVESTIGATOR.name,
      text: person.isLead
        ? `Close the door, ${first}. We need to talk about ${c.case_id}.`
        : `Come on in, ${first}. Quick chat about ${c.case_id}. You are not in trouble.`,
    },
    { who: first, text: hello.text, mood: hello.mood },
    ...(profile.bio ? [{ who: null, text: profile.bio }] : []),
    { who: first, text: profile.openingThought, thought: true },
  ], [badge, person.isLead, first, c.case_id, hello, profile]);

  const [step, setStep] = useState(0);
  const beat = beats[step];
  const [text, done, skipTyping] = useTypewriter(beat.text, { speed: 24 });
  const last = step === beats.length - 1;

  function next() {
    if (!done) skipTyping();
    else if (last) onDone();
    else setStep(step + 1);
  }
  const nextLatest = useRef(next);
  nextLatest.current = next;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target.closest?.('button, a, input')) return;
        e.preventDefault();
        nextLatest.current();
      } else if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  const speaking = beat.who === INVESTIGATOR.name ? 'investigator' : beat.who ? 'guest' : 'none';

  return (
    <section className="cutscene" aria-label={`${badge.name} arrives at the door`}>
      <div className="cut-stage" onClick={next}>
        <div className="cut-wall" aria-hidden="true" />
        <div className="cut-door" aria-hidden="true"><span className="cut-door-panel" /></div>
        <div className={`cut-actor cut-host ${speaking === 'investigator' ? 'is-speaking' : ''}`}>
          <Avatar id={INVESTIGATOR.id} size={170} detailed bare />
          <span className="cut-plate">Michael Scott</span>
        </div>
        <div className={`cut-actor cut-guest ${speaking === 'guest' ? 'is-speaking' : ''}`}>
          <Avatar id={id} mood={beat.mood} size={170} detailed bare />
          <span className="cut-plate">{badge.name}</span>
        </div>
        <div className="cut-caption">
          <span className="cut-case">{c.case_id}</span>
          <strong>{badge.name}</strong>
          <span>{badge.role}</span>
        </div>
      </div>

      <div className="cut-dialog" onClick={next} role="group" aria-live="polite">
        {beat.who && <span className="cut-speaker">{beat.who}{beat.thought ? ' (thinking)' : ''}</span>}
        <p className={beat.who ? (beat.thought ? 'cut-thought' : '') : 'cut-narration'}>
          {text}{!done && <span className="cursor" aria-hidden="true" />}
        </p>
        <div className="cut-controls">
          <span className="cut-progress" aria-hidden="true">
            {beats.map((b, i) => <i key={i} className={i <= step ? 'is-on' : ''} />)}
          </span>
          <button type="button" className="link-button" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip</button>
          <button type="button" className="button button-main" onClick={(e) => { e.stopPropagation(); next(); }}>
            {last && done ? 'Start questions' : 'Next'}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Step 3: questions on one side, who they are on the other. */
function Room({ c, person, flagged }) {
  const { client } = useData();
  const { progress, update } = useStory();
  const story = useResource((api) => api.story());
  const mine = progress(c.case_id);
  const id = person.employee_id;
  const lines = mine.chats[id] ?? [];
  const [question, setQuestion] = useState('');
  const [waiting, setWaiting] = useState(null); // the question being answered
  const [error, setError] = useState(null);
  const [fresh, setFresh] = useState(-1); // index of the line that types itself out
  const log = useRef(null);

  const profile = useMemo(() => getCharacterProfile(id, story.data?.characters ?? []), [id, story.data]);
  const badge = useMemo(() => getEmployeeBadge(id, person), [id, person]);
  const lastReply = lines.findLast((l) => l.role === 'suspect');
  const mood = lastReply?.mood ?? 'calm';
  const thought = lastReply?.thought ?? profile.openingThought;
  const firstFlagged = c.timeline.find((t) => flagged.has(t.event_id) && t.employee_id === id);

  const ideas = person.isLead
    ? [
        firstFlagged ? `Where were you at ${formatTime(firstFlagged.timestamp).slice(0, 5)}?` : 'Where were you that night?',
        'Why did you need those files?',
        'Was that login really you?',
        'Do you know anyone at PaperPlex?',
      ]
    : [
        'Did you notice anything odd about PaperPlex?',
        'Who was using the printer or USB drives?',
        'Did you see that IT helpdesk email?',
        'Where were you when the files moved?',
      ];

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [lines.length, waiting, error]);

  async function ask(text) {
    const asked = text.trim();
    if (!asked || waiting) return;
    setWaiting(asked);
    setQuestion('');
    setError(null);
    try {
      const reply = await client.interrogate(c.case_id, {
        employee_id: id,
        question: asked,
        history: lines.slice(-TURNS_SENT).map(({ role, text: said }) => ({ role, text: said })),
      });
      const replyMood = reply.mood ?? 'calm';
      setFresh(lines.length + 1);
      update(c.case_id, (old) => ({
        interviewed: true,
        chats: {
          ...old.chats,
          [id]: [
            ...(old.chats[id] ?? []),
            { role: 'investigator', text: asked },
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
      setQuestion(asked); // keep the question so it can be sent again
      setError(problem);
    } finally {
      setWaiting(null);
    }
  }

  return (
    <div className="door-room">
      <aside className="door-profile" aria-label={`About ${badge.name}`}>
        <div className="door-photo-wrap">
          <Avatar id={id} mood={mood} size={200} detailed className="door-portrait" />
          <span className={`mood mood-${mood}`}>{mood}</span>
        </div>
        <IdCard badge={badge} isLead={person.isLead} />
        <p className="door-thought"><span>Thinking</span>“{thought}”</p>
      </aside>

      <section className="door-chat" aria-label={`Questions for ${badge.name}`}>
        <header className="door-bar">
          <a className="button" href={caseLink(c)}>← Everyone</a>
          <h2>{badge.name}</h2>
          <span className="door-bar-links">
            <a className="button" href="#/office">Office</a>
          </span>
        </header>

        <div className="chat-log" ref={log} role="log" aria-live="polite">
          {!lines.length && !waiting && <p className="door-intro">Ask {badge.name.split(' ')[0]} anything, or pick a question below.</p>}
          {lines.map((line, i) => (line.role === 'investigator'
            ? <p key={i} className="line line-investigator">{line.text}</p>
            : (
              <SuspectLine
                key={i}
                line={line}
                typing={i === fresh}
                log={log}
              />
            )
          ))}
          {waiting && <p className="line line-investigator">{waiting}</p>}
          {waiting && <p className="door-thinking" role="status">{badge.name} is thinking<span className="cursor" aria-hidden="true" /></p>}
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
              placeholder={`Ask ${badge.name.split(' ')[0]} a question...`}
            />
            <button type="submit" className="button button-main" disabled={!question.trim() || Boolean(waiting)}>Send</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function IdCard({ badge, isLead }) {
  return (
    <article className="id-card" aria-label={`Employee ID card for ${badge.name}`}>
      <header className="id-card-head">
        <strong>DUNDER MIFFLIN</strong>
        <span className={`id-card-status ${badge.resigned ? 'is-resigned' : ''}`}>{badge.resigned ? 'Resigned' : 'Active'}</span>
      </header>
      <div className="id-card-name">
        <strong>{badge.name}</strong>
        <span>{badge.role}</span>
        {isLead && <span className="id-card-lead">Person of interest</span>}
      </div>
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
    </article>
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
