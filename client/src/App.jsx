import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { SessionExpiredProvider } from './contexts/SessionExpiredContext.jsx';
import { SocketProvider } from './contexts/SocketContext.jsx';
import { ToastProvider } from './components/ui/Toast.jsx';
import ErrorBoundary from './components/ui/ErrorBoundary.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import ChatWidget from './components/ui/ChatWidget.jsx';

// Pages — login stays eager so the unauthenticated entry point paints
import Login             from './pages/Login.jsx';

const Landing           = lazy(() => import('./pages/Landing.jsx'));
const Register          = lazy(() => import('./pages/Register.jsx'));
const ForgotPassword    = lazy(() => import('./pages/ForgotPassword.jsx'));
const ResetPassword     = lazy(() => import('./pages/ResetPassword.jsx'));
const VerifyEmail       = lazy(() => import('./pages/VerifyEmail.jsx'));
const Dashboard         = lazy(() => import('./pages/Dashboard.jsx'));
const CallForProposals  = lazy(() => import('./pages/CallForProposals.jsx'));
const ProposalList      = lazy(() => import('./pages/proposals/ProposalList.jsx'));
const ProposalDetail    = lazy(() => import('./pages/proposals/ProposalDetail.jsx'));
const ProposalCreate    = lazy(() => import('./pages/proposals/ProposalCreate.jsx'));
const ProposalEdit      = lazy(() => import('./pages/proposals/ProposalEdit.jsx'));
const SubmittedFiles    = lazy(() => import('./pages/proposals/SubmittedFiles.jsx'));
const FundingOpportunities = lazy(() => import('./pages/proposals/FundingOpportunities.jsx'));
const FacultyList       = lazy(() => import('./pages/faculty/FacultyList.jsx'));
const FacultyProfile    = lazy(() => import('./pages/faculty/FacultyProfile.jsx'));
const FacultyCreate     = lazy(() => import('./pages/faculty/FacultyCreate.jsx'));
const Reviews           = lazy(() => import('./pages/Reviews.jsx'));
const Progress          = lazy(() => import('./pages/Progress.jsx'));
const Outcomes          = lazy(() => import('./pages/Outcomes.jsx'));
const Budget            = lazy(() => import('./pages/Budget.jsx'));
const Ethics            = lazy(() => import('./pages/Ethics.jsx'));
const Policies          = lazy(() => import('./pages/Policies.jsx'));
const TechTransfer      = lazy(() => import('./pages/TechTransfer.jsx'));
const PublicationList   = lazy(() => import('./pages/publications/PublicationList.jsx'));
const Presentations     = lazy(() => import('./pages/publications/Presentations.jsx'));
const Commercialization = lazy(() => import('./pages/publications/Commercialization.jsx'));
const Reports           = lazy(() => import('./pages/Reports.jsx'));
const Notifications     = lazy(() => import('./pages/Notifications.jsx'));
const Categories        = lazy(() => import('./pages/Categories.jsx'));
const FormOptions       = lazy(() => import('./pages/FormOptions.jsx'));
const UserManagement    = lazy(() => import('./pages/users/UserManagement.jsx'));
const AuditLog          = lazy(() => import('./pages/AuditLog.jsx'));
const Settings          = lazy(() => import('./pages/Settings.jsx'));
const Forbidden         = lazy(() => import('./pages/Forbidden.jsx'));
const ChatPage          = lazy(() => import('./pages/ChatPage.jsx'));
const Monitoring        = lazy(() => import('./pages/Monitoring.jsx'));
const ResearchRequirements = lazy(() => import('./pages/requirements/ResearchRequirements.jsx'));
const ComplianceDashboard  = lazy(() => import('./pages/requirements/ComplianceDashboard.jsx'));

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
      <SessionExpiredProvider>
      <ToastProvider>
        <Suspense fallback={<div className="loading-screen"><div className="spinner" /></div>}>
        <Routes>
          {/* Public */}
          <Route path="/"                 element={<Landing />} />
          <Route path="/login"            element={<Login />} />
          <Route path="/register"         element={<Register />} />
          <Route path="/forgot-password"  element={<ForgotPassword />} />
          <Route path="/reset-password"   element={<ResetPassword />} />
          <Route path="/verify-email"     element={<VerifyEmail />} />

          {/* Protected — inside AppLayout + Socket + ChatWidget */}
          <Route element={<ProtectedApp />}>
            <Route path="dashboard"  element={<Dashboard />} />

            <Route path="research"            element={<ProposalList />} />
            <Route path="research/call"       element={<CallForProposals />} />
            <Route path="research/files/:type" element={<ProtectedRoute roles={['admin', 'coordinator', 'faculty']}><SubmittedFiles /></ProtectedRoute>} />
            <Route path="research/create"     element={<ProtectedRoute roles={['faculty']}><ProposalCreate /></ProtectedRoute>} />
            {/* Declared before research/:id — otherwise :id would swallow this path first. */}
            <Route path="research/funding-opportunities" element={<ProtectedRoute roles={['admin', 'coordinator', 'director']}><FundingOpportunities /></ProtectedRoute>} />
            <Route path="research/:id"        element={<ProposalDetail />} />
            <Route path="research/:id/edit"   element={<ProtectedRoute roles={['faculty', 'admin', 'coordinator']}><ProposalEdit /></ProtectedRoute>} />

            {/* The faculty directory index is admin-only; profiles stay
                reachable from a proposal, the user menu, or user management. */}
            <Route path="faculty"        element={<ProtectedRoute roles={['admin']}><FacultyList /></ProtectedRoute>} />
            <Route path="faculty/create" element={<ProtectedRoute roles={['admin', 'coordinator']}><FacultyCreate /></ProtectedRoute>} />
            <Route path="faculty/:id"    element={<FacultyProfile />} />

            {/* Not chair-only: a director or mentor with an assignment scores it here. */}
            <Route path="reviews"       element={<ProtectedRoute><Reviews /></ProtectedRoute>} />
            {/* Open to every role: Staff and Director read them, and both the
                pages and the API withhold the write actions from those roles. */}
            <Route path="progress"      element={<Progress />} />
            <Route path="outcomes"      element={<Outcomes />} />
            <Route path="budget"        element={<Budget />} />
            <Route path="ethics"        element={<Ethics />} />
            {/* Every role reads the register; the API withholds drafts and the
                write actions from anyone but admin/coordinator. */}
            <Route path="policies"      element={<Policies />} />
            {/* Same as the other record modules: the API scopes faculty to
                their own cases and withholds writes from staff/director. */}
            <Route path="tech-transfer" element={<TechTransfer />} />
            <Route path="publications"  element={<PublicationList />} />
            <Route path="presentations" element={<Presentations />} />
            <Route path="commercialization" element={<Commercialization />} />
            <Route path="reports"       element={<ProtectedRoute roles={['admin','coordinator','staff','director']}><Reports /></ProtectedRoute>} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="categories"    element={<ProtectedRoute roles={['admin']}><Categories /></ProtectedRoute>} />
            <Route path="form-options"  element={<ProtectedRoute roles={['admin']}><FormOptions /></ProtectedRoute>} />
            <Route path="users"         element={<ProtectedRoute roles={['admin']}><UserManagement /></ProtectedRoute>} />
            <Route path="audit"         element={<ProtectedRoute roles={['admin', 'director']}><AuditLog /></ProtectedRoute>} />
            <Route path="monitoring"    element={<ProtectedRoute roles={['admin', 'director']}><Monitoring /></ProtectedRoute>} />
            <Route path="research-requirements"             element={<ProtectedRoute roles={['admin', 'director']}><ResearchRequirements /></ProtectedRoute>} />
            <Route path="research-requirements/compliance"  element={<ProtectedRoute roles={['admin', 'director']}><ComplianceDashboard /></ProtectedRoute>} />
            <Route path="settings"      element={<Settings />} />
            <Route path="chat"          element={<ChatPage />} />
            <Route path="403"           element={<Forbidden />} />
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </ToastProvider>
      </SessionExpiredProvider>
      </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
