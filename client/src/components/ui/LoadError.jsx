/**
 * Shown when a screen or panel could not load its data. Unlike a bare error
 * alert it tells the user what to do next and lets them retry in place.
 *
 *   {error && <LoadError message={error} onRetry={refetch} />}
 *
 * Without onRetry the button reloads the page. `compact` suits panels and
 * cards inside a larger page.
 */
export default function LoadError({ message, onRetry, compact = false, style }) {
  const retry = onRetry || (() => window.location.reload());

  return (
    <div className={`alert alert--danger load-error${compact ? ' load-error--compact' : ''}`} role="alert" style={style}>
      <i className="fas fa-circle-exclamation load-error__icon" aria-hidden="true" />
      <div className="load-error__body">
        <strong className="load-error__title">Couldn't load this information</strong>
        <span className="load-error__message">
          {message || 'Something went wrong.'} Check your connection, then try again.
        </span>
      </div>
      <button type="button" className="btn btn--ghost btn--sm load-error__retry" onClick={retry}>
        <i className="fas fa-rotate-right" /> Try Again
      </button>
    </div>
  );
}
