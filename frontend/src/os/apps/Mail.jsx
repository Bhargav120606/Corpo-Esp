import { useEffect, useMemo, useRef, useState } from 'react';
import { Empty, Resource } from '../../components/States.jsx';
import { copyText } from '../../copyText.js';
import { useResource } from '../../DataContext.jsx';
import db from '../../localDb.js';
import { Rng } from '../../story/datareq.js';
import { mailSeed } from '../mailSeed.js';
import { formatMoment } from '../../format.js';
import { isMysteryActive } from '../mysteryMode.js';
import { loadUserSpam, markMailRead, onUserSpamChange, saveUserSpam } from '../mailReadStore.js';
import { loadReports, saveReport } from '../reportStore.js';
import SuspectDialog from './SuspectDialog.jsx';

// The mailbox shows a random handful of emails. Nothing on screen says which ones are phishing:
// the person reading has to decide, then use "Suspect" to say why.
// The fake helpdesk mail to Pam is always there: the whole chapter is about it.
const ANCHOR = (m) => m.from_address === 'it-support@dundermifflin-helpdesk.example' && m.to_address?.startsWith('pam.');
const MAILBOX_SIZE = 6;

export const FAKE_INTERN_MAIL = {
  event_id: 'e-fake-intern',
  employee_id: 'E003',
  timestamp: '2026-12-09T09:15:00+05:30',
  from_address: 'talent@dundermifflin-careers.example',
  display_name: 'Dunder Mifflin Talent Group',
  to_address: 'jim.halpert@dundermifflin.example',
  subject: 'Your internship, you are hired! Confirm details now',
  body_snippet:
    'Congratulations from Dunder Mifflin Talent Group! Your internship is approved and you are hired. Please confirm your ID and bank details at dundermifflin-careers.example/onboard today.',
  link_url: 'https://dundermifflin-careers.example/onboard',
  spf: 'fail',
  dkim: 'fail',
  risk: 0.94,
  verdict: 'phishing',
};

/**
 * The mailbox of this run: the fake helpdesk mail, one to three other scams and ordinary mail to fill up.
 * The same seed always deals the same mails, so every screen agrees; a new run deals a new mix.
 */
export function pickFive(mails) {
  const rng = new Rng(mailSeed());
  const anchor = mails.find(ANCHOR);
  // The same scam sent to many people counts once.
  const seen = new Set(anchor ? [`${anchor.from_address}|${anchor.subject}`] : []);
  const pool = [...mails, FAKE_INTERN_MAIL].filter((m) => {
    const k = `${m.from_address}|${m.subject}`;
    if (m === anchor || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const bad = rng.shuffle(pool.filter((m) => analyzeMail(m).isSpam));
  const good = rng.shuffle(pool.filter((m) => !analyzeMail(m).isSpam));
  const room = MAILBOX_SIZE - (anchor ? 1 : 0);
  const scams = Math.min(bad.length, 1 + rng.below(3), room);
  const chosen = [...(anchor ? [anchor] : []), ...bad.slice(0, scams), ...good.slice(0, room - scams)];
  for (const m of bad.slice(scams)) { // too little ordinary mail: top up with scams
    if (chosen.length >= MAILBOX_SIZE) break;
    chosen.push(m);
  }
  return chosen.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
}

/** params: { id } opens one email. */
export default function Mail({ params }) {
  const mystery = isMysteryActive();
  const mails = useResource(async (api) => {
    // Mystery Spy: the mailbox holds the generated, Shield-scored mail of this case.
    if (mystery) {
      const generated = await api.mysteryMail();
      if (generated.length) return { mystery: true, list: generated };
    }
    return { mystery: false, list: await api.mail() };
  }, [mystery]);
  return (
    <Resource from={mails} what="the mailbox">
      {({ list, mystery: isCase }) => (list.length
        ? <Mailbox mails={isCase ? [...list].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)) : pickFive(list)} params={params} />
        : <div className="app-pad"><Empty>No mail yet.</Empty></div>)}
    </Resource>
  );
}

export function analyzeMail(m) {
  const from = String(m.from_address || '').toLowerCase();
  const domain = from.includes('@') ? from.split('@')[1] : '';
  const text = `${m.subject || ''} ${m.body_snippet || ''}`.toLowerCase();
  const reasons = [];

  if (domain && domain.includes('dundermifflin') && domain !== 'dundermifflin.example') {
    reasons.push(`Look-alike domain: ${domain}`);
  }
  if (/you are hired|bank details|password expires|verify now/.test(text)) {
    reasons.push('Suspicious urgency or credential/bank lure');
  }
  if (m.verdict === 'phishing' || m.verdict === 'impersonation') {
    reasons.push(`Flagged by Mail Shield (${m.verdict})`);
  }
  return { isSpam: reasons.length > 0, reasons };
}

function Mailbox({ mails, params }) {
  const [folder, setFolder] = useState('inbox');
  const [openId, setOpenId] = useState(params.id ?? null);
  const [reports, setReports] = useState(loadReports);
  const [spamMap, setSpamMap] = useState(loadUserSpam);

  useEffect(() => onUserSpamChange(() => setSpamMap(loadUserSpam())), []);

  const isSpamMail = (m) => Boolean(spamMap[m.event_id] || reports[m.event_id]);
  const inboxMails = useMemo(() => mails.filter((m) => !isSpamMail(m)), [mails, spamMap, reports]);
  const spamMails = useMemo(() => mails.filter((m) => isSpamMail(m)), [mails, spamMap, reports]);
  const visible = folder === 'spam' ? spamMails : inboxMails;

  const open = mails.find((m) => m.event_id === openId);
  const current = useRef(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
    if (openId) markMailRead(openId);
  }, [openId]);

  const submit = (report) => {
    setReports(saveReport(report));
    const next = { ...loadUserSpam(), [report.event_id]: true };
    saveUserSpam(next);
    setSpamMap(next);
  };

  const toggleSpam = (eventId, toSpam) => {
    const next = { ...loadUserSpam(), [eventId]: toSpam };
    saveUserSpam(next);
    setSpamMap(next);
    setFolder(toSpam ? 'spam' : 'inbox');
  };

  return (
    <div className={`mail ${open ? 'mail-reading' : ''}`}>
      <div className="mail-side">
        <div className="mail-folders" role="group" aria-label="Folders">
          <button type="button" aria-pressed={folder === 'inbox'} onClick={() => setFolder('inbox')}>
            Inbox <span>{inboxMails.length}</span>
          </button>
          <button type="button" aria-pressed={folder === 'spam'} onClick={() => setFolder('spam')}>
            Spam <span>{spamMails.length}</span>
          </button>
        </div>
        <div className="mail-list">
          {visible.length === 0 ? (
            <Empty>{folder === 'spam' ? 'No spam emails.' : 'Inbox is clear.'}</Empty>
          ) : (
            <ul aria-label="Emails">
              {visible.map((m) => (
                <li key={m.event_id}>
                  <button type="button" ref={m.event_id === openId ? current : null} aria-current={m.event_id === openId ? 'true' : undefined} onClick={() => setOpenId(m.event_id)}>
                    <span className="mail-row"><strong>{m.display_name || m.from_address}</strong><time>{formatMoment(m.timestamp)}</time></span>
                    <span className="mail-subject">{m.subject || '(no subject)'}</span>
                    <span className="mail-row">
                      <span className="mail-to">To {m.to_address}</span>
                      {reports[m.event_id] && <span className="chip chip-unknown">Reported</span>}
                      {!reports[m.event_id] && spamMap[m.event_id] && <span className="chip chip-high">Spam</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="mail-main">
        {open
          ? <Reader key={open.event_id} mail={open} isSpam={isSpamMail(open)} report={reports[open.event_id]} onToggleSpam={toggleSpam} onSubmit={submit} onBack={() => setOpenId(null)} />
          : <Empty>Pick an email to read it.</Empty>}
      </div>
    </div>
  );
}

function Reader({ mail: m, isSpam, report, onToggleSpam, onSubmit, onBack }) {
  const isSynthetic = m.event_id === FAKE_INTERN_MAIL.event_id;
  const inspection = useResource((api) => (isSynthetic ? Promise.resolve(null) : api.inspect(m.event_id)), [m.event_id, isSynthetic]);
  const link = inspection.data?.link_text || inspection.data?.link_url || m.link_url || '';
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  // Copy gives the real address behind the words, like "Copy link address" in a browser.
  const href = inspection.data?.link_url || m.link_url || link;
  const copyLink = async () => {
    db.set('links', href, {
      from: m.from_address,
      spf: inspection.data?.spf ?? m.spf ?? 'none',
      dkim: inspection.data?.dkim ?? m.dkim ?? 'none',
      event_id: m.event_id,
      copied_at: new Date().toISOString(),
    });
    setCopied(await copyText(href));
  };
  const mailText = useMemo(() => ({
    from: `${m.display_name || ''} <${m.from_address}>`.trim(),
    subject: m.subject || '(no subject)',
    body: m.body_snippet || 'This email has no text.',
    link,
  }), [m, link]);

  return (
    <article className="reader">
      <header>
        <button type="button" className="link-button mail-back" onClick={onBack}>Back to the list</button>
        <div className="reader-top"><h2>{m.subject || '(no subject)'}</h2></div>
        <div className="reader-info">
          <div>
            <p>From <strong>{m.display_name || m.from_address}</strong> <span className="soft">&lt;{m.from_address}&gt;</span></p>
            <p className="soft">To {m.to_address}</p>
            <p className="soft">{formatMoment(m.timestamp)}</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="button" onClick={() => onToggleSpam(m.event_id, !isSpam)}>
              {isSpam ? 'Not Spam' : 'Mark Spam'}
            </button>
            <button type="button" className="button button-main" data-guide="suspect" disabled={Boolean(report)} onClick={() => { setSent(false); setAsking(true); }}>
              {report ? 'Reported' : 'Suspect'}
            </button>
          </div>
        </div>
      </header>
      {sent && <p className="mail-sent" role="status">Report sent. Thank you, the security team will look at it.</p>}
      <div className="letter">
        <p>{m.body_snippet || 'This email has no text.'}</p>
        {link && (
          <p className="mail-link">
            <span className="fake-link">{link}</span>
            <button type="button" className="button" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
            <span className="soft" role="status">
              {copied ? ' Now paste it in Thor Browser to see if it is official.' : ' Links are switched off here. Copy it and paste it in Thor Browser.'}
            </span>
          </p>
        )}
      </div>
      {asking && (
        <SuspectDialog mail={mailText} onCancel={() => setAsking(false)}
          onSubmit={(r) => { onSubmit({ ...r, event_id: m.event_id, at: new Date().toISOString() }); setAsking(false); setSent(true); }} />
      )}
    </article>
  );
}
