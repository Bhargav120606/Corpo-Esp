import { useResource } from '../DataContext.jsx';
import CaseCard from '../components/CaseCard.jsx';
import DetectorChart from '../components/DetectorChart.jsx';
import RunAnalysis from '../components/RunAnalysis.jsx';
import StatTile from '../components/StatTile.jsx';
import { Empty, ErrorBox, Resource } from '../components/States.jsx';
import Window from '../components/Window.jsx';
import { percent, plural } from '../format.js';
import { sortCases } from './Cases.jsx';

export default function Overview() {
  const alerts = useResource((api) => api.alerts());
  const cases = useResource((api) => api.cases());
  const evaluation = useResource((api) => api.evaluation());

  // Each tile waits only for its own source, so one failure does not blank the row.
  const show = (from, pick) => (from.status === 'ready' ? pick(from.data) : from.status === 'loading' ? '..' : 'n/a');
  const urgent = (list) => list.filter((x) => ['critical', 'high'].includes(x.severity)).length;

  return (
    <div className="stack">
      <h1 className="sr-only">Overview</h1>
      <Window file="status.log">
        <dl className="stats">
          <StatTile label="Alerts found" value={show(alerts, (d) => d.length)} detail={show(alerts, (d) => `${urgent(d)} high or critical`)} />
          <StatTile label="Cases opened" value={show(cases, (d) => d.length)} detail={show(cases, (d) => `${urgent(d)} high or critical`)} />
          <StatTile label="Known leaks found" value={show(evaluation, (d) => `${d.cases_detected}/${d.cases_total}`)}
            detail={show(evaluation, (d) => `${d.decoys_flagged} of ${plural(d.decoys_total, 'decoy')} flagged`)} />
          <StatTile label="Precision" value={show(evaluation, (d) => percent(d.precision))} detail="flags that were real" />
          <StatTile label="Recall" value={show(evaluation, (d) => percent(d.recall))} detail="real leaks we caught" />
        </dl>
        {evaluation.status === 'error' && <ErrorBox what="the test scores" error={evaluation.error} retry={evaluation.retry} />}
      </Window>

      <div className="cols">
        <Window file="start-here.md" title="Most urgent case" actions={<a href="#/cases">See all cases</a>}>
          <Resource from={cases} what="cases">
            {(list) => (list.length ? <CaseCard summary={sortCases(list)[0]} /> : <Empty>No cases yet. Run the analysis to look for leaks.</Empty>)}
          </Resource>
        </Window>
        <div className="stack">
          <Window file="detectors.csv" title="Alerts by detector type">
            <Resource from={alerts} what="alerts">{(list) => <DetectorChart alerts={list} />}</Resource>
          </Window>
          <Window file="run.exe" title="Run it again"><RunAnalysis /></Window>
        </div>
      </div>
    </div>
  );
}
