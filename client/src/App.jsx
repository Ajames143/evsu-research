import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { SocketProvider } from './contexts/SocketContext.jsx';
import { ToastProvider } from './components/ui/Toast.jsx';
import ErrorBoundary from './components/ui/ErrorBoundary.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import ChatWidget from './components/ui/ChatWidget.jsx';

// Pages
import Login             from './pages/Login.jsx';
import Register          from './pages/Register.jsx';
import ForgotPassword    from './pages/ForgotPassword.jsx';
import ResetPassword     from './pages/ResetPassword.jsx';
import Dashboard         from './pages/Dashboard.jsx';
import ProposalList      from './pages/proposals/ProposalList.jsx';
import ProposalDetail    from './pages/proposals/ProposalDetail.jsx';
import ProposalCreate    from './pages/proposals/ProposalCreate.jsx';
import ProposalEdit      from './pages/proposals/ProposalEdit.jsx';
import InstructorList    from './pages/instructors/InstructorList.jsx';
import InstructorProfile from './pages/instructors/InstructorProfile.jsx';
import InstructorCreate  from './pages/instructors/InstructorCreate.jsx';
import Reviews           from './pages/Reviews.jsx';
import Progress          from './pages/Progress.jsx';
import PublicationList   from './pages/publications/PublicationList.jsx';
import Reports           from './pages/Reports.jsx';
import Notifications     from './pages/Notifications.jsx';
import Categories        from './pages/Categories.jsx';
import UserManagement    from './pages/users/UserManagement.jsx';
import Settings          from './pages/Settings.jsx';
import Forbidden         from './pages/Forbidden.jsx';
import ChatPage          from './pages/ChatPage.jsx';

// ── Protected Route wrapper ───────────────────────────────────────────────────
function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><div className="spinner" /></div>;
  if (!user)   return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/403" replace />;
  return children;
}

// ── Protected layout with socket & chat widget ────────────────────────────────
function ProtectedApp() {
  return (
    <ProtectedRoute>
      <SocketProvider>
        <AppLayout />
        <ChatWidget />
      </SocketProvider>
    </ProtectedRoute>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
      <AuthProvider>
      <ToastProvider>
        <Routes>
          {/* Public */}
          <Route path="/login"            element={<Login />} />
          <Route path="/register"         element={<Register />} />
          <Route path="/forgot-password"  element={<ForgotPassword />} />
          <Route path="/reset-password"   element={<ResetPassword />} />

          {/* Protected — inside AppLayout + Socket + ChatWidget */}
          <Route element={<ProtectedApp />}>
            <Route index              element={<Dashboard />} />
            <Route path="dashboard"  element={<Dashboard />} />

            <Route path="proposals"            element={<ProposalList />} />
            <Route path="proposals/create"     element={<ProtectedRoute roles={['faculty']}><ProposalCreate /></ProtectedRoute>} />
            <Route path="proposals/:id"        element={<ProposalDetail />} />
            <Route path="proposals/:id/edit"   element={<ProtectedRoute roles={['faculty', 'admin', 'coordinator']}><ProposalEdit /></ProtectedRoute>} />

            <Route path="instructors"        element={<InstructorList />} />
            <Route path="instructors/create" element={<ProtectedRoute roles={['admin']}><InstructorCreate /></ProtectedRoute>} />
            <Route path="instructors/:id"    element={<InstructorProfile />} />

            <Route path="reviews"       element={<ProtectedRoute roles={['admin','coordinator']}><Reviews /></ProtectedRoute>} />
            <Route path="progress"      element={<Progress />} />
            <Route path="publications"  element={<PublicationList />} />
            <Route path="reports"       element={<ProtectedRoute roles={['admin','coordinator','staff','director']}><Reports /></ProtectedRoute>} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="categories"    element={<ProtectedRoute roles={['admin']}><Categories /></ProtectedRoute>} />
            <Route path="users"         element={<ProtectedRoute roles={['admin']}><UserManagement /></ProtectedRoute>} />
            <Route path="settings"      element={<Settings />} />
            <Route path="chat"          element={<ChatPage />} />
            <Route path="403"           element={<Forbidden />} />
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
      </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
