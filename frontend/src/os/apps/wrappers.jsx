// Thin wrappers: the existing views, shown inside ShieldOS windows.
import { lazy, useEffect, useState } from 'react';
import EvidenceChain from '../../components/EvidenceChain.jsx';
import { Resource } from '../../components/States.jsx';
import { useResource } from '../../DataContext.jsx';
import { headline } from '../../format.js';
import CasePicker from '../../story/CasePicker.jsx';
import { useStory } from '../../story/StoryContext.jsx';
import Alerts from '../../views/Alerts.jsx';
import CaseDetail from '../../views/CaseDetail.jsx';
import Cases from '../../views/Cases.jsx';
import Overview from '../../views/Overview.jsx';

const Board = lazy(() => import('../../views/story/Board.jsx'));
const Interview = lazy(() => import('../../views/story/Interview.jsx'));
const Office = lazy(() => import('../../views/story/Office.jsx'));
const Replay = lazy(() => import('../../views/story/Replay.jsx'));

/** Finds the case for an app: the one it was opened with, else the current one, else ask. */
export function WithCase({ params, children }) {
  const { currentCase, setCurrentCase } = useStory();
  const [id, setId] = useState(params.id ?? currentCase);
  useEffect(() => { if (params.id) setId(params.id); }, [params]);

  function pick(next) {
    setCurrentCase(next);
    setId(next);
  }
  if (!id) return <div className="app-pad"><h2>Pick a case</h2><CasePicker onPick={pick} /></div>;
  return <CaseFrame key={id} id={id} onChange={() => setId(null)}>{children(id)}</CaseFrame>;
}

function CaseFrame({ id, onChange, children }) {
  const found = useResource((api) => api.caseById(id), [id]);
  return (
    <div className="case-frame">
      <div className="app-strip">
        <p>{id}{found.data && <strong> {headline(found.data)}</strong>}</p>
        <button type="button" className="button" onClick={onChange}>Change case</button>
      </div>
      <div className="case-frame-body">{children}</div>
    </div>
  );
}

const inCase = (View) => function CaseApp({ params }) {
  return <WithCase params={params}>{(id) => <View key={id} route={{ id, sub: params.person ?? '' }} />}</WithCase>;
};
export const BoardApp = inCase(Board);
export const ReplayApp = inCase(Replay);
export const InterviewApp = inCase(Interview);
export const OfficeApp = () => <Office />;

export const CasesApp = ({ params }) => (
  <div className="app-pad">{params.id ? <CaseDetail key={params.id} id={params.id} /> : <Cases />}</div>
);

export function SecurityApp({ params }) {
  const view = params.view ?? 'overview';
  return (
    <>
      <nav className="app-strip app-tabs" aria-label="Security Center">
        <a className={`button ${view === 'overview' ? 'button-main' : ''}`} href="#/overview">Overview</a>
        <a className={`button ${view === 'alerts' ? 'button-main' : ''}`} href="#/alerts">All alerts</a>
      </nav>
      <div className="app-pad">{view === 'alerts' ? <Alerts key={params.query} query={params.query} /> : <Overview />}</div>
    </>
  );
}

export const LockerApp = ({ params }) => <WithCase params={params}>{(id) => <Chain id={id} />}</WithCase>;

function Chain({ id }) {
  const { update } = useStory();
  const found = useResource((api) => api.caseById(id), [id]);
  return (
    <div className="app-pad">
      <Resource from={found} what="the evidence">
        {(c) => <EvidenceChain caseId={id} evidence={c.evidence} onVerified={() => update(id, { verified: true })} />}
      </Resource>
    </div>
  );
}
