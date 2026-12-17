import { useEffect, useState } from 'react';
import { useData, useResource } from '../DataContext.jsx';

/** The steps of the demo. `open` brings up the right window and `target` is the part to point at. */
const stepsFor = (campaign, eventId, caseId) => [
  { title: 'Open Mail', text: 'Pam Beesly got an email from "IT Support". It looks normal at first.', open: ['mail', { id: eventId }], target: 'inspect' },
  { title: 'Inspect the fake helpdesk', text: 'The link text shows our site, but it goes to a look-alike. The bars show what each signal adds.', open: ['mail', { id: eventId, inspect: true }], target: 'link' },
  { title: 'Open the campaign', text: `${campaign?.stats.sent ?? 0} people got the same email and ${campaign?.stats.clicked ?? 0} clicked. They were tricked, so they need help.`, open: ['campaigns', { id: campaign?.campaign_id }], target: 'quarantine' },
  { title: 'Link it to the case', text: 'The timeline shows the fake email first, then the strange logins, then the uploads.', open: ['cases', { id: caseId }], target: 'phishing-event', fallback: 'timeline' },
  { title: 'Quarantine the sender', text: 'Press Quarantine sender. The threat count at the top goes down.', open: ['campaigns', { id: campaign?.campaign_id }], target: 'quarantine' },
  { title: 'Make the call', text: 'Pam is a victim, so choose Clear. Pin evidence first. Containing the sender gives 15 points.', open: ['notepad', { id: caseId }], target: 'call' },
];

export default function DemoGuide({ open, onClose }) {
  const { campaigns } = useData();
  const [at, setAt] = useState(0);
  const campaign = campaigns.data.find((c) => c.kind === 'phishing_campaign' && c.linked_case_ids.length)
    ?? campaigns.data.find((c) => c.kind === 'phishing_campaign');
  const victim = campaign?.recipients.find((r) => r.employee_id === 'E016') ?? campaign?.recipients[0];
  // A campaign can touch several cases. The story is about the person we picked.
  const cases = useResource((api) => api.cases());
  const linked = (cases.data ?? []).filter((c) => campaign?.linked_case_ids.includes(c.case_id));
  const caseId = (linked.find((c) => c.top_person?.employee_id === victim?.employee_id) ?? linked[0])?.case_id;
  const steps = stepsFor(campaign, victim?.event_id, caseId);
  const step = steps[at];
  const ready = campaigns.status === 'ready' && cases.status !== 'loading' && Boolean(campaign);

  useEffect(() => {
    if (!ready) return undefined;
    open(...step.open);
    // The window may still be loading, so keep looking for the target.
    let shown = null;
    const look = () => {
      const target = document.querySelector(`[data-guide="${step.target}"]`) ?? document.querySelector(`[data-guide="${step.fallback}"]`);
      if (target === shown) return;
      shown?.removeAttribute('data-guided');
      shown = target;
      target?.setAttribute('data-guided', '');
      target?.scrollIntoView({ block: step.fallback ? 'center' : 'nearest' });
    };
    const timer = setInterval(look, 250);
    return () => {
      clearInterval(timer);
      shown?.removeAttribute('data-guided');
    };
  }, [at, ready, open]);

  return (
    <aside className="guide" aria-label="Demo guide">
      <div className="guide-text" aria-live="polite">
        <p className="soft">Step {at + 1} of {steps.length}</p>
        <h2>{step.title}</h2>
        <p>{campaigns.status === 'loading' || cases.status === 'loading' ? 'Loading the campaigns.' : ready ? step.text : 'There is no phishing campaign in this data. Switch to demo data to follow the guide.'}</p>
      </div>
      <div className="guide-actions">
        <button type="button" className="button" disabled={at === 0} onClick={() => setAt(at - 1)}>Back</button>
        {at < steps.length - 1
          ? <button type="button" className="button button-main" disabled={!ready} onClick={() => setAt(at + 1)}>Next</button>
          : <button type="button" className="button button-main" onClick={onClose}>Finish</button>}
        <button type="button" className="link-button" onClick={onClose}>Close guide</button>
      </div>
    </aside>
  );
}
