import { useState, useEffect, useCallback } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Topbar  from './Topbar.jsx';
import { useToast } from '../ui/Toast.jsx';

// Width at or below which the sidebar is a drawer rather than a fixed column.
// Must stay in step with the `max-width: 1024px` block in styles/responsive.css —
// if the two disagree, the overlay can appear with no drawer behind it.
const DRAWER_BREAKPOINT = 1024;

export default function AppLayout() {
  const [collapsed,   setCollapsed]   = useState(false);
  const [mobileOpen,  setMobileOpen]  = useState(false);
  const toast = useToast();
  const location = useLocation();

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
    <div className="app">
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

      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} />

      <div className="main">
        <Topbar collapsed={collapsed} onToggle={toggleSidebar} />
        <main className="content" id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
