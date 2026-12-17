import { useData } from '../../DataContext.jsx';
import { formatDay, percent } from '../../format.js';
import { domainAge, domainOf, explain, linkMismatch, signalName } from '../mailModel.js';
import { useOs } from '../OsContext.js';

const CHECKS = {
  SPF: 'Is this server allowed to send for the domain?',
  DKIM: 'Is the signature on the email valid?',
};

/** Shows why the shield trusts or does not trust one email. Links are text only, never clickable. */
export default function Inspector({ mail, inspect: i, campaignId }) {
  const { open } = useOs();
  const { campaigns } = useData();
  const campaign = campaigns.data.find((c) => c.campaign_id === campaignId);
  const caseId = i.case_ids[0] ?? campaign?.linked_case_ids[0];
  const from = i.from || mail.from_address;
  const mismatch = linkMismatch(i.link_text, i.link_url);
  const age = domainAge(i.domain_info, mail.timestamp);
  const max = Math.max(0.01, ...i.signals.map((s) => s.weight));

  return (
    <div className="inspect">
      <p className={`inspect-why why-${i.verdict ?? mail.verdict}`}>{explain({ ...i, verdict: i.verdict ?? mail.verdict })}</p>

      {(i.link_text || i.link_url) && (
        <section data-guide="link">
          <h3>Link {mismatch && <span className="text-bad">does not match</span>}</h3>
          <dl className={`pair ${mismatch ? 'pair-bad' : ''}`}>
            <div><dt>The text says</dt><dd>{i.link_text || 'no text'}</dd></div>
            <div><dt>It really goes to</dt><dd>{i.link_url || 'nowhere'}</dd></div>
          </dl>
        </section>
      )}

      <section>
        <h3>Sender</h3>
        <dl className="pair">
          <div><dt>Name shown</dt><dd>{i.display_name || mail.display_name || 'none'}</dd></div>
          <div><dt>Real address</dt><dd>{from}</dd></div>
        </dl>
        {i.reply_to && i.reply_to !== from && <p>Replies go to a different address: <strong>{i.reply_to}</strong></p>}
        <ul className="checks">
          {[['SPF', i.spf], ['DKIM', i.dkim]].map(([name, value]) => (
            <li key={name}><span className={`check-badge check-${value}`}>{name} {value}</span>{CHECKS[name]}</li>
          ))}
        </ul>
      </section>

      {i.domain_info && (
        <section>
          <h3>Domain</h3>
          <p><strong>{domainOf(from)}</strong>. {age || (i.domain_info.registered_date && `Registered on ${formatDay(`${i.domain_info.registered_date.slice(0, 10)}T00:00`)}`) || 'No registration date'}.</p>
          {i.domain_info.note_public && <p className="soft">{i.domain_info.note_public}</p>}
        </section>
      )}

      <section>
        <h3>Signals</h3>
        {i.signals.length ? (
          <ul className="signals">
            {i.signals.map((s) => (
              <li key={s.name}>
                <span className="signal-name">{signalName(s.name)}</span>
                <span className="signal-bar"><i style={{ width: `${(s.weight / max) * 100}%` }} /><strong>{percent(s.weight)}</strong></span>
                <span className="soft">{s.detail}</span>
              </li>
            ))}
          </ul>
        ) : <p className="soft">No warning signs found.</p>}
      </section>

      <div className="inspect-actions">
        <button type="button" className="button button-main" data-guide="open-campaign" disabled={!campaignId} onClick={() => open('campaigns', { id: campaignId })}>Open campaign</button>
        <button type="button" className="button" disabled={!caseId} onClick={() => open('cases', { id: caseId })}>Link to case{caseId && ` ${caseId}`}</button>
        {!campaignId && <span className="soft">This email is not part of a campaign.</span>}
      </div>
      <p className="soft">A score is a lead for human review. It does not say who is at fault.</p>
    </div>
  );
}
