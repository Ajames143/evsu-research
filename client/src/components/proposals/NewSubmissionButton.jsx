import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useOpenCalls } from '../../hooks/useOpenCalls.js';

/**
 * The one way into the submission form.
 *
 * Only faculty can file an entry (the /research/create route is faculty-only),
 * and only while the RMEC has a call running — so with nothing open this
 * renders a disabled button that says why, instead of a link into a form that
 * refuses to open.
 *
 * Props:
 *   className – button classes, so each caller keeps its own size/emphasis
 *   label     – button text
 *   style     – optional inline style passthrough
 */
export default function NewSubmissionButton({
  className = 'btn btn--primary',
  label = 'New Submission',
  style,
}) {
  const { user } = useAuth();
  const { hasOpenCall, loading } = useOpenCalls();

  if (user?.role !== 'faculty') return null;

  if (!loading && !hasOpenCall) {
    return (
      <button
        type="button"
        className={className}
        style={style}
        disabled
        title="Submissions open only while the RMEC has a call running."
      >
        <i className="fas fa-lock" /> No Open Call
      </button>
    );
  }

  return (
    <Link to="/research/create" className={className} style={style}>
      <i className="fas fa-plus" /> {label}
    </Link>
  );
}
