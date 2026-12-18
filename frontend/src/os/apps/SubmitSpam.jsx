import { useEffect, useMemo, useState } from 'react';
import { Empty, Resource } from '../../components/States.jsx';
import { useResource } from '../../DataContext.jsx';
import { loadUserSpam, onUserSpamChange, saveUserSpam } from '../mailReadStore.js';
import { useOs } from '../OsContext.js';
import { loadReports } from '../reportStore.js';
import { recordStat } from '../../story/campaignStats.js';
import { analyzeMail, pickFive } from './Mail.jsx';

export default function SubmitSpam() {
  const mails = useResource((api) => api.mail());
  return (
    <Resource from={mails} what="emails">
      {(list) => (list.length
        ? <SubmitSpamForm mails={pickFive(list)} />
        : <div className="app-pad"><Empty>No emails available.</Empty></div>)}
    </Resource>
  );
}

function SubmitSpamForm({ mails }) {
  const os = useOs();
  const [spamMap, setSpamMap] = useState(loadUserSpam);
  const [reports] = useState(loadReports);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => onUserSpamChange(() => setSpamMap(loadUserSpam())), []);

  const actualSpamIds = useMemo(
    () => new Set(mails.filter((m) => analyzeMail(m).isSpam).map((m) => m.event_id)),
    [mails],
  );

  const markedMails = useMemo(
    () => mails.filter((m) => Boolean(spamMap[m.event_id] || reports[m.event_id])),
    [mails, spamMap, reports],
  );

  const removeFromSpam = (eventId) => {
    setSubmitted(false);
    const next = { ...loadUserSpam(), [eventId]: false };
    saveUserSpam(next);
    setSpamMap(next);
  };

  const handleSubmit = () => {
    setSubmitted(true);
    const caught = markedMails.filter((m) => actualSpamIds.has(m.event_id)).length;
    recordStat({ mail: { caught, scams: actualSpamIds.size, wrong: markedMails.length - caught } }); // for the score card at the end
    window.dispatchEvent(new Event('shield-spam-submitted'));
  };

  const result = useMemo(() => {
    if (!submitted) return null;
    const truePositives = markedMails.filter((m) => actualSpamIds.has(m.event_id)).length;
    const falsePositives = markedMails.filter((m) => !actualSpamIds.has(m.event_id)).length;
    return {
      correct: truePositives,
      total: actualSpamIds.size,
      submittedCount: markedMails.length,
      falsePositives,
    };
  }, [submitted, markedMails, actualSpamIds]);

  return (
    <div style={{ padding: 18, display: 'grid', gap: 14, background: '#faf5e6', minHeight: '100%', color: '#181825' }}>
      <div>
        <h2 style={{ margin: '0 0 6px' }}>Submit Spam</h2>
        <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
          Emails you marked as <strong>Spam</strong> (or <strong>Suspect</strong>) in the Mail app appear here. Click <strong>Submit Spam</strong> to check your score.
        </p>
      </div>

      {markedMails.length === 0 ? (
        <div style={{ padding: 16, border: '2px solid #181825', background: '#ffffff', display: 'grid', gap: 10 }}>
          <p style={{ margin: 0, fontSize: 14 }}>
            No emails marked as spam yet. Open <strong>Mail</strong> and click <strong>Mark Spam</strong> on suspicious emails first.
          </p>
          <div>
            <button type="button" className="button button-main" onClick={() => os?.open?.('mail')}>
              Open Mail
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {markedMails.map((m) => {
            const isSpam = actualSpamIds.has(m.event_id);
            return (
              <div
                key={m.event_id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: 10,
                  border: '2px solid #181825',
                  background: '#ffffff',
                }}
              >
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'block', fontSize: 14 }}>{m.subject || '(no subject)'}</strong>
                  <span style={{ display: 'block', fontSize: 12.5, color: '#475569' }}>
                    From: {m.display_name || m.from_address} &lt;{m.from_address}&gt;
                  </span>
                </span>
                {submitted ? (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      border: '1px solid #181825',
                      background: isSpam ? '#dcfce7' : '#fee2e2',
                      color: isSpam ? '#166534' : '#991b1b',
                    }}
                  >
                    {isSpam ? 'Correct (Spam)' : 'False Positive (Not Spam)'}
                  </span>
                ) : (
                  <button type="button" className="button" onClick={() => removeFromSpam(m.event_id)}>
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="button button-main"
          disabled={markedMails.length === 0}
          onClick={handleSubmit}
        >
          Submit Spam
        </button>
        {submitted && (
          <button type="button" className="button" onClick={() => setSubmitted(false)}>
            Reset Result
          </button>
        )}
      </div>

      {result && (
        <div
          role="status"
          style={{
            padding: 14,
            border: '2px solid #181825',
            boxShadow: '3px 3px 0 #181825',
            background: result.correct === result.total && result.falsePositives === 0 ? '#dcfce7' : '#fefce8',
          }}
        >
          <strong style={{ display: 'block', fontSize: 16, marginBottom: 4 }}>
            You got {result.correct} out of {result.total} correct!
          </strong>
          <p style={{ margin: 0, fontSize: 13.5, color: '#334155' }}>
            Submitted: {result.submittedCount}
            {result.falsePositives > 0 ? ` | False positives: ${result.falsePositives}` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
