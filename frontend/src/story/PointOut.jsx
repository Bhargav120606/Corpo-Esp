import { toggleFlag } from './suspicion.js';
import { useStory } from './StoryContext.jsx';

/** "Point this out": adds an email or a log line to the case against this person. A second press takes it back. */
export default function PointOut({ caseId, employeeId, item }) {
  const { progress, update } = useStory();
  const flag = progress(caseId).flags?.[employeeId]?.[item.id];
  return (
    <span className="point-out">
      <button
        type="button"
        className={`button ${flag ? 'is-on' : ''}`}
        aria-pressed={Boolean(flag)}
        title={flag ? 'Press again to take it back' : 'Add this to the case against them'}
        onClick={() => update(caseId, toggleFlag(employeeId, item))}
      >
        {flag ? '⚑ Pointed out' : '⚑ Point this out'}
      </button>
      {flag && (
        <span className={`point-gain ${flag.points >= 20 ? 'is-big' : ''}`} role="status">
          +{flag.points}% likely suspect · {flag.why}
        </span>
      )}
    </span>
  );
}
