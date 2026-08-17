import { useState, useEffect } from 'react';
import { Outlet }   from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Topbar  from './Topbar.jsx';
import { useToast } from '../ui/Toast.jsx';

export default function AppLayout() {
  const [collapsed,   setCollapsed]   = useState(false);
  const [mobileOpen,  setMobileOpen]  = useState(false);
  const toast = useToast();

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

  const toggleSidebar = () => {
    // On mobile (≤1024px): toggle mobile-open; on desktop: toggle collapsed
    if (window.innerWidth <= 1024) {
      setMobileOpen(v => !v);
    } else {
      setCollapsed(v => !v);
    }
  };

  return (
    <div className="app">
      {/* Mobile overlay */}
      <div
        className={`sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
        id="sidebarOverlay"
        onClick={() => setMobileOpen(false)}
      />

      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} />

      <div className="main">
        <Topbar collapsed={collapsed} onToggle={toggleSidebar} />
        <div className="content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
