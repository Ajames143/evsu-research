import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import ResearchList      from './ResearchList.jsx';
import QuickProposalForm from './QuickProposalForm.jsx';
import OngoingResearch   from './OngoingResearch.jsx';

/**
 * Shell for Research views. Navigation between sub-sections comes from the
 * sidebar dropdown (via ?view=), so no in-page selector is rendered.
 *
 * Views:
 *   proposals       – ResearchList (type="proposal")
 *   complete-papers – ResearchList (type="complete_paper")  [faculty/admin/coordinator]
 *   ongoing         – OngoingResearch pipeline board        [all roles]
 *   new             – QuickProposalForm (proposal)          [faculty only]
 *   new-paper       – QuickProposalForm (complete_paper)    [faculty only]
 */
export default function ResearchHub() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const isFaculty   = user?.role === 'faculty';
  const canSeeFiles = isFaculty || ['admin', 'coordinator'].includes(user?.role);

  const view = searchParams.get('view') || 'proposals';

  if (view === 'complete-papers' && canSeeFiles) {
    return <ResearchList type="complete_paper" />;
  }
  if (view === 'ongoing') {
    return <OngoingResearch />;
  }
  if (view === 'new' && isFaculty) {
    return <QuickProposalForm type="proposal" />;
  }
  if (view === 'new-paper' && isFaculty) {
    return <QuickProposalForm type="complete_paper" />;
  }

  // default: proposals
  return <ResearchList type="proposal" />;
}
