import { AppIcon } from '../AppIcon.jsx';

/** What Thor shows for a pasted link: OFFICIAL with the rules it passed, or a FORBIDDEN block page. */
export default function ThorLinkPage({ result, onHome, onReport }) {
  if (!result) return null;
  const { official, rules, failed, host, input } = result;
  return (
    <section className={`thor-page ${official ? 'is-official' : 'is-forbidden'}`} aria-live="polite">
      <header className="thor-page-head">
        <AppIcon id={official ? 'security' : 'spam'} size={44} />
        <div>
          <p className="thor-page-code">{official ? '200 · OFFICIAL LINK' : '403 · FORBIDDEN LINK'}</p>
          <h2>{official ? 'This link is official.' : 'Thor blocked this link.'}</h2>
        </div>
      </header>

      <p className="thor-page-address"><Address input={input} host={host} /></p>

      <p className="thor-page-lead">
        {official
          ? 'It passed every rule of the office link protocol. It is safe to open.'
          : `It broke ${failed.length} of ${rules.length} rules of the office link protocol. Do not open it, and never type a password or bank details on it.`}
      </p>

      <ol className="thor-rules">
        {[...failed, ...rules.filter((r) => r.ok)].map((r) => (
          <li key={r.id} className={r.ok ? 'ok' : 'bad'}>
            <span className="thor-rule-mark" aria-label={r.ok ? 'Passed' : 'Failed'}>{r.ok ? '✓' : '✗'}</span>
            <span><strong>{r.name}</strong>{r.why}</span>
          </li>
        ))}
      </ol>

      <div className="thor-page-actions">
        <button type="button" className="button" onClick={onHome}>{official ? 'Back to Thor' : 'Back to safety'}</button>
        {!official && <button type="button" className="button button-main" onClick={onReport}>Report it in Mail</button>}
      </div>
    </section>
  );
}

/** The pasted text with the site that really owns it marked, since that is what decides. */
function Address({ input, host }) {
  const at = host ? input.toLowerCase().lastIndexOf(host) : -1;
  if (at < 0) return input;
  return <>{input.slice(0, at)}<mark>{host}</mark>{input.slice(at + host.length)}</>;
}
