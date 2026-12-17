import { useEffect, useMemo, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Mascot, StandingSprite } from '../../components/Mascot.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import { defaultThought, getCharacterProfile, getEmployeeBadge, inferAnswerCheck, OFFICE_COWORKERS } from '../../demo/suspects.js';
import { formatTime, headline } from '../../format.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';
import { useTypewriter } from '../../story/useTypewriter.js';

const TURNS_SENT = 6;

const CHECK_STYLES = {
  Consistent: { cls: 'check-consistent', label: 'Consistent', glyph: '✓' },
  'Nervous partial': { cls: 'check-partial', label: 'Nervous partial', glyph: '~' },
  Evasive: { cls: 'check-evasive', label: 'Evasive', glyph: '?' },
  Defensive: { cls: 'check-defensive', label: 'Defensive', glyph: '!' },
};

const MOOD_GLYPHS = {
  calm: '●',
  nervous: '~',
  angry: '!',
  cooperative: '✓',
};

export default function Interview({ route }) {
  const { currentCase } = useStory();
  const targetId = route.id || currentCase || '';
  const found = useCase(targetId);
  const activeId = found.data?.c?.case_id ?? targetId;

  return (
    <StoryShell caseId={activeId} title={found.data ? `Office Check-In (Door): ${headline(found.data.c)}` : 'The Office Check-In (Door)'}>
      <Resource from={found} what="the office door">
        {(payload) => {
          if (!payload) return <Empty>No cases yet. Pick or generate a case first.</Empty>;
          const { c, flagged } = payload;
          const leadIds = new Set(c.persons_of_interest.map((p) => p.employee_id).filter((eid) => eid !== 'E001'));
          const cast = [
            ...c.persons_of_interest
              .filter((p) => p.employee_id !== 'E001')
              .map((p) => ({ ...p, isLead: true, role: p.role || 'Case Lead' })),
            ...OFFICE_COWORKERS
              .filter((w) => !leadIds.has(w.employee_id) && w.employee_id !== 'E001')
              .map((w) => ({ ...w, isLead: false })),
          ].slice(0, 4);
          const person = cast.find((p) => p.employee_id === route.sub) ?? cast[0];
          return person
            ? <Room key={`${c.case_id}:${person.employee_id}`} c={c} person={person} cast={cast} flagged={flagged} />
            : <Empty>Nobody is at the office door right now.</Empty>;
        }}
      </Resource>
    </StoryShell>
  );
}

function Room({ c, person, cast, flagged }) {
  const { client } = useData();
  const { progress, update } = useStory();
  const story = useResource((api) => api.story());
  const thoughtsFeed = useResource((api) => api.officeThoughts(c.case_id), [c.case_id]);
  const mine = progress(c.case_id);
  const id = person.employee_id;
  const lines = mine.chats[id] ?? [];
  const [question, setQuestion] = useState('');
  const [waiting, setWaiting] = useState(null); // the question being answered
  const [error, setError] = useState(null);
  const [fresh, setFresh] = useState(-1); // index of the line that types itself out
  const log = useRef(null);

  const profile = useMemo(
    () => getCharacterProfile(id, story.data?.characters ?? []),
    [id, story.data],
  );
  const badge = useMemo(() => getEmployeeBadge(id, person), [id, person]);
  const visibleThoughts = useMemo(
    () => (thoughtsFeed.data ?? []).filter((t) => t.employee_id !== 'E001').slice(0, 4),
    [thoughtsFeed.data],
  );
  const lastReply = lines.findLast((l) => l.role === 'suspect');
  const mood = lastReply?.mood ?? 'calm';
  const liveThought = lastReply?.thought ?? profile.openingThought;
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
        'Who was using the floor printer or USB drives?',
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
      const answerCheck = reply.answer_check || inferAnswerCheck(replyMood, reply.answer);
      const thought = reply.thought || defaultThought(id, replyMood);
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
              answer_check: answerCheck,
              thought,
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

  const quoteId = (i) => `${id}-${i}`;
  const pin = (i, text) => update(c.case_id, (old) => (old.quotes.some((q) => q.id === quoteId(i))
    ? {} : { quotes: [...old.quotes, { id: quoteId(i), employee_id: id, name: person.name, text }] }));

  return (
    <div className="room door-room">
      <section className="door-left" aria-label={`Check-in chat with ${person.name}`}>
        <div className="door-banner">
          <div>
            <h2>The Office Check-In (Door)</h2>
            <p className="door-sub">Talking with <strong>{person.name}</strong> ({id}) about {c.case_id}</p>
          </div>
          <div className="door-banner-links">
            <a className="button" href={`#/board/${encodeURIComponent(c.case_id)}`}>Open Board</a>
            <a className="button" href="#/office">Office</a>
          </div>
        </div>

        <div className="thoughts-strip" aria-label="Office Thoughts feed">
          <div className="thoughts-head">
            <span>Office Thoughts</span>
            <span className="thoughts-hint">Click a coworker to check in</span>
          </div>
          {thoughtsFeed.status === 'loading' && <p className="thoughts-loading">Listening to the bullpen...</p>}
          {thoughtsFeed.status === 'ready' && (
            <ul className="thoughts-list">
              {visibleThoughts.map((t) => {
                const active = t.employee_id === id;
                return (
                  <li key={`${t.employee_id}-${t.tag}`}>
                    <a
                      href={`#/interview/${encodeURIComponent(c.case_id)}/${encodeURIComponent(t.employee_id)}`}
                      className={`thought-chip ${active ? 'is-active' : ''}`}
                      aria-current={active ? 'true' : undefined}
                    >
                      <Avatar id={t.employee_id} size={28} />
                      <span className="thought-body">
                        <span className="thought-who"><strong>{t.name}</strong> <small>{t.tag}</small></span>
                        <span className="thought-text">{t.thought}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="chat-log" ref={log} role="log" aria-live="polite">
          {!lines.length && !waiting && (
            <p className="door-intro">{person.name} steps up to the office door. Start a quick check-in below.</p>
          )}
          {lines.map((line, i) => (line.role === 'investigator'
            ? <p key={i} className="line line-investigator">{line.text}</p>
            : (
              <SuspectLine
                key={i}
                line={line}
                typing={i === fresh}
                log={log}
                pinned={mine.quotes.some((q) => q.id === quoteId(i))}
                onPin={() => pin(i, line.text)}
              />
            )
          ))}
          {waiting && <p className="line line-investigator">{waiting}</p>}
          {waiting && <p className="door-thinking" role="status">{person.name} is thinking<span className="cursor" aria-hidden="true" /></p>}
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
              aria-label={`Message ${person.name}`}
              placeholder={`Ask ${person.name} a question...`}
            />
            <button type="submit" className="button button-main" disabled={!question.trim() || Boolean(waiting)}>Send</button>
          </div>
        </form>
      </section>

      <aside className="door-right" aria-label="Character confessional stage and cast switcher">
        <div className="confessional-stage">
          <div className="confessional-blinds" aria-hidden="true" />
          <div className="confessional-actors">
            <div className="confessional-subject">
              <Avatar id={id} mood={mood} size={216} detailed className="door-portrait" />
              <div className="confessional-sprite-wrap">
                <StandingSprite id={id} size={78} />
                <span className={`mood mood-${mood}`}>
                  <i aria-hidden="true">{MOOD_GLYPHS[mood] ?? '●'}</i>
                  <span>Mood: {mood}</span>
                </span>
                <div className="mascot-badge">
                  <Mascot size={50} facing="side" />
                  <span>Michael</span>
                  <small>Lead</small>
                </div>
              </div>
            </div>

            <article className="id-card" aria-label={`Employee ID card for ${badge.name}`}>
              <header className="id-card-head">
                <span className="id-card-org">DUNDER MIFFLIN</span>
                <span className={`id-card-status ${badge.resigned ? 'is-resigned' : ''}`}>{badge.status}</span>
              </header>
              <div className="id-card-body">
                <Avatar id={id} size={52} className="id-card-photo" />
                <div className="id-card-title">
                  <strong>{badge.name}</strong>
                  <span>ID: {badge.employee_id}</span>
                </div>
              </div>
              <dl className="id-card-grid">
                <div><dt>Dept</dt><dd>{badge.department}</dd></div>
                <div><dt>Desk</dt><dd>{badge.device_id}</dd></div>
                <div><dt>Role</dt><dd>{badge.role}</dd></div>
                <div><dt>Access</dt><dd>{badge.clearance}</dd></div>
              </dl>
              <footer className="id-card-foot">
                <span className="id-barcode" aria-hidden="true" />
                <small>SCRANTON {badge.resigned ? `LEFT ${badge.resignation_date}` : 'STAFF'}</small>
              </footer>
            </article>
          </div>

          <div className="confessional-meta">
            <div className="confessional-name">
              <h2>{person.name}</h2>
              <span className="confessional-id">{id}{person.role ? `, ${person.role}` : ''}</span>
            </div>
            {profile.bio && <p className="confessional-bio">{profile.bio}</p>}
          </div>

          <div className="thought-bubble" role="region" aria-label="Confessional thought bubble">
            <span className="thought-bubble-label">Confessional Thought</span>
            <p>"{liveThought}"</p>
          </div>
        </div>

        <nav className="cast-switcher" aria-label="Coworkers and Case Cast">
          <h3>Coworkers &amp; Case Cast</h3>
          <div className="cast-grid">
            {cast.map((p) => {
              const selected = p.employee_id === id;
              return (
                <a
                  key={p.employee_id}
                  href={`#/interview/${encodeURIComponent(c.case_id)}/${encodeURIComponent(p.employee_id)}`}
                  className={`cast-pill ${selected ? 'is-selected' : ''} ${p.isLead ? 'is-lead' : ''}`}
                  aria-current={selected ? 'page' : undefined}
                >
                  <Avatar id={p.employee_id} size={40} />
                  <span className="cast-pill-info">
                    <strong>{p.name}</strong>
                    <small>{p.isLead ? 'Case Lead' : p.role}</small>
                  </span>
                </a>
              );
            })}
          </div>
        </nav>
      </aside>
    </div>
  );
}

function SuspectLine({ line, typing, log, pinned, onPin }) {
  const [text, done, skip] = useTypewriter(line.text, { active: typing, speed: 22 });
  useEffect(() => { if (typing && log.current) log.current.scrollTop = log.current.scrollHeight; }, [text, typing, log]);
  const check = CHECK_STYLES[line.answer_check || inferAnswerCheck(line.mood, line.text)] ?? CHECK_STYLES.Consistent;

  return (
    <div className="line line-suspect">
      <p aria-hidden={!done} onClick={skip}>{text}{!done && <span className="cursor" />}</p>
      {!done && <p className="sr-only">{line.text}</p>}
      <div className="line-foot">
        <span className={`answer-check ${check.cls}`}>
          <i aria-hidden="true">{check.glyph}</i>
          <span>{check.label}</span>
        </span>
        <button type="button" className="link-button" onClick={onPin} disabled={pinned}>
          {pinned ? 'Added to board tray' : 'Pin to board'}
        </button>
        {line.source === 'scripted' && <span className="badge-scripted">Scripted</span>}
      </div>
    </div>
  );
}
