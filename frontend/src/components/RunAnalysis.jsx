import { useData } from '../DataContext.jsx';
import { plural } from '../format.js';

export default function RunAnalysis() {
  const { mode, run, runAnalysis } = useData();
  const running = run.status === 'running';
  return (
    <div className="run">
      <p>Read the logs again, look for suspicious events, and rebuild the cases.</p>
      <button type="button" className="button button-main" onClick={runAnalysis} disabled={mode !== 'live' || running}>
        {running ? 'Running analysis' : 'Run analysis'}
      </button>
      <p className="run-status" role="status">
        {running && <>Working through the logs<span className="cursor" aria-hidden="true" /></>}
        {!running && mode === 'demo' && 'Not available with demo data. Start the API to run it.'}
        {mode === 'live' && run.status === 'done' &&
          `Done: ${plural(run.result.alerts, 'alert')}, ${plural(run.result.cases, 'case')}.`}
        {mode === 'live' && run.status === 'error' && <span className="text-bad">The run failed. {run.error.message}</span>}
      </p>
    </div>
  );
}
