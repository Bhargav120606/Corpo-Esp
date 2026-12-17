import { useEffect, useMemo, useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Empty, ErrorBox, Loading } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import { formatMoment, percent, plural } from '../../format.js';
import { domainAge, nameFromAddress, toWarn } from '../mailModel.js';
import { useOs } from '../OsContext.js';

const KINDS = { phishing_campaign: 'Phishing campaign', impersonation: 'Impersonation' };

/** params: { id } picks one campaign. */
export default function Campaigns({ params }) {
  const { campaigns, loadCampaigns } = useData();
  const [picked, setPicked] = useState(params.id);
  useEffect(() => { if (params.id) setPicked(params.id); }, [params]);

  if (campaigns.status === 'loading') return <div className="app-pad"><Loading what="campaigns" /></div>;
  if (campaigns.status === 'error') return <div className="app-pad"><ErrorBox what="campaigns" error={campaigns.error} retry={loadCampaigns} /></div>;
  const list = campaigns.data;
  if (!list.length) return <div className="app-pad"><Empty>No campaigns found. This server does not group email yet, or there is nothing to report.</Empty></div>;
  const open = list.find((c) => c.campaign_id === picked) ?? list[0];

  return (
    <div className="camps">
      <ul className="camp-list" aria-label="Campaigns">
        {list.map((c) => (
          <li key={c.campaign_id}>
            <button type="button" aria-current={c === open ? 'true' : undefined} onClick={() => setPicked(c.campaign_id)}>
              <span className="mail-row"><strong>{c.campaign_id}</strong><State campaign={c} /></span>
              <span>{c.subject}</span>
              <span className="soft">{c.stats.sent} sent, {c.stats.clicked} clicked, {c.stats.reported} reported</span>
            </button>
          </li>
        ))}
      </ul>
      <Campaign key={open.campaign_id} campaign={open} />
    </div>
  );
}

const State = ({ campaign: c }) => (
  <span className={`risk ${c.quarantined ? 'risk-safe' : 'risk-phishing'}`}>{c.quarantined ? 'Quarantined' : 'Active'}</span>
);

function Campaign({ campaign: c }) {
  const { client, quarantine } = useData();
  const { open, toast } = useOs();
  const mails = useResource((api) => api.mail());
  const [busy, setBusy] = useState('');
  const [warned, setWarned] = useState(false);
  // Campaigns carry only employee IDs. The address on the email gives the name.
  const names = useMemo(() => new Map((mails.data ?? []).map((m) => [m.event_id, nameFromAddress(m.to_address)])), [mails.data]);
  const targets = toWarn(c);

  async function act(name, run, done) {
    setBusy(name);
    try {
      await run();
      toast({ tone: 'good', ...done });
      return true;
    } catch (error) {
      toast({ tone: 'alert', title: 'That did not work. ', text: error.message });
      return false;
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="camp">
      <header>
        <div className="reader-top"><h2>{c.subject}</h2><State campaign={c} /></div>
        <p>{KINDS[c.kind] ?? c.kind}, risk {percent(c.risk)}, first seen {formatMoment(c.first_seen)}</p>
        <p className="camp-sender">From <strong>{c.sender}</strong></p>
      </header>

      <dl className="camp-stats">
        <div><dt>Sent</dt><dd>{c.stats.sent}</dd></div>
        <div><dt>Clicked</dt><dd>{c.stats.clicked}</dd></div>
        <div><dt>Reported</dt><dd>{c.stats.reported}</dd></div>
      </dl>

      <div className="camp-actions">
        <button type="button" className="button button-main" data-guide="quarantine" disabled={c.quarantined || Boolean(busy)}
          onClick={() => act('quarantine', () => quarantine(c.campaign_id), { title: 'Sender quarantined. ', text: `${c.sender_domain} cannot reach staff any more.` })}>
          {c.quarantined ? 'Sender is quarantined' : busy === 'quarantine' ? 'Working' : 'Quarantine sender'}
        </button>
        <button type="button" className="button" disabled={warned || !targets.length || Boolean(busy)}
          onClick={async () => setWarned(await act('warn', () => client.warn(c.campaign_id, targets), { title: 'Staff warned. ', text: `${plural(targets.length, 'person').replace('persons', 'people')} got a note about this email.` }))}>
          {warned ? 'Staff warned' : busy === 'warn' ? 'Working' : `Warn staff (${targets.length})`}
        </button>
      </div>

      <section>
        <h3>Who got it</h3>
        <ul className="targets">
          {c.recipients.map((r) => (
            <li key={r.event_id}>
              <button type="button" className={`${r.clicked ? 'clicked' : ''}`} onClick={() => open('mail', { id: r.event_id })} title="Open this email">
                <span className="target-face"><Avatar id={r.employee_id} size={48} />{r.reported && <i aria-hidden="true">✓</i>}</span>
                <span>{names.get(r.event_id) || r.employee_id}<br /><span className="soft">{[r.clicked && 'clicked', r.reported && 'reported'].filter(Boolean).join(', ') || 'no action'}</span></span>
              </button>
            </li>
          ))}
        </ul>
        {c.stats.clicked > 0 && <p className="soft">People who clicked were tricked. They need help, not blame.</p>}
      </section>

      <section>
        <h3>Sender domain</h3>
        <p><strong>{c.sender_domain}</strong>. {domainAge(c.domain_info, c.first_seen).replace('this email', 'the first email') || 'No registration date'}.</p>
        {c.domain_info?.note_public && <p className="soft">{c.domain_info.note_public}</p>}
      </section>

      <section>
        <h3>Linked cases</h3>
        {c.linked_case_ids.length ? (
          <div className="camp-actions" data-guide="case">
            {c.linked_case_ids.map((id) => <button key={id} type="button" className="button" onClick={() => open('cases', { id })}>Open {id}</button>)}
          </div>
        ) : <p className="soft">No case uses this campaign.</p>}
      </section>
    </div>
  );
}
