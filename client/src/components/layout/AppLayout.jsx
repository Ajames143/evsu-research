import { useState, useEffect, useCallback, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ResearchOutputBackLink from '../proposals/ResearchOutputBackLink.jsx';
import Sidebar from './Sidebar.jsx';
import Topbar  from './Topbar.jsx';
import { useToast } from '../ui/Toast.jsx';
import IdleWarning from '../ui/IdleWarning.jsx';
import { rememberPage } from '../../utils/previousPage.js';

// Width at or below which the sidebar is a drawer rather than a fixed column.
// Must stay in step with the `max-width: 1024px` block in styles/responsive.css —
// if the two disagree, the overlay can appear with no drawer behind it.
const DRAWER_BREAKPOINT = 1024;

// Remembers the desktop icon-rail choice across reloads.
const COLLAPSED_KEY = 'rmeims_sidebar_collapsed';

// Browser-tab titles for screens that do not set their own. First matching
// prefix wins, so more specific paths come first.
const FALLBACK_TITLES = [
  ['/research/create',      'New Research Submission'],
  ['/research/hub',         'Research'],
  ['/research/funding-opportunities', 'Funding Opportunities'],
  [/^\/research\/[^/]+\/edit$/, 'Edit Research'],
  [/^\/research\/[^/]+$/,       'Research Details'],
  ['/faculty/create',       'Add Faculty'],
  ['/faculty/',             'Faculty Profile'],
  ['/reviews',              'Reviews'],
  ['/progress',             'Progress Reports'],
  ['/compliance',           'Compliance'],
  ['/outcomes',             'Outcomes'],
  ['/presentations',        'Presentations'],
  ['/commercialization',    'Commercialization'],
  ['/certificates',         'Certifications'],
  ['/notifications',        'Notifications'],
  ['/audit',                'Audit Log'],
  ['/monitoring/dashboard', 'M&E Officer Dashboard'],
  ['/monitoring/projects/', 'Research Details'],
  ['/monitoring',           'All Research'],
  ['/403',                  'Access Denied'],
];

function fallbackTitle(pathname) {
  const hit = FALLBACK_TITLES.find(([p]) => (typeof p === 'string' ? pathname.startsWith(p) : p.test(pathname)));
  return hit ? `${hit[1]} | EVSU RMEIMS` : 'EVSU RMEIMS';
}

function readCollapsed() {
  try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; }
}

export default function AppLayout() {
  const [collapsed,   setCollapsed]   = useState(readCollapsed);
  const [mobileOpen,  setMobileOpen]  = useState(false);
  const toast = useToast();
  const location = useLocation();

  // A page that sets its own document.title does so in an effect that runs
  // before this one in the same commit; comparing against the title seen at
  // render time tells us whether to leave it alone.
  // Remember the list a record is opened from, for the record's Back link.
  useEffect(() => { rememberPage(location.pathname, location.search); }, [location.pathname, location.search]);

  const titleAtRender = useRef('');
  titleAtRender.current = document.title;

  // Live notifications (see SocketContext — pushed as 'rmeims:notification'
  // whenever the server creates one for this user). One toast per event,
  // shown here since AppLayout mounts once for the whole protected app.
  useEffect(() => {
    const handler = (e) => {
      const n = e.detail;
      toast.info(n.title, 5000);
    };
    window.addEventListener('rmeims:notification', handler);
    return () => window.removeEventListener('rmeims:notification', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rotating a tablet or dragging a window wider must not strand the drawer
  // state: past the breakpoint the sidebar is a normal column again, and a
  // leftover `mobile-open` would leave the overlay covering the page.
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${DRAWER_BREAKPOINT}px)`);
    const sync = (e) => { if (!e.matches) setMobileOpen(false); };
    sync(mq);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Navigating from inside the drawer should close it — on a phone the new
  // page is otherwise hidden behind the sidebar the user just tapped.
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  useEffect(() => {
    try { localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0'); } catch { /* storage blocked */ }
  }, [collapsed]);

  // A new page starts at the top. Only the path counts: changing a filter or
  // tab (query string) keeps the user's place.
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  useEffect(() => {
    if (document.title === titleAtRender.current) document.title = fallbackTitle(location.pathname);
  }, [location.pathname]);

  // Escape closes the drawer, matching the modal convention elsewhere.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  // Stop the page behind the overlay from scrolling under the user's finger.
  useEffect(() => {
    document.body.classList.toggle('no-scroll', mobileOpen);
    return () => document.body.classList.remove('no-scroll');
  }, [mobileOpen]);

  const toggleSidebar = useCallback(() => {
    // Narrow viewports: slide the drawer. Wide ones: collapse to the icon rail.
    if (window.matchMedia(`(max-width: ${DRAWER_BREAKPOINT}px)`).matches) {
      setMobileOpen(v => !v);
    } else {
      setCollapsed(v => !v);
    }
  }, []);

  return (
    <div className="app app--control-panel">
      {/* Keyboard users land on the sidebar's ~20 links before reaching content
          on every navigation; this lets them jump straight past it. */}
      <a href="#main-content" className="sr-only sr-only--focusable">Skip to main content</a>

      {/* Drawer scrim */}
      <div
        className={`sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
        id="sidebarOverlay"
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
      />

      {/* The open drawer always shows labels, even if the desktop rail is collapsed. */}
      <Sidebar collapsed={collapsed && !mobileOpen} mobileOpen={mobileOpen} />

      <div className="main">
        <Topbar collapsed={collapsed} onToggle={toggleSidebar} />
        <main className="content" id="main-content" tabIndex={-1}>
          <ResearchOutputBackLink />
          <Outlet />
        </main>
        <IdleWarning />
      </div>
    </div>
  );
}
