import { useState } from 'react';
import { useData } from '../DataContext.jsx';
import { plural, sourceLabel } from '../format.js';
import { usePaged } from './ShowMore.jsx';
import { Empty } from './States.jsx';

const isStart = (hash) => /^0{64}$/.test(hash);

export default function EvidenceChain({ caseId, evidence }) {
  const { mode, client } = useData();
  const [check, setCheck] = useState({ status: 'idle' });
  const [copied, setCopied] = useState(null);
  const [target, setTarget] = useState(null);
  const { visible, more } = usePaged(evidence);
  const owner = new Map(evidence.map((e) => [e.sha256, e.evidence_id]));

  async function verify() {
    setCheck({ status: 'running' });
    try {
      setCheck({ status: 'done', result: await client.verify(caseId), mode });
    } catch (error) {
      setCheck({ status: 'error', error });
    }
  }

  async function copy(item) {
    try {
      await navigator.clipboard.writeText(item.sha256);
      setCopied({ id: item.evidence_id, ok: true });
    } catch {
      setCopied({ id: item.evidence_id, ok: false }); // blocked outside localhost or https
    }
  }

  function goTo(id) {
    setTarget(id);
    document.getElementById(`evidence-${id}`)?.scrollIntoView({ block: 'center' });
  }

  if (!evidence.length) return <Empty>No evidence has been sealed for this case.</Empty>;

  const { result } = check;
  return (
    <>
      <div className="verify">
        <p>Each item's hash includes the hash before it. Changing one record breaks every link after it.</p>
        <button type="button" className="button button-main" onClick={verify} disabled={check.status === 'running'}>
          {check.status === 'running' ? 'Checking' : 'Verify chain'}
        </button>
        <div className="verify-result" role="status">
          {check.status === 'done' && (
            <>
              <span className={`stamp ${result.chain_valid ? 'stamp-valid' : 'stamp-broken'}`}>
                {result.chain_valid ? 'CHAIN VALID' : 'CHAIN BROKEN'}
              </span>
              <span className="soft">
                {plural(result.checked, 'item')} {check.mode === 'live'
                  ? 'checked against the raw logs.'
                  : 'checked. Demo mode checks the links only, not the raw logs.'}
              </span>
            </>
          )}
          {check.status === 'error' && <span className="text-bad">The check did not finish. {check.error.message}</span>}
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th scope="col">Evidence</th><th scope="col">Source</th><th scope="col">What it shows</th><th scope="col">Hash</th><th scope="col">Links back to</th></tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr key={e.evidence_id} id={`evidence-${e.evidence_id}`} className={target === e.evidence_id ? 'row-target' : ''}>
                <th scope="row">{e.evidence_id}</th>
                <td className="nowrap">{sourceLabel(e.source)}<br /><span className="soft">{e.event_id}</span></td>
                <td>{e.summary}</td>
                <td className="nowrap">
                  <button type="button" className="hash" title={e.sha256} onClick={() => copy(e)}
                    aria-label={`Copy the full hash of ${e.evidence_id}`}>{e.sha256.slice(0, 8)}</button>
                  <span className="copy-note" role="status">
                    {copied?.id === e.evidence_id && (copied.ok ? 'Copied' : 'Copy blocked')}
                  </span>
                </td>
                <td className="nowrap">
                  {isStart(e.prev_hash) ? <span className="soft">Start of chain</span> : (
                    <>
                      <code>{e.prev_hash.slice(0, 8)}</code>{' '}
                      {owner.has(e.prev_hash)
                        ? <button type="button" className="link-button" onClick={() => goTo(owner.get(e.prev_hash))}>{owner.get(e.prev_hash)}</button>
                        : <span className="text-bad">no match</span>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more}
    </>
  );
}
