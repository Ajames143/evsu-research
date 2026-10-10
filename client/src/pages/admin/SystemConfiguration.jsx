import { lazy, Suspense, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import OrgUnitManager from '../../components/config/OrgUnitManager.jsx';
import FormInstructionsEditor from '../../components/config/FormInstructionsEditor.jsx';
import ReportingPeriodsManager from '../../components/config/ReportingPeriodsManager.jsx';
import MonitoringThresholdsEditor from '../../components/config/MonitoringThresholdsEditor.jsx';
import RubricEditor from '../../components/reviews/RubricEditor.jsx';
import { FEATURES } from '../../config/features.js';

/**
 * Shell for System Configuration. Navigation between sections comes from the
 * sidebar dropdown (via ?tab=), so no in-page selector is rendered. Standalone
 * routes (/users, /categories, /form-options) still resolve.
 */
const UserManagement = lazy(() => import('../users/UserManagement.jsx'));
const FormOptions    = lazy(() => import('../FormOptions.jsx'));
const Categories     = lazy(() => import('../Categories.jsx'));

const TABS = [
  { key: 'campuses',     icon: 'fa-building-columns' },
  { key: 'schools',      icon: 'fa-school' },
  { key: 'programs',     icon: 'fa-graduation-cap' },
  { key: 'periods',      icon: 'fa-calendar-days' },
  { key: 'monitoring',   icon: 'fa-triangle-exclamation' },
  { key: 'users',        icon: 'fa-users-cog' },
  { key: 'categories',   icon: 'fa-tags' },
  { key: 'forms',        icon: 'fa-list-check' },
  { key: 'instructions', icon: 'fa-file-lines' },
  { key: 'rubrics',      icon: 'fa-clipboard-check', hidden: !FEATURES.evaluatorScoring },
].filter(t => !t.hidden);

const DEFAULT_TAB = 'campuses';

function Panel({ children }) {
  return <div className="card" style={{ padding: 'var(--space-6)' }}>{children}</div>;
}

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
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const activeTab = TABS.some(t => t.key === requested) ? requested : DEFAULT_TAB;

  useEffect(() => { document.title = 'System Configuration | EVSU RMEIMS'; }, []);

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

      {activeTab === 'campuses'  && <OrgUnitManager kind="campus" />}
      {activeTab === 'schools'   && <OrgUnitManager kind="school" />}
      {activeTab === 'programs'  && <OrgUnitManager kind="program" />}
      {activeTab === 'periods'   && <ReportingPeriodsManager />}
      {activeTab === 'monitoring'&& <MonitoringThresholdsEditor />}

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
