import { useResource } from '../DataContext.jsx';
import CaseCard from '../components/CaseCard.jsx';
import { Empty, Resource } from '../components/States.jsx';
import Window from '../components/Window.jsx';
import { plural, severityRank } from '../format.js';

/** Most severe first, then the case with the strongest lead. */
export const sortCases = (cases) =>
  [...cases].sort((a, b) =>
    severityRank(a.severity) - severityRank(b.severity)
    || (b.top_person?.confidence ?? 0) - (a.top_person?.confidence ?? 0));

export default function Cases() {
  const cases = useResource((api) => api.cases());
  return (
    <Window file="cases/" title="Leak cases" actions={cases.status === 'ready' && <span>{plural(cases.data.length, 'case')}, most severe first</span>}>
      <Resource from={cases} what="cases">
        {(list) => (list.length
          ? <div className="case-grid">{sortCases(list).map((c) => <CaseCard key={c.case_id} summary={c} />)}</div>
          : <Empty>No cases yet. Run the analysis from the Overview tab to look for leaks.</Empty>)}
      </Resource>
    </Window>
  );
}
