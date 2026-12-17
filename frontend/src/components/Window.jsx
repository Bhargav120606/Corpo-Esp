/** A panel drawn as an old desktop window. `file` is the title-bar text, `title` the heading. */
export default function Window({ file, title, actions, className = '', children }) {
  return (
    <section className={`window ${className}`} aria-label={title ?? file}>
      <div className="window-bar">
        <span className="window-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="window-file">{file}</span>
      </div>
      <div className="window-body">
        {(title || actions) && (
          <div className="window-head">
            {title && <h2>{title}</h2>}
            {actions}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
