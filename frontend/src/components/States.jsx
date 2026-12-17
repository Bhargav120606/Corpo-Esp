export const Loading = ({ what = 'data' }) => (
  <p className="state" role="status">Loading {what}<span className="cursor" aria-hidden="true" /></p>
);

export const ErrorBox = ({ what = 'this panel', error, retry }) => (
  <div className="state state-error" role="alert">
    <p><strong>Could not load {what}.</strong> {error?.message}</p>
    {retry && <button type="button" className="button" onClick={retry}>Try again</button>}
  </div>
);

export const Empty = ({ children }) => <p className="state">{children}</p>;

/** Shows the right state for a useResource() result, or the children once data is ready. */
export function Resource({ from, what, children }) {
  if (from.status === 'loading') return <Loading what={what} />;
  if (from.status === 'error') return <ErrorBox what={what} error={from.error} retry={from.retry} />;
  return children(from.data);
}
