import { useMemo, useState } from 'react';
import { Resource } from '../../components/States.jsx';
import { formatMoment, headline } from '../../format.js';
import CallPanel from '../../story/CallPanel.jsx';
import CallResult from '../../story/CallResult.jsx';
import Corkboard from '../../story/Corkboard.jsx';
import Locker from '../../story/Locker.jsx';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';

export default function Board({ route }) {
  const found = useCase(route.id);
  return (
    <StoryShell caseId={route.id} title={found.data ? headline(found.data.c) : 'Corkboard'}>
      <Resource from={found} what="the corkboard">{({ c, flagged }) => <Desk c={c} flagged={flagged} />}</Resource>
    </StoryShell>
  );
}

function Desk({ c, flagged }) {
  const { progress, update } = useStory();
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
      ...mine.quotes.map((q) => ({ key: `quote:${q.id}`, type: 'quote', title: q.name, text: `"${q.text}"` })),
      ...evidence,
    ];
  }, [c, flagged, mine.quotes]);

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
