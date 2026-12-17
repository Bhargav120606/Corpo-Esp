import { useMemo, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Mascot } from '../../components/Mascot.jsx';
import SeverityBadge from '../../components/SeverityBadge.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import { formatMoment, headline, percent } from '../../format.js';
import { useNav } from '../../nav.js';
import CallPanel from '../../story/CallPanel.jsx';
import CallResult from '../../story/CallResult.jsx';
import Corkboard from '../../story/Corkboard.jsx';
import Locker from '../../story/Locker.jsx';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';
import { sortCases } from '../Cases.jsx';

export default function Board({ route }) {
  const { currentCase, setCurrentCase } = useStory();
  const targetId = route.id || currentCase || '';
  const found = useCase(targetId);
  const casesList = useResource((api) => api.cases());
  const { go } = useNav();
  const activeId = found.data?.c?.case_id ?? targetId;

  function takeCase(id) {
    setCurrentCase(id);
    go(`#/board/${encodeURIComponent(id)}`);
  }

  return (
    <StoryShell caseId={activeId} title={found.data ? headline(found.data.c) : 'Corkboard'}>
      <div className="board-page">
        <BoardTopBar
          cases={casesList}
          activeId={activeId}
          current={found.data?.c}
          onPick={takeCase}
        />
        <Resource from={found} what="the corkboard">
          {(payload) => (payload
            ? <Desk c={payload.c} flagged={payload.flagged} />
            : <Empty>No cases yet. Run analysis from the classic view or ShieldOS Terminal first.</Empty>)}
        </Resource>
      </div>
    </StoryShell>
  );
}

function BoardTopBar({ cases, activeId, current, onPick }) {
  const list = cases.status === 'ready' ? sortCases(cases.data) : [];
  return (
    <section className="board-top" aria-label="Case switcher and cast">
      <div className="board-cases">
        <div className="board-cases-head">
          <h2>Take Up Case</h2>
          <a className="button" href="#/office">Back to Office</a>
        </div>
        {cases.status === 'loading' && <p className="soft-light">Loading cases...</p>}
        {cases.status === 'ready' && (
          <div className="case-pills" role="group" aria-label="Available cases">
            {list.map((c) => {
              const selected = c.case_id === activeId;
              return (
                <button
                  key={c.case_id}
                  type="button"
                  className={`case-pill ${selected ? 'is-active' : ''}`}
                  aria-pressed={selected}
                  onClick={() => onPick(c.case_id)}
                >
                  <span className="case-pill-top">
                    <strong>{c.case_id}</strong>
                    <SeverityBadge severity={c.severity} />
                  </span>
                  <span className="case-pill-title">{headline(c)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {current && (
        <div className="board-cast" aria-label="Case cast and investigator mascot">
          <div className="cast-card cast-mascot">
            <Mascot size={52} />
            <div className="cast-info">
              <span className="cast-role">Investigator</span>
              <strong>You (Investigator)</strong>
              <span className="cast-sub">Active lead on {current.case_id}</span>
            </div>
          </div>
          {current.persons_of_interest.map((p) => (
            <div key={p.employee_id} className="cast-card">
              <Avatar id={p.employee_id} size={48} />
              <div className="cast-info">
                <span className="cast-role">{p.employee_id}, {percent(p.confidence)} match</span>
                <strong>{p.name}</strong>
                <a className="cast-link" href={`#/interview/${encodeURIComponent(current.case_id)}/${encodeURIComponent(p.employee_id)}`}>
                  Talk at Door
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Desk({ c, flagged }) {
  const { progress, update } = useStory();
  const { campaigns } = useData();
  const mine = progress(c.case_id);
  const [locker, setLocker] = useState(false);
  const [showResult, setShowResult] = useState(null);

  const items = useMemo(() => {
    const times = new Map(c.timeline.map((t) => [t.event_id, t.timestamp]));
    const evidence = c.evidence.map((e) => ({
      key: `evidence:${e.evidence_id}`, type: 'evidence', id: e.evidence_id, source: e.source, isKey: e.key,
      title: e.evidence_id, text: `${times.has(e.event_id) ? `${formatMoment(times.get(e.event_id))}. ` : ''}${e.summary}`,
      rank: flagged.has(e.event_id) ? 0 : 1, // long live cases: put evidence from exact alerts first
    })).sort((a, b) => a.rank - b.rank);
    return [
      ...c.persons_of_interest.map((p) => ({ key: `person:${p.employee_id}`, type: 'person', person: p.employee_id, title: p.name, text: p.employee_id })),
      ...(c.campaign_ids ?? []).map((id) => {
        const found = campaigns.data.find((x) => x.campaign_id === id);
        return {
          key: `campaign:${id}`, type: 'campaign', source: 'email',
          title: found?.kind === 'impersonation' ? 'Fake colleague' : 'Fake Helpdesk',
          text: found ? `${id}. Sent to ${found.stats.sent} staff, ${found.stats.clicked} clicked. From ${found.sender_domain}` : id,
        };
      }),
      ...mine.quotes.map((q) => ({ key: `quote:${q.id}`, type: 'quote', title: q.name, text: `"${q.text}"` })),
      ...evidence,
    ];
  }, [c, flagged, mine.quotes, campaigns.data]);

  const pinned = new Set(mine.pins.map((p) => p.key));
  const evidenceIds = items.filter((i) => i.type === 'evidence' && pinned.has(i.key)).map((i) => i.id);

  function onResult(result) {
    setShowResult({ result, counted: mine.firstScore === null });
    update(c.case_id, (old) => ({ result, firstScore: old.firstScore ?? result.score }));
  }

  return (
    <div className="desk">
      <Corkboard items={items} pins={mine.pins} strings={mine.strings} reveal={Boolean(mine.result)}
        onChange={(patch) => update(c.case_id, patch)} />
      <CallPanel caseId={c.case_id} people={c.persons_of_interest} evidenceIds={evidenceIds}
        verified={mine.verified} interviewed={mine.interviewed} onVerify={() => setLocker(true)} onResult={onResult} />
      {locker && <Locker id={c.case_id} onClose={() => setLocker(false)} />}
      {showResult && <CallResult caseId={c.case_id} {...showResult} onClose={() => setShowResult(null)} />}
    </div>
  );
}
