/**
 * Analytics section wrapper, shared by the dashboard and the list pages'
 * analytics panels. Every panel is a flex column filling its grid row, so two
 * panels sitting side by side end level with each other however much content
 * they hold — ragged card bottoms were the main source of visual noise.
 */
export function Panel({ title, hint, action, children }) {
  return (
    <div className="card panel">
      <div className="panel__head">
        <div>
          <h3 className="card__title">{title}</h3>
          {hint ? <p className="panel__hint">{hint}</p> : null}
        </div>
        {action}
      </div>
      <div className="panel__body">{children}</div>
    </div>
  );
}

export function EmptyNote({ icon = 'fa-circle-info', children }) {
  return (
    <p className="panel__empty">
      <i className={`fas ${icon}`} aria-hidden="true" />
      {children}
    </p>
  );
}

export default Panel;
