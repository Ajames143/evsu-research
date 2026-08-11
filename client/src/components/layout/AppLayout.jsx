import { useState } from 'react';
import { Outlet }   from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Topbar  from './Topbar.jsx';

export default function AppLayout() {
  const [collapsed,   setCollapsed]   = useState(false);
  const [mobileOpen,  setMobileOpen]  = useState(false);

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
