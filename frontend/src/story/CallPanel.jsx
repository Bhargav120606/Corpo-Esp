import { useState } from 'react';
import { useData } from '../DataContext.jsx';

export const VERDICTS = {
  accuse: ['Accuse', 'The evidence points to this person.'],
  clear: ['Clear', 'The account was used, but not by this person.'],
  need_more: ['Need more evidence', 'It is too early to say.'],
};

export default function CallPanel({ caseId, people, evidenceIds, verified, interviewed, onVerify, onResult }) {
  const { client, mode, setForceDemo, campaigns } = useData();
  const linked = campaigns.data.filter((x) => x.linked_case_ids.includes(caseId));
  const active = linked.find((x) => !x.quarantined);
  const [who, setWho] = useState(people[0]?.employee_id ?? '');
  const [verdict, setVerdict] = useState('');
  const [state, setState] = useState({ status: 'idle' });

  async function submit(event) {
    event.preventDefault();
    setState({ status: 'busy' });
    try {
      const result = await client.accuse(caseId, {
        employee_id: who, verdict, evidence_ids: evidenceIds, verified_chain: verified, interviewed,
      });
      setState({ status: 'idle' });
      onResult(result);
    } catch (error) {
      setState({ status: 'error', missing: mode === 'live' && [404, 405, 501].includes(error.status), error });
    }
  }

  const id = encodeURIComponent(caseId);
  return (
    <form className="call" onSubmit={submit}>
      <h2>Make your call</h2>
      <label className="call-who">About
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          {people.map((p) => <option key={p.employee_id} value={p.employee_id}>{p.name}</option>)}
        </select>
      </label>
      <fieldset>
        <legend className="sr-only">Verdict</legend>
        {Object.entries(VERDICTS).map(([value, [name, hint]]) => (
          <label key={value} className={`verdict ${verdict === value ? 'chosen' : ''}`}>
            <input type="radio" name="verdict" value={value} checked={verdict === value} onChange={() => setVerdict(value)} />
            <span><strong>{name}</strong><br />{hint}</span>
          </label>
        ))}
      </fieldset>
      <ul className="call-checks">
        <li>{evidenceIds.length} evidence pinned</li>
        <li>{verified ? 'Chain verified' : <>Chain not verified. <button type="button" className="link-button" onClick={onVerify}>Check it</button></>}</li>
        <li>{interviewed ? 'Interview done' : <>Nobody questioned. <a href={`#/interview/${id}/${encodeURIComponent(who)}`}>Ask them</a></>}</li>
        {linked.length > 0 && <li>{active ? <>Fake sender still active. <a href={`#/os/campaigns/${encodeURIComponent(active.campaign_id)}`}>Contain it</a></> : 'Fake sender quarantined'}</li>}
      </ul>
      <button type="submit" className="button button-main" disabled={!verdict || !who || state.status === 'busy'}>
        {state.status === 'busy' ? 'Filing' : 'File your call'}
      </button>
      {!verdict && <p className="call-hint">Choose a verdict first.</p>}
      {state.status === 'error' && (
        <div role="alert" className="call-error">
          {state.missing
            ? <p>This server cannot score calls yet. Your notes are saved. <button type="button" className="link-button" onClick={() => setForceDemo(true)}>Play the demo cases</button></p>
            : <p>Your call was not filed. {state.error.message}</p>}
        </div>
      )}
      <p className="call-hint">A call is a lead for human review, not a verdict.</p>
    </form>
  );
}
