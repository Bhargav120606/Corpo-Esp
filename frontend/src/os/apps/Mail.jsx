import { useEffect, useMemo, useRef, useState } from 'react';
import { usePaged } from '../../components/ShowMore.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import { formatMoment } from '../../format.js';
import { folderSets, isFlagged, mailInFolder } from '../mailModel.js';
import RiskChip from '../RiskChip.jsx';
import Inspector from './Inspector.jsx';

const FOLDERS = [['inbox', 'Inbox'], ['reported', 'Reported'], ['quarantine', 'Quarantine']];
const BIG_MAILBOX = 100; // above this, only flagged mail shows at first

/** params: { id } opens one email, { id, inspect: true } opens it in the inspector. */
export default function Mail({ params }) {
  const mails = useResource((api) => api.mail());
  return (
    <Resource from={mails} what="the mailbox">
      {(list) => (list.length
        ? <Mailbox mails={list} params={params} />
        : <div className="app-pad"><Empty>No mail yet. This server does not scan email, or the scan has not run.</Empty></div>)}
    </Resource>
  );
}

function Mailbox({ mails, params }) {
  const { campaigns } = useData();
  const [folder, setFolder] = useState('inbox');
  const [only, setOnly] = useState(mails.length > BIG_MAILBOX ? 'flagged' : 'all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState(params.id ?? null);
  const [inspecting, setInspecting] = useState(Boolean(params.inspect));
  const sets = useMemo(() => folderSets(campaigns.data), [campaigns.data]);

  // Another app or the notification can ask for one email.
  useEffect(() => {
    if (!params.id) return;
    setOpenId(params.id);
    setInspecting(Boolean(params.inspect));
    setSearch('');
  }, [params]);

  const newestFirst = useMemo(() => [...mails].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)), [mails]);
  const inFolder = useMemo(() => mailInFolder(newestFirst, folder, sets), [newestFirst, folder, sets]);
  const words = search.trim().toLowerCase();
  const shown = inFolder.filter((m) => (only === 'all' || isFlagged(m))
    && (!words || `${m.subject} ${m.from_address} ${m.display_name} ${m.to_address}`.toLowerCase().includes(words)));
  const open = mails.find((m) => m.event_id === openId);

  return (
    <div className={`mail ${open ? 'mail-reading' : ''}`}>
      <div className="mail-side">
        <div className="mail-folders" role="group" aria-label="Folders">
          {FOLDERS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={folder === id} onClick={() => setFolder(id)}>
              {name} <span>{mailInFolder(mails, id, sets).length}</span>
            </button>
          ))}
        </div>
        <div className="mail-tools">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search mail" aria-label="Search mail" />
          <label className="check"><input type="checkbox" checked={only === 'flagged'} onChange={(e) => setOnly(e.target.checked ? 'flagged' : 'all')} /> Only flagged</label>
        </div>
        <MailList key={`${folder}${only}${words}`} mails={shown} openId={openId} folder={folder}
          onOpen={(id) => { setOpenId(id); setInspecting(false); }} />
      </div>
      <div className="mail-main">
        {open
          ? <Reader key={open.event_id} mail={open} sets={sets} inspecting={inspecting} setInspecting={setInspecting} onBack={() => setOpenId(null)} />
          : <Empty>Pick an email to read it.</Empty>}
      </div>
    </div>
  );
}

const NOTHING = { inbox: 'No emails here.', reported: 'Nobody has reported an email yet.', quarantine: 'Quarantine is empty. You can quarantine a sender in Campaigns.' };

function MailList({ mails, openId, folder, onOpen }) {
  const at = mails.findIndex((m) => m.event_id === openId);
  const { visible, more } = usePaged(mails, Math.max(40, at + 10));
  const current = useRef(null);
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }); }, [openId]);
  if (!mails.length) return <div className="mail-list"><Empty>{NOTHING[folder]}</Empty></div>;
  return (
    <div className="mail-list">
      <ul aria-label="Emails">
        {visible.map((m) => (
          <li key={m.event_id}>
            <button type="button" ref={m.event_id === openId ? current : null} aria-current={m.event_id === openId ? 'true' : undefined} onClick={() => onOpen(m.event_id)}>
              <span className="mail-row"><strong>{m.display_name || m.from_address}</strong><time>{formatMoment(m.timestamp)}</time></span>
              <span className="mail-subject">{m.subject || '(no subject)'}</span>
              <span className="mail-row"><span className="mail-to">To {m.to_address}</span><RiskChip verdict={m.verdict} /></span>
            </button>
          </li>
        ))}
      </ul>
      {more}
    </div>
  );
}

function Reader({ mail: m, sets, inspecting, setInspecting, onBack }) {
  const inspection = useResource((api) => api.inspect(m.event_id), [m.event_id]);
  const link = inspection.data?.link_text || inspection.data?.link_url;
  return (
    <article className="reader">
      <header>
        <button type="button" className="link-button mail-back" onClick={onBack}>Back to the list</button>
        <div className="reader-top">
          <h2>{m.subject || '(no subject)'}</h2>
          <RiskChip verdict={m.verdict} risk={m.risk} />
        </div>
        <div className="reader-info">
          <div>
            <p>From <strong>{m.display_name || m.from_address}</strong></p>
            <p className="soft">To {m.to_address}</p>
            <p className="soft">{formatMoment(m.timestamp)}{sets.reported.has(m.event_id) && ', reported by staff'}{sets.quarantined.has(m.event_id) && ', in quarantine'}</p>
          </div>
          <button type="button" className={`button ${inspecting ? '' : 'button-main'}`} data-guide="inspect" onClick={() => setInspecting(!inspecting)}>
            {inspecting ? 'Back to the email' : 'Inspect'}
          </button>
        </div>
      </header>
      {inspecting
        ? <Resource from={inspection} what="the inspection">{(i) => <Inspector mail={m} inspect={i} campaignId={i.campaign_id ?? sets.campaignOf.get(m.event_id)} />}</Resource>
        : (
          <div className="letter">
            <p>{m.body_snippet || 'This email has no text.'}</p>
            {link && <p><span className="fake-link">{inspection.data.link_text || inspection.data.link_url}</span><span className="soft"> Links are switched off here.</span></p>}
          </div>
        )}
    </article>
  );
}
