import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import ProposalList from './ProposalList.jsx';
import ProposalCreate from './ProposalCreate.jsx';
import SubmittedFiles from './SubmittedFiles.jsx';
import Progress from '../Progress.jsx';

/**
 * Single shell for everything that used to sit under the Research sidebar
 * dropdown, mirroring pages/Plans.jsx: one select instead of four nav items,
 * each option rendering the same component its old route did. The standalone
 * routes (/research, /research/files/:type, /progress, /research/create) are
 * untouched so existing links keep resolving.
 *
 * The choice lives in `?view=` so it survives a reload and the back button.
 */
function buildViews({ isFaculty, showFilesLinks }) {
  const views = [];

  // Admin/coordinator/faculty read the submitted-file register; staff and
  // director have no access to it, so they get the proposal list instead.
  views.push(showFilesLinks
    ? {
        key: 'proposals', icon: 'fa-file-lines',
        label: isFaculty ? 'My Proposals' : 'Proposals',
        render: () => <SubmittedFiles type="proposal" />,
      }
    : {
        key: 'proposals', icon: 'fa-file-lines', label: 'Proposals',
        render: () => <ProposalList />,
      });

  if (showFilesLinks) {
    views.push({
      key: 'complete-papers', icon: 'fa-file-circle-check',
      label: isFaculty ? 'My Completed Papers' : 'Complete Papers',
      render: () => <SubmittedFiles type="complete_paper" />,
    });
  }

  views.push({
    key: 'ongoing', icon: 'fa-tasks', label: 'Ongoing',
    render: () => <Progress />,
  });

  if (isFaculty) {
    views.push({
      key: 'new', icon: 'fa-plus-circle', label: 'New Submission',
      render: () => <ProposalCreate />,
    });
  }

  return views;
}

export default function ResearchHub() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isFaculty = user?.role === 'faculty';
  const showFilesLinks = isFaculty || ['admin', 'coordinator'].includes(user?.role);
  const views = buildViews({ isFaculty, showFilesLinks });

  const requested = searchParams.get('view');
  const active = views.find(v => v.key === requested) || views[0];

  return (
    <div className="animate-in">
      <div className="cluster" style={{ gap: 12, padding: '24px 32px 0', alignItems: 'center' }}>
        <span style={{
          fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
        }}>
          <i className={`fas ${active.icon}`} style={{ marginRight: 8 }} />
          Research
        </span>
        <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
          <select
            className="form-select"
            aria-label="Research view"
            value={active.key}
            onChange={e => setSearchParams({ view: e.target.value }, { replace: true })}
          >
            {views.map(v => (
              <option key={v.key} value={v.key}>{v.label}</option>
            ))}
          </select>
        </div>
      </div>

      {active.render()}
    </div>
  );
}
