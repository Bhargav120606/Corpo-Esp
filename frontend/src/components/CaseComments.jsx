import { useState } from 'react';
import { useData, useResource } from '../DataContext.jsx';
import { Resource } from './States.jsx';

export default function CaseComments({ caseId }) {
  const { client, auth, submitters, login, register, logout } = useData();
  const comments = useResource((api) => api.comments(caseId), [caseId]);

  const [body, setBody] = useState('');
  const [postError, setPostError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [authTab, setAuthTab] = useState('login');
  const [username, setUsername] = useState('alton');
  const [password, setPassword] = useState('shield-alton');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState('Investigator');
  const [authError, setAuthError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    try {
      await login(username, password);
    } catch (err) {
      setAuthError(err.message);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setAuthError('');
    try {
      await register(username, displayName, role, password);
      setDisplayName('');
    } catch (err) {
      setAuthError(err.message);
    }
  }

  async function handlePost(e) {
    e.preventDefault();
    if (!body.trim() || !auth.token) return;
    setPostError('');
    setSubmitting(true);
    try {
      await client.addComment(caseId, body, auth.token);
      setBody('');
      comments.retry();
    } catch (err) {
      setPostError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(commentId) {
    if (!auth.token) return;
    setPostError('');
    try {
      await client.deleteComment(caseId, commentId, auth.token);
      comments.retry();
    } catch (err) {
      setPostError(err.message);
    }
  }

  return (
    <div className="comments-wrap">
      {auth.user ? (
        <div className="auth-banner">
          <div>
            <strong>{auth.user.display_name}</strong>
            <span> ({auth.user.role})</span>
            <span className="auth-handle"> @{auth.user.username}</span>
          </div>
          <button type="button" className="link-button" onClick={logout}>Sign out</button>
        </div>
      ) : (
        <div className="auth-box">
          <div className="auth-tabs">
            <button
              type="button"
              className="chip"
              aria-pressed={authTab === 'login'}
              onClick={() => { setAuthTab('login'); setAuthError(''); }}
            >
              Sign in as submitter
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={authTab === 'register'}
              onClick={() => { setAuthTab('register'); setAuthError(''); setUsername(''); setPassword(''); }}
            >
              Create new submitter
            </button>
          </div>

          {authTab === 'login' ? (
            <form className="auth-form" onSubmit={handleLogin}>
              <label>
                Submitter
                <select
                  value={username}
                  onChange={(e) => {
                    const selected = e.target.value;
                    setUsername(selected);
                    setPassword(`shield-${selected}`);
                  }}
                >
                  {(submitters.length ? submitters : [{ username: 'alton', display_name: 'Alton', role: 'Lead Forensic Analyst' }]).map((s) => (
                    <option key={s.username} value={s.username}>
                      {s.display_name} ({s.role})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="button">Sign in</button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={handleRegister}>
              <label>
                Username
                <input
                  type="text"
                  placeholder="e.g. pam"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </label>
              <label>
                Display name
                <input
                  type="text"
                  placeholder="Pam Beesly"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </label>
              <label>
                Role
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  placeholder="Min 4 chars"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="button">Create & sign in</button>
            </form>
          )}
          {authError && <p className="text-bad">{authError}</p>}
        </div>
      )}

      {auth.user && (
        <form className="comment-form" onSubmit={handlePost}>
          <label htmlFor={`comment-${caseId}`}>Add forensic note as {auth.user.display_name}</label>
          <textarea
            id={`comment-${caseId}`}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Record review findings, follow-up actions, or escalation notes..."
            required
          />
          <div className="comment-actions">
            <button type="submit" className="button" disabled={submitting}>
              {submitting ? 'Posting...' : 'Post comment'}
            </button>
            {postError && <span className="text-bad">{postError}</span>}
          </div>
        </form>
      )}

      <Resource from={comments} what="comments">
        {(list) => (
          list.length ? (
            <ul className="comment-list">
              {list.map((c) => (
                <li key={c.comment_id} className="comment-item">
                  <div className="comment-meta">
                    <strong>{c.author_name}</strong>
                    <span>{c.author_role}</span>
                    <span>@{c.author_username}</span>
                    <time dateTime={c.created_at}>{new Date(c.created_at).toLocaleString()}</time>
                    {auth.user?.username === c.author_username && (
                      <button type="button" className="link-button" onClick={() => handleDelete(c.comment_id)}>
                        Delete
                      </button>
                    )}
                  </div>
                  <p>{c.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="comment-empty">No investigator comments yet. Sign in above to add one.</p>
          )
        )}
      </Resource>
    </div>
  );
}
