import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { canFileResearch } from '../../utils/researchFiling.js';

/** Drafts can be started at any time; formal submission follows an open call. */
export default function NewSubmissionButton({ className = 'btn btn--primary', style }) {
  const { user } = useAuth();
  if (!canFileResearch(user)) return null;
  return <Link to="/research/hub?view=add" className={className} style={style}>
    <i className="fas fa-plus" aria-hidden="true" /> Add Research
  </Link>;
}
