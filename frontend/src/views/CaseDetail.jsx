import { useMemo } from 'react';
import { useResource } from '../DataContext.jsx';
import CaseComments from '../components/CaseComments.jsx';
import CaseFile from '../components/CaseFile.jsx';
import DownloadReport from '../components/DownloadReport.jsx';
import EvidenceChain from '../components/EvidenceChain.jsx';
import PersonCard from '../components/PersonCard.jsx';
import RelatedAlerts from '../components/RelatedAlerts.jsx';
import SeverityBadge from '../components/SeverityBadge.jsx';
import { Empty, Resource } from '../components/States.jsx';
import Timeline from '../components/Timeline.jsx';
import Window from '../components/Window.jsx';
import { useStory } from '../story/StoryContext.jsx';
import { formatRange, headline, plural } from '../format.js';

export default function CaseDetail({ id }) {
  const found = useResource((api) => api.caseById(id), [id]);
  return (
    <div className="stack">
      <a className="back" href="#/cases">Back to all cases</a>
      {found.status === 'ready'
        ? <CaseBody c={found.data} />
        : <Window file={`${id.toLowerCase()}.md`}><Resource from={found} what={id} /></Window>}
    </div>
  );
}

function CaseBody({ c }) {
  const story = useStory();
  const alerts = useResource((api) => api.alerts());
  const related = useMemo(
    () => (alerts.data ?? []).filter((a) => c.alert_ids.includes(a.alert_id)).sort((a, b) => b.score - a.score),
    [alerts.data, c],
  );
  const flagged = useMemo(() => {
    const map = new Map();
    for (const a of related) for (const e of a.event_ids) map.set(e, [...(map.get(e) ?? []), a.alert_id]);
    return map;
  }, [related]);
  const people = [...c.persons_of_interest].sort((a, b) => b.confidence - a.confidence);

  return (
    <>
      <Window file={`${c.case_id.toLowerCase()}.md`} className="case-summary">
        <div className="case-heading">
          <div>
            <h1>{headline(c)}</h1>
            {c.chapter_title && <p className="case-sub">{c.title}</p>}
            <p className="case-facts">
              <SeverityBadge severity={c.severity} />
              <span>{c.case_id}</span>
              <span>Status: {c.status}</span>
              <span>{formatRange(c.first_seen, c.last_seen)}</span>
            </p>
          </div>
          <DownloadReport caseId={c.case_id} />
        </div>
        <p className="summary">{c.summary}</p>
        <nav className="story-links" aria-label="Story view of this case">
          <a className="button button-main" href={`#/replay/${encodeURIComponent(c.case_id)}`}>Watch the replay</a>
          <a className="button" href={`#/os/notepad/${encodeURIComponent(c.case_id)}`}>Make the final call</a>
          {(c.campaign_ids ?? []).map((id) => <a key={id} className="button" href={`#/os/campaigns/${encodeURIComponent(id)}`}>Open campaign {id}</a>)}
        </nav>
      </Window>

      <CaseFile c={c} />

      <div className="cols cols-case">
        <div data-guide="timeline">
          <Window file="timeline.log" title="Timeline" actions={<span>{plural(c.timeline.length, 'event')}</span>}>
            <Timeline events={c.timeline} flagged={flagged} />
          </Window>
        </div>
        <div className="stack">
          <Window file="persons-of-interest.txt" title="Persons of interest">
            {people.length ? people.map((p) => <PersonCard key={p.employee_id} person={p} />)
              : <Empty>No person of interest has been ranked yet.</Empty>}
          </Window>
          <Window file="alerts.json" title="Related alerts">
            <Resource from={alerts} what="alerts">{() => <RelatedAlerts alerts={related} />}</Resource>
          </Window>
        </div>
      </div>

      <Window file="evidence-chain.sha256" title="Evidence chain">
        <EvidenceChain caseId={c.case_id} evidence={c.evidence} onVerified={() => story.update(c.case_id, { verified: true })} />
      </Window>

      <Window file="case-notes.log" title="Investigator comments">
        <CaseComments caseId={c.case_id} />
      </Window>
    </>
  );
}
