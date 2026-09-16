import { lazy, Suspense, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import OrgUnitManager from '../../components/config/OrgUnitManager.jsx';
import FormInstructionsEditor from '../../components/config/FormInstructionsEditor.jsx';
import ReportingPeriodsManager from '../../components/config/ReportingPeriodsManager.jsx';
import MonitoringThresholdsEditor from '../../components/config/MonitoringThresholdsEditor.jsx';
import RubricEditor from '../../components/reviews/RubricEditor.jsx';
import { FEATURES } from '../../config/features.js';

/**
 * System Configuration — the admin's single home for everything the system
 * offers as a choice: campuses, schools, accounts, proposal categories, the
 * submission forms' option catalogues and instructions, and the review
 * rubrics.
 *
 * The reference-data screens that already existed (User Management, Form
 * Options, Categories, Review Rubrics) are mounted here as tabs rather than
 * reimplemented — they keep their own routes too, so existing links and
 * bookmarks still work. Only Campuses and Schools are new (migration 069).
 *
 * The section is picked from one dropdown rather than a tab strip, matching
 * the Plans / Research / Compliance hubs. It lives in `?tab=` so the Sidebar
 * can deep-link straight to a section and a reload keeps its place.
 */
const UserManagement = lazy(() => import('../users/UserManagement.jsx'));
const FormOptions    = lazy(() => import('../FormOptions.jsx'));
const Categories     = lazy(() => import('../Categories.jsx'));

const TABS = [
  { key: 'campuses',     label: 'Campuses',     icon: 'fa-building-columns' },
  { key: 'schools',      label: 'Schools',      icon: 'fa-school' },
  { key: 'programs',     label: 'Programs',     icon: 'fa-graduation-cap' },
  { key: 'periods',      label: 'Reporting Periods', icon: 'fa-calendar-days' },
  { key: 'monitoring',   label: 'Monitoring Rules',  icon: 'fa-triangle-exclamation' },
  { key: 'users',        label: 'Users',        icon: 'fa-users-cog' },
  { key: 'categories',   label: 'Categories',   icon: 'fa-tags' },
  { key: 'forms',        label: 'Form Options', icon: 'fa-list-check' },
  { key: 'instructions', label: 'Form Instructions', icon: 'fa-file-lines' },
  { key: 'rubrics',      label: 'Review Rubrics',    icon: 'fa-clipboard-check', hidden: !FEATURES.evaluatorScoring },
].filter(t => !t.hidden);

const DEFAULT_TAB = 'campuses';

/** Card shell for the sections that are not a whole embedded page. */
function Panel({ children }) {
  return <div className="card" style={{ padding: 'var(--space-6)' }}>{children}</div>;
}

/**
 * An existing page rendered inside a tab. The wrapper cancels the nested
 * `.content` padding so the embedded page lines up with this page's own
 * gutters instead of being indented twice.
 */
function EmbeddedPage({ children }) {
  return (
    <div className="sysconfig__embed">
      <Suspense fallback={(
        <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      )}>
        {children}
      </Suspense>
    </div>
  );
}

export default function SystemConfiguration() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const activeTab = TABS.some(t => t.key === requested) ? requested : DEFAULT_TAB;
  const activeIcon = TABS.find(t => t.key === activeTab).icon;

  useEffect(() => { document.title = 'System Configuration | EVSU RMEIMS'; }, []);

  // `replace` so tab switching does not fill the browser's back stack.
  const selectTab = (key) => setSearchParams({ tab: key }, { replace: true });

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">System Configuration</h1>
          <p className="content__subtitle">
            Maintain the lists, accounts and forms the rest of the system draws from.
          </p>
        </div>
      </div>

      <div className="cluster" style={{ gap: 12, marginBottom: 'var(--space-5)', alignItems: 'center' }}>
        <span style={{
          fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
        }}>
          <i className={`fas ${activeIcon}`} style={{ marginRight: 8 }} />
          Section
        </span>
        <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
          <select
            className="form-select"
            aria-label="System Configuration section"
            value={activeTab}
            onChange={e => selectTab(e.target.value)}
          >
            {TABS.map(tab => (
              <option key={tab.key} value={tab.key}>{tab.label}</option>
            ))}
          </select>
        </div>
      </div>

      {activeTab === 'campuses' && <OrgUnitManager kind="campus" />}
      {activeTab === 'schools'  && <OrgUnitManager kind="school" />}
      {activeTab === 'programs' && <OrgUnitManager kind="program" />}
      {activeTab === 'periods'  && <ReportingPeriodsManager />}
      {activeTab === 'monitoring' && <MonitoringThresholdsEditor />}

      {activeTab === 'users'      && <EmbeddedPage><UserManagement /></EmbeddedPage>}
      {activeTab === 'categories' && <EmbeddedPage><Categories /></EmbeddedPage>}
      {activeTab === 'forms'      && <EmbeddedPage><FormOptions /></EmbeddedPage>}

      {activeTab === 'instructions' && (
        <Panel>
          <h2 className="card__title" style={{ marginTop: 0 }}>Form Instructions</h2>
          <FormInstructionsEditor />
        </Panel>
      )}

      {activeTab === 'rubrics' && (
        <Panel>
          <h2 className="card__title" style={{ marginTop: 0, marginBottom: 'var(--space-4)' }}>Review Rubrics</h2>
          <RubricEditor />
        </Panel>
      )}
    </div>
  );
}
