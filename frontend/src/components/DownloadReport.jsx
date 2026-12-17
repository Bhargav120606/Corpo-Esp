import { useState } from 'react';
import { useData } from '../DataContext.jsx';

export default function DownloadReport({ caseId }) {
  const { client } = useData();
  const [state, setState] = useState({ status: 'idle' });

  async function download() {
    setState({ status: 'busy' });
    try {
      const text = await client.report(caseId);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${caseId.toLowerCase()}-report.md`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setState({ status: 'idle' });
    } catch (error) {
      setState({ status: 'error', error });
    }
  }

  return (
    <div className="download">
      <button type="button" className="button" onClick={download} disabled={state.status === 'busy'}>
        {state.status === 'busy' ? 'Preparing report' : 'Download report'}
      </button>
      {state.status === 'error' && <p className="text-bad" role="alert">No report. {state.error.message}</p>}
    </div>
  );
}
