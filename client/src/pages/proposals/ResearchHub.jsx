import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { canFileResearch } from '../../utils/researchFiling.js';
import ResearchList      from './ResearchList.jsx';
import ProposalCreate    from './ProposalCreate.jsx';
import OngoingResearch   from './OngoingResearch.jsx';
import QuickProposalForm from './QuickProposalForm.jsx';
import './ResearchHub.css';

const RESEARCH_FORMS = [
  { view: 'new', label: 'Proposal (Research Hearing)', color: 'maroon' },
  { view: 'new-paper', label: 'Complete Paper (In-House Review)', color: 'blue' },
  { view: 'summary', label: 'Short Form', color: 'gold' },
];

export default function ResearchHub() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const isFaculty   = user?.role === 'faculty';
  const canFile     = canFileResearch(user);
  const canSeeFiles = isFaculty || ['admin', 'coordinator'].includes(user?.role);

  const view = searchParams.get('view') || 'proposals';

  if (view === 'complete-papers' && canSeeFiles) {
    return <ResearchList type="complete_paper" />;
  }
  if (view === 'ongoing') {
    return <OngoingResearch />;
  }
  if (view === 'add' && canFile) {
    return (
      <div className="content animate-in">
        <div className="content__header">
          <div>
            <h1 className="content__title">Add Research</h1>
            <p className="content__subtitle">Choose a form to start a draft.</p>
          </div>
        </div>
        <div className="stack stack--tight research-form-choices">
          {RESEARCH_FORMS.map(({ view: formView, label, color }) => (
            <Link
              key={formView}
              to={`/research/hub?view=${formView}`}
              className="btn btn--lg research-form-choice"
              data-color={color}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
    );
  }
  if (view === 'summary' && canFile) {
    return <QuickProposalForm />;
  }
  if (view === 'new' && canFile) {
    return <ProposalCreate key="proposal" draftType="proposal" />;
  }
  if (view === 'new-paper' && canFile) {
    return <ProposalCreate key="complete_paper" draftType="complete_paper" />;
  }

  // default: proposals
  return <ResearchList type="proposal" />;
}
