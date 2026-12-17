import { useEffect, useRef, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import { formatTime, headline } from '../../format.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';
import { useTypewriter } from '../../story/useTypewriter.js';

const TURNS_SENT = 6;

export default function Interview({ route }) {
  const found = useCase(route.id);
  return (
    <StoryShell caseId={route.id} title={found.data ? headline(found.data.c) : 'Interview room'}>
      <Resource from={found} what="the interview room">
        {({ c, flagged }) => {
          const person = c.persons_of_interest.find((p) => p.employee_id === route.sub) ?? c.persons_of_interest[0];
          return person
            ? <Room key={person.employee_id} c={c} person={person} flagged={flagged} />
            : <Empty>This case has no person of interest to question.</Empty>;
        }}
      </Resource>
    </StoryShell>
  );
}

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

  const character = story.data?.characters?.find((x) => x.employee_id === id);
  const mood = lines.findLast((l) => l.role === 'suspect')?.mood ?? 'calm';
  const firstFlagged = c.timeline.find((t) => flagged.has(t.event_id) && t.employee_id === id);
  const ideas = [
    firstFlagged ? `Where were you at ${formatTime(firstFlagged.timestamp).slice(0, 5)}?` : 'Where were you that night?',
    'Why did you need those files?',
    'Was that login really you?',
    'Do you know anyone at PaperPlex?',
  ];

  useEffect(() => { log.current.scrollTop = log.current.scrollHeight; }, [lines.length, waiting, error]);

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
      setFresh(lines.length + 1);
      update(c.case_id, (old) => ({
        interviewed: true,
        chats: { ...old.chats, [id]: [...(old.chats[id] ?? []), { role: 'investigator', text: asked }, { role: 'suspect', text: reply.answer, mood: reply.mood, source: reply.source }] },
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
    <div className="room">
      <aside className="suspect">
        <Avatar id={id} mood={mood} size={168} />
        <div>
          <h2>{person.name}</h2>
          <p>{id}</p>
        </div>
        <p className={`mood mood-${mood}`}><span className="sr-only">Mood: </span>{mood}</p>
        {character?.bio && <p>{character.bio}</p>}
        {c.persons_of_interest.length > 1 && (
          <nav className="suspect-others" aria-label="Other persons of interest">
            <p>Also on the list:</p>
            {c.persons_of_interest.filter((p) => p !== person).map((p) => (
              <a key={p.employee_id} href={`#/interview/${encodeURIComponent(c.case_id)}/${encodeURIComponent(p.employee_id)}`}><Avatar id={p.employee_id} size={48} />{p.name}</a>
            ))}
          </nav>
        )}
        <a className="button" href={`#/board/${encodeURIComponent(c.case_id)}`}>Go to the corkboard</a>
      </aside>

      <section className="chat" aria-label={`Interview with ${person.name}`}>
        <div className="chat-log" ref={log} role="log">
          {!lines.length && !waiting && <p>{person.name} sits down across the table. Ask the first question.</p>}
          {lines.map((line, i) => (line.role === 'investigator'
            ? <p key={i} className="line line-investigator">{line.text}</p>
            : <SuspectLine key={i} line={line} typing={i === fresh} log={log} pinned={mine.quotes.some((q) => q.id === quoteId(i))} onPin={() => pin(i, line.text)} />
          ))}
          {waiting && <p className="line line-investigator">{waiting}</p>}
          {waiting && <p role="status">{person.name} is thinking<span className="cursor" aria-hidden="true" /></p>}
          {error && <p className="chat-error" role="alert">The suspect is not talking yet. {[404, 405, 501].includes(error.status) ? 'Interviews are not set up on this server.' : error.message}</p>}
        </div>
        <form className="ask" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <div className="ideas">
            {ideas.map((text) => <button key={text} type="button" className="chip" disabled={Boolean(waiting)} onClick={() => ask(text)}>{text}</button>)}
          </div>
          <div className="ask-row">
            <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={400} aria-label="Your question" placeholder="Type your own question" />
            <button type="submit" className="button button-main" disabled={!question.trim() || Boolean(waiting)}>Ask</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function SuspectLine({ line, typing, log, pinned, onPin }) {
  const [text, done, skip] = useTypewriter(line.text, { active: typing, speed: 22 });
  useEffect(() => { if (typing) log.current.scrollTop = log.current.scrollHeight; }, [text, typing]);
  return (
    <div className="line line-suspect">
      <p aria-hidden={!done} onClick={skip}>{text}{!done && <span className="cursor" />}</p>
      {!done && <p className="sr-only">{line.text}</p>}
      <p className="line-foot">
        <button type="button" className="link-button" onClick={onPin} disabled={pinned}>{pinned ? 'Added to the board tray' : 'Pin to board'}</button>
        {line.source === 'scripted' && <span className="badge-scripted">Scripted answer</span>}
      </p>
    </div>
  );
}
