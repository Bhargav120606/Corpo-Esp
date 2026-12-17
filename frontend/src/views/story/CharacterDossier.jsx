import { useState } from 'react';
import Avatar from '../../components/Avatar.jsx';
import { Empty, Resource } from '../../components/States.jsx';
import { useData, useResource } from '../../DataContext.jsx';
import { getEmployeeBadge } from '../../demo/suspects.js';
import StoryShell from '../../story/StoryShell.jsx';
import '../../styles/papercut.css';

const QUICK_CAST = [
  { id: 'E002', name: 'Dwight' },
  { id: 'E003', name: 'Jim' },
  { id: 'E004', name: 'Phyllis' },
  { id: 'E007', name: 'Ryan' },
  { id: 'E009', name: 'Oscar' },
  { id: 'E010', name: 'Angela' },
  { id: 'E016', name: 'Pam' },
  { id: 'E017', name: 'Kelly' },
  { id: 'E021', name: 'Toby' },
  { id: 'E025', name: 'Darryl' },
];

const dossierHref = (empId, caseId) =>
  `#/character/${encodeURIComponent(empId)}${caseId ? `/${encodeURIComponent(caseId)}` : ''}`;

function peerLinkId(label) {
  const m = String(label || '').match(/\((E\d{3})\)/);
  return m ? m[1] : null;
}

/**
 * In-depth Character Dossier view: psychology, workplace mission, traits, allies/rivals,
 * prioritized activity logs, and overheard agent-to-agent conversations.
 */
export default function CharacterDossier({ route }) {
  const employeeId = route.id || 'E007';
  const caseId = route.sub || 'CASE-001';
  const { client } = useData();
  const profileRes = useResource(
    (api) => api.agentProfile(employeeId, caseId),
    [employeeId, caseId],
  );
  const [liveConvos, setLiveConvos] = useState(null);
  const [chatterBusy, setChatterBusy] = useState(false);
  const [chatterErr, setChatterErr] = useState('');

  async function triggerChatter(useLlm) {
    if (!client || chatterBusy) return;
    setChatterBusy(true);
    setChatterErr('');
    try {
      const peerSpeaker = employeeId === 'E002' ? 'E003' : 'E002';
      const out = await client.converseAgents({
        case_id: caseId,
        speaker_id: peerSpeaker,
        listener_id: employeeId,
        topic: caseId === 'CASE-MYSTERY' ? 'midnight pricing export and unregistered USB' : 'Scranton bid files and office security',
        use_llm: Boolean(useLlm),
      });
      if (Array.isArray(out?.turns) && out.turns.length) {
        setLiveConvos((prev) => {
          const base = prev ?? profileRes.data?.conversations ?? [];
          return [...base, ...out.turns].slice(-20);
        });
      }
    } catch (err) {
      setChatterErr(err?.message || 'Could not trigger office chatter right now.');
    } finally {
      setChatterBusy(false);
    }
  }

  return (
    <StoryShell caseId={caseId} title={`Dossier: ${employeeId}`}>
      <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '20px 18px 40px' }}>
        <nav aria-label="Quick cast switcher" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px', alignItems: 'center' }}>
          <a className="button" href={`#/interview/${encodeURIComponent(caseId)}/${encodeURIComponent(employeeId)}`}>
            ← Question at Door
          </a>
          <a className="button" href={`#/interview/${encodeURIComponent(caseId)}`}>
            Lineup
          </a>
          <a className="button" href="#/office">
            Office
          </a>
          <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {QUICK_CAST.map((c) => (
              <a
                key={c.id}
                href={dossierHref(c.id, caseId)}
                className={`button ${c.id === employeeId ? 'button-main' : ''}`}
                style={{ padding: '4px 9px', fontSize: '12px' }}
              >
                {c.name}
              </a>
            ))}
          </span>
        </nav>

        <Resource from={profileRes} what={`dossier for ${employeeId}`}>
          {(p) => {
            if (!p) return <Empty>Employee profile unavailable.</Empty>;
            const badge = getEmployeeBadge(p.employee_id, p);
            const conversations = liveConvos ?? p.conversations ?? [];
            const resigned = String(p.status || '').toLowerCase() === 'resigned';

            return (
              <div style={{ display: 'grid', gap: '16px' }}>
                <section style={{ background: '#fffaf0', border: '3px solid #1b1e2e', boxShadow: '6px 6px 0 #1b1e2e', padding: '18px', display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: '18px', alignItems: 'center' }}>
                  <div style={{ border: '2px solid #1b1e2e', background: '#f7efd9', padding: '8px' }}>
                    <Avatar id={p.employee_id} mood={p.mood} size={136} detailed />
                  </div>
                  <div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ background: '#1b1e2e', color: '#ffd24d', padding: '2px 8px', fontSize: '12px', fontWeight: 700 }}>
                        {p.employee_id}
                      </span>
                      <span style={{ background: resigned ? '#b82538' : '#2d7a4f', color: '#fff', padding: '2px 8px', fontSize: '12px', fontWeight: 700 }}>
                        {resigned ? `RESIGNED ${p.resignation_date || ''}` : 'ACTIVE'}
                      </span>
                      <span className={`mood mood-${p.mood || 'calm'}`}>Mood: {p.mood || 'calm'}</span>
                    </div>
                    <h2 style={{ margin: '8px 0 4px', fontSize: '26px', color: '#1b1e2e' }}>{badge.name}</h2>
                    <p style={{ margin: 0, fontWeight: 600, color: '#39405e' }}>
                      {p.role} · {p.department} · Desk {p.device_id || 'N/A'}
                    </p>
                    <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#545b78' }}>
                      Work: {p.company_email} | Personal: {p.personal_email || 'None on file'}
                    </p>
                  </div>
                  <div style={{ minWidth: '170px', background: '#f3ebd3', border: '2px solid #1b1e2e', padding: '12px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#39405e', textTransform: 'uppercase' }}>Interrogation Pressure</div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#1b1e2e', margin: '4px 0' }}>{p.pressure ?? 0}/100</div>
                    <div style={{ height: '10px', background: '#d7cdb2', border: '1px solid #1b1e2e' }}>
                      <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, p.pressure || 0))}%`, background: (p.pressure || 0) >= 50 ? '#d93848' : '#3a75d4' }} />
                    </div>
                    <div style={{ fontSize: '12px', marginTop: '6px', color: '#545b78' }}>
                      Turns seen: {p.turns_seen ?? 0} · Logged events: {p.event_count ?? (p.events?.length || 0)}
                    </div>
                  </div>
                </section>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                  <section style={{ background: '#fffaf0', border: '3px solid #1b1e2e', boxShadow: '5px 5px 0 #1b1e2e', padding: '16px' }}>
                    <h3 style={{ margin: '0 0 10px', borderBottom: '2px solid #e3d7b9', paddingBottom: '6px' }}>Persona & Workplace Mission</h3>
                    <p style={{ margin: '0 0 8px' }}><strong>Bio:</strong> {p.bio}</p>
                    <p style={{ margin: '0 0 8px' }}><strong>Typical Day:</strong> {p.typical_day}</p>
                    <p style={{ margin: '0 0 8px' }}><strong>Workplace Mission:</strong> {p.mission}</p>
                    <p style={{ margin: '0 0 8px' }}><strong>Speaking Style:</strong> {p.speaking_style}</p>
                    <p style={{ margin: 0 }}><strong>Office Quirk:</strong> {p.office_quirk}</p>
                  </section>

                  <section style={{ background: '#fffaf0', border: '3px solid #1b1e2e', boxShadow: '5px 5px 0 #1b1e2e', padding: '16px' }}>
                    <h3 style={{ margin: '0 0 10px', borderBottom: '2px solid #e3d7b9', paddingBottom: '6px' }}>Traits, Network & Mindset</h3>
                    <div style={{ marginBottom: '10px' }}>
                      <strong style={{ display: 'block', marginBottom: '6px' }}>Personality Traits:</strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {(p.traits || []).map((t) => (
                          <span key={t} style={{ background: '#e8effc', border: '1.5px solid #2b4d91', padding: '2px 8px', fontSize: '12px', fontWeight: 700 }}>{t}</span>
                        ))}
                      </div>
                    </div>
                    <div style={{ marginBottom: '10px' }}>
                      <strong style={{ display: 'block', marginBottom: '6px' }}>Allies:</strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {(p.allies || []).map((a) => {
                          const target = peerLinkId(a);
                          return target ? (
                            <a key={a} href={dossierHref(target, caseId)} style={{ background: '#e6f7ed', border: '1.5px solid #24784a', padding: '2px 8px', fontSize: '12px', fontWeight: 600, color: '#14492b', textDecoration: 'none' }}>{a}</a>
                          ) : (
                            <span key={a} style={{ background: '#e6f7ed', border: '1.5px solid #24784a', padding: '2px 8px', fontSize: '12px' }}>{a}</span>
                          );
                        })}
                      </div>
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                      <strong style={{ display: 'block', marginBottom: '6px' }}>Rivals:</strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {(p.rivals || []).map((r) => {
                          const target = peerLinkId(r);
                          return target ? (
                            <a key={r} href={dossierHref(target, caseId)} style={{ background: '#fde9eb', border: '1.5px solid #a92b3a', padding: '2px 8px', fontSize: '12px', fontWeight: 600, color: '#6b121c', textDecoration: 'none' }}>{r}</a>
                          ) : (
                            <span key={r} style={{ background: '#fde9eb', border: '1.5px solid #a92b3a', padding: '2px 8px', fontSize: '12px' }}>{r}</span>
                          );
                        })}
                      </div>
                    </div>
                    <div style={{ background: '#f7efd9', border: '2px dashed #8a7852', padding: '10px', fontStyle: 'italic' }}>
                      <strong>Confessional Thought:</strong> &ldquo;{p.thought}&rdquo;
                    </div>
                  </section>
                </div>

                <section style={{ background: '#fffaf0', border: '3px solid #1b1e2e', boxShadow: '5px 5px 0 #1b1e2e', padding: '16px' }}>
                  <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', borderBottom: '2px solid #e3d7b9', paddingBottom: '8px' }}>
                    <div>
                      <h3 style={{ margin: 0 }}>Overheard Agent-to-Agent Conversations</h3>
                      <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#545b78' }}>
                        Autonomous coworker dialogue inside Scranton (rumors & observations without spoiling secrets).
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" className="button" disabled={chatterBusy} onClick={() => triggerChatter(false)}>
                        {chatterBusy ? 'Talking...' : 'Trigger Office Talk'}
                      </button>
                      <button type="button" className="button button-main" disabled={chatterBusy} onClick={() => triggerChatter(true)}>
                        {chatterBusy ? 'Generating...' : 'Live AI Peer Talk'}
                      </button>
                    </div>
                  </header>
                  {chatterErr && <p style={{ color: '#b82538', margin: '0 0 8px' }}>{chatterErr}</p>}
                  {!conversations.length ? (
                    <p style={{ margin: 0, color: '#545b78' }}>No overheard conversations recorded yet. Trigger Office Talk above.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '8px' }}>
                      {conversations.map((c, idx) => (
                        <li key={idx} style={{ background: '#f7f2e4', border: '1.5px solid #c9bc9a', padding: '10px 12px', display: 'grid', gap: '4px' }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '12px' }}>
                            <strong>{c.speaker_name}</strong>
                            <span>to</span>
                            <strong>{c.listener_name}</strong>
                            <span style={{ color: '#545b78' }}>({c.topic})</span>
                            <span className={`mood mood-${c.mood || 'calm'}`}>{c.mood}</span>
                            <span style={{ marginLeft: 'auto', background: '#e2e5ef', padding: '1px 6px', fontSize: '11px', fontWeight: 700 }}>{c.source}</span>
                          </div>
                          <p style={{ margin: 0 }}>{c.line}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                  <section style={{ background: '#fffaf0', border: '3px solid #1b1e2e', boxShadow: '5px 5px 0 #1b1e2e', padding: '16px' }}>
                    <h3 style={{ margin: '0 0 10px', borderBottom: '2px solid #e3d7b9', paddingBottom: '6px' }}>Rumors & Office Notes</h3>
                    {(p.heard_rumors || []).length ? (
                      <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px' }}>
                        {p.heard_rumors.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    ) : (
                      <p style={{ margin: 0, color: '#545b78' }}>No branch rumors logged yet.</p>
                    )}
                  </section>

                  <section style={{ background: '#fffaf0', border: '3px solid #1b1e2e', boxShadow: '5px 5px 0 #1b1e2e', padding: '16px' }}>
                    <h3 style={{ margin: '0 0 10px', borderBottom: '2px solid #e3d7b9', paddingBottom: '6px' }}>
                      Top Prioritized Activity Logs ({p.events?.length || 0})
                    </h3>
                    {(p.events || []).length ? (
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px', maxHeight: '260px', overflowY: 'auto' }}>
                        {p.events.map((ev, idx) => (
                          <li key={ev.event_id || idx} style={{ borderBottom: '1px solid #eadfc2', paddingBottom: '6px', fontSize: '13px' }}>
                            <div style={{ fontWeight: 700, color: '#2b4d91' }}>{ev.date} {ev.time} · [{ev.source}]</div>
                            <div>{ev.description}</div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p style={{ margin: 0, color: '#545b78' }}>No high-priority events recorded.</p>
                    )}
                  </section>
                </div>
              </div>
            );
          }}
        </Resource>
      </div>
    </StoryShell>
  );
}
