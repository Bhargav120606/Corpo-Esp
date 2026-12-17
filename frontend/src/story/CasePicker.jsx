import SeverityBadge from '../components/SeverityBadge.jsx';
import { Empty, Resource } from '../components/States.jsx';
import { useResource } from '../DataContext.jsx';
import { headline, plural } from '../format.js';
import { sortCases } from '../views/Cases.jsx';
import { useStory } from './StoryContext.jsx';

export default function CasePicker({ onPick }) {
  const cases = useResource((api) => api.cases());
  const { currentCase, progress } = useStory();
  return (
    <Resource from={cases} what="cases">
      {(list) => (list.length ? (
        <ul className="picker">
          {sortCases(list).map((c) => {
            const { result } = progress(c.case_id);
            return (
              <li key={c.case_id}>
                <div>
                  <p className="picker-title">{headline(c)}</p>
                  <p className="soft">{c.case_id}, {plural(c.alert_count, 'alert')}{result && `, closed with ${result.score} points`}</p>
                </div>
                <SeverityBadge severity={c.severity} />
                <button type="button" className={`button ${c.case_id === currentCase ? '' : 'button-main'}`} onClick={() => onPick(c.case_id)}>
                  {c.case_id === currentCase ? 'Keep this case' : 'Take this case'}
                </button>
              </li>
            );
          })}
        </ul>
      ) : <Empty>No cases yet. Run the analysis in the classic view first.</Empty>)}
    </Resource>
  );
}
