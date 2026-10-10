import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import SessionExpiredWatcher from './components/ui/SessionExpiredWatcher.jsx';
import { SocketProvider } from './contexts/SocketContext.jsx';
import { ToastProvider } from './components/ui/Toast.jsx';
import { ConfirmProvider } from './components/ui/ConfirmDialog.jsx';
import ErrorBoundary from './components/ui/ErrorBoundary.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import ChatWidget from './components/ui/ChatWidget.jsx';
import { FEATURES } from './config/features.js';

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
const OngoingResearch   = lazy(() => import('./pages/proposals/OngoingResearch.jsx'));
const ResearchHub       = lazy(() => import('./pages/proposals/ResearchHub.jsx'));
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
const Compliance        = lazy(() => import('./pages/Compliance.jsx'));
const Outcomes          = lazy(() => import('./pages/Outcomes.jsx'));
const Budget            = lazy(() => import('./pages/Budget.jsx'));
const Ethics            = lazy(() => import('./pages/Ethics.jsx'));
const Plans             = lazy(() => import('./pages/Plans.jsx'));
const Policies          = lazy(() => import('./pages/Policies.jsx'));
const TechTransfer      = lazy(() => import('./pages/TechTransfer.jsx'));
const PublicationList   = lazy(() => import('./pages/publications/PublicationList.jsx'));
const ResearchCertificates = lazy(() => import('./pages/certificates/ResearchCertificates.jsx'));
const Presentations     = lazy(() => import('./pages/publications/Presentations.jsx'));
const Commercialization = lazy(() => import('./pages/publications/Commercialization.jsx'));
const Reports           = lazy(() => import('./pages/Reports.jsx'));
const Notifications     = lazy(() => import('./pages/Notifications.jsx'));
const Categories        = lazy(() => import('./pages/Categories.jsx'));
const FormOptions       = lazy(() => import('./pages/FormOptions.jsx'));
const UserManagement    = lazy(() => import('./pages/users/UserManagement.jsx'));
const SystemConfiguration = lazy(() => import('./pages/admin/SystemConfiguration.jsx'));
const AuditLog          = lazy(() => import('./pages/AuditLog.jsx'));
const Settings          = lazy(() => import('./pages/Settings.jsx'));
const Forbidden         = lazy(() => import('./pages/Forbidden.jsx'));
const NotFound          = lazy(() => import('./pages/NotFound.jsx'));
const ChatPage          = lazy(() => import('./pages/ChatPage.jsx'));
const Monitoring        = lazy(() => import('./pages/Monitoring.jsx'));
const Verification      = lazy(() => import('./pages/Verification.jsx'));
const NeedsAttention    = lazy(() => import('./pages/NeedsAttention.jsx'));
const UpdateCycles      = lazy(() => import('./pages/UpdateCycles.jsx'));
const MyUpdate          = lazy(() => import('./pages/MyUpdate.jsx'));
const DecisionSupport   = lazy(() => import('./pages/DecisionSupport.jsx'));
const ComplianceDashboard  = lazy(() => import('./pages/requirements/ComplianceDashboard.jsx'));
const Clearance            = lazy(() => import('./pages/requirements/Clearance.jsx'));
// Shell with a view dropdown over Thresholds, Compliance and Clearance. It
// imports the thresholds page directly, so that one has no lazy const here.
const ResearchRequirementsHub = lazy(() => import('./pages/requirements/ResearchRequirementsHub.jsx'));

// ── Protected Route wrapper ───────────────────────────────────────────────────
function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><div className="spinner" /></div>;
  if (!user)   return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/403" replace />;
  return children;
}

/** A route whose screen is hidden for now (config/features.js) falls back to the dashboard. */
function Feature({ on, children }) {
  return on ? children : <Navigate to="/dashboard" replace />;
}

// ── Protected layout with socket & chat widget ────────────────────────────────
function ProtectedApp() {
  return (
    <ProtectedRoute>
      <SocketProvider>
        <AppLayout />
        {FEATURES.chat && <ChatWidget />}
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
      <ConfirmProvider>
        <SessionExpiredWatcher />
        <Suspense fallback={<div className="loading-screen"><div className="spinner" /></div>}>
        <Routes>
          {/* Public */}
          {/* Landing temporarily moved off "/" — default entry is Login for now. */}
          <Route path="/"                 element={<Login />} />
          <Route path="/landing"          element={<Landing />} />
          <Route path="/login"            element={<Login />} />
          <Route path="/register"         element={<Register />} />
          <Route path="/forgot-password"  element={<ForgotPassword />} />
          <Route path="/reset-password"   element={<ResetPassword />} />
          <Route path="/verify-email"     element={<VerifyEmail />} />

          {/* Protected — inside AppLayout + Socket + ChatWidget */}
          <Route element={<ProtectedApp />}>
            <Route path="dashboard"  element={<Dashboard />} />

            <Route path="research"            element={<OngoingResearch />} />
            <Route path="research/list"       element={<ProposalList />} />
            {/* One shell with a view dropdown covering what used to be the
                Research sidebar sub-links; the per-view routes stay below. */}
            <Route path="research/hub"        element={<ResearchHub />} />
            <Route path="research/call"       element={<CallForProposals />} />
            <Route path="research/files/:type" element={<ProtectedRoute roles={['admin', 'coordinator', 'faculty']}><SubmittedFiles /></ProtectedRoute>} />
            <Route path="research/create"     element={<ProtectedRoute roles={['faculty']}><ProposalCreate /></ProtectedRoute>} />
            {/* Declared before research/:id — otherwise :id would swallow this path first. */}
            <Route path="research/funding-opportunities" element={<ProtectedRoute roles={['admin', 'coordinator', 'director', 'executive']}><FundingOpportunities /></ProtectedRoute>} />
            <Route path="research/:id"        element={<ProposalDetail />} />
            <Route path="research/:id/edit"   element={<ProtectedRoute roles={['faculty', 'admin', 'coordinator']}><ProposalEdit /></ProtectedRoute>} />

            {/* The faculty directory index is admin-only; profiles stay
                reachable from a proposal, the user menu, or user management. */}
            <Route path="faculty"        element={<ProtectedRoute roles={['admin']}><FacultyList /></ProtectedRoute>} />
            <Route path="faculty/create" element={<ProtectedRoute roles={['admin', 'coordinator']}><FacultyCreate /></ProtectedRoute>} />
            <Route path="faculty/:id"    element={<FacultyProfile />} />

            {/* Not chair-only: a director or mentor with an assignment scores it here.
                With evaluator scoring hidden, only the chair records outcomes. */}
            <Route path="reviews"       element={<ProtectedRoute roles={FEATURES.evaluatorScoring ? undefined : ['admin', 'coordinator']}><Reviews /></ProtectedRoute>} />
            {/* Open to every role: Staff and Director read them, and both the
                pages and the API withhold the write actions from those roles. */}
            <Route path="progress"      element={<Progress />} />
            {/* One shell with a view dropdown covering what used to be the
                Compliance sidebar sub-links; the per-view routes stay below. */}
            <Route path="compliance"    element={<Compliance />} />
            <Route path="outcomes"      element={<Outcomes />} />
            <Route path="budget"        element={<Feature on={FEATURES.budget}><Budget /></Feature>} />
            <Route path="ethics"        element={<Feature on={FEATURES.ethics}><Ethics /></Feature>} />
            {/* Every role reads the register; the API withholds drafts and the
                write actions from anyone but admin/coordinator. */}
            {/* One shell with a view dropdown covering everything that used to
                be a separate Plans sidebar link. The per-view routes below stay
                so old links and in-app redirects keep resolving. */}
            <Route path="plans"         element={<Plans />} />
            <Route path="policies"      element={<Policies />} />
            {/* Same as the other record modules: the API scopes faculty to
                their own cases and withholds writes from staff/director. */}
            <Route path="tech-transfer" element={<TechTransfer />} />
            <Route path="publications"  element={<PublicationList />} />
            <Route path="certificates"  element={<ResearchCertificates />} />
            <Route path="presentations" element={<Presentations />} />
            <Route path="commercialization" element={<Commercialization />} />
            <Route path="reports"       element={<ProtectedRoute roles={['admin','coordinator','staff','director','executive']}><Reports /></ProtectedRoute>} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="categories"    element={<ProtectedRoute roles={['admin']}><Categories /></ProtectedRoute>} />
            <Route path="form-options"  element={<ProtectedRoute roles={['admin']}><FormOptions /></ProtectedRoute>} />
            <Route path="users"         element={<ProtectedRoute roles={['admin']}><UserManagement /></ProtectedRoute>} />
            {/* Admin hub for campuses, schools, users, forms and rubrics.
                The pages it embeds keep their own routes above. */}
            <Route path="system-configuration" element={<ProtectedRoute roles={['admin']}><SystemConfiguration /></ProtectedRoute>} />
            <Route path="audit"         element={<ProtectedRoute roles={['admin', 'director']}><AuditLog /></ProtectedRoute>} />
            {/* Admin only, matching routes/monitoring.js and the sidebar. A stray
                'director' here let the page mount and then fail on its own fetches
                with 403 instead of routing to /403. */}
            <Route path="monitoring"    element={<ProtectedRoute roles={['admin']}><Monitoring /></ProtectedRoute>} />
            {/* ORME Head and Staff, matching routes/verifications.js. */}
            <Route path="verification"  element={<ProtectedRoute roles={['admin', 'staff']}><Verification /></ProtectedRoute>} />
            {/* The Monitoring Queue — ORME Head and Staff, matching routes/monitoring.js. */}
            <Route path="needs-attention" element={<ProtectedRoute roles={['admin', 'staff']}><NeedsAttention /></ProtectedRoute>} />
            {/* Faculty Update Cycle — ORME runs it, faculty answer it (routes/updateCycles.js). */}
            <Route path="update-cycles" element={<ProtectedRoute roles={['admin', 'staff']}><UpdateCycles /></ProtectedRoute>} />
            <Route path="my-update"     element={<ProtectedRoute roles={['faculty']}><MyUpdate /></ProtectedRoute>} />
            {/* Oversight roles, matching GET /reports/decision-support. */}
            <Route path="decision-support" element={<ProtectedRoute roles={['admin','coordinator','staff','director','executive']}><DecisionSupport /></ProtectedRoute>} />
            {/* One shell with a view dropdown covering the three threshold
                screens; the per-view routes below stay so old links resolve. */}
            <Route path="research-requirements"             element={<ProtectedRoute roles={['admin', 'director']}><ResearchRequirementsHub /></ProtectedRoute>} />
            <Route path="research-requirements/compliance"  element={<ProtectedRoute roles={['admin', 'director']}><ComplianceDashboard /></ProtectedRoute>} />
            {/* Clearance is judged against the same rank thresholds, so it sits
                with them and carries the same guard as the API route. */}
            <Route path="research-requirements/clearance"   element={<ProtectedRoute roles={['admin', 'director']}><Clearance /></ProtectedRoute>} />
            <Route path="settings"      element={<Settings />} />
            <Route path="chat"          element={<Feature on={FEATURES.chat}><ChatPage /></Feature>} />
            <Route path="403"           element={<Forbidden />} />
            {/* Catch-all: a signed-in user sees a 404 inside the app shell;
                a signed-out one is sent to login by ProtectedApp. */}
            <Route path="*"             element={<NotFound />} />
          </Route>
        </Routes>
        </Suspense>
      </ConfirmProvider>
      </ToastProvider>
      </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
