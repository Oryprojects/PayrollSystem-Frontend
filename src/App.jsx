import React, { lazy, Suspense } from 'react';
import { Toaster } from 'sonner';
import PageTransition from './components/common/PageTransition';
import HashScroll from './components/common/HashScroll';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { CompanyDataProvider } from './context/CompanyDataContext';
import { SettingsProvider } from './context/SettingsContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import DashboardLayout from './components/layout/DashboardLayout';
import Auth from './pages/auth/Auth';

/**
 * Retry wrapper for lazy imports.
 * When a chunk fails to load (stale cache after deploy), force a full page
 * reload so the browser fetches the new index.html with correct chunk hashes.
 * A sessionStorage flag prevents infinite reload loops.
 */
function lazyRetry(importFn, chunkName) {
  return lazy(() =>
    importFn().catch((error) => {
      const key = `chunk_reload_${chunkName || 'default'}`;
      const hasReloaded = sessionStorage.getItem(key);
      if (!hasReloaded) {
        sessionStorage.setItem(key, '1');
        window.location.reload();
        return new Promise(() => {}); // never resolves; page is reloading
      }
      sessionStorage.removeItem(key);
      throw error; // already retried once — surface the real error
    })
  );
}

const Home = lazyRetry(() => import('./pages/Home'), 'Home');
const BookDemo = lazyRetry(() => import('./pages/BookDemo'), 'BookDemo');
const Support = lazyRetry(() => import('./pages/Support'), 'Support');

// ── Admin portal pages ─────────────────────────────────────────────────────────
const Dashboard = lazyRetry(() => import('./pages/admin/Dashboard'), 'Dashboard');
const AdminProfile = lazyRetry(() => import('./pages/admin/AdminProfile'), 'AdminProfile');
const Employees = lazyRetry(() => import('./pages/admin/Employees'), 'Employees');
const EmployeeProfile = lazyRetry(() => import('./components/employees/EmployeeProfile'), 'EmployeeProfile');
const EmployeeWhitelist = lazyRetry(() => import('./components/admin/EmployeeWhitelist'), 'EmployeeWhitelist');
const Payroll = lazyRetry(() => import('./pages/admin/Payroll'), 'Payroll');
const PayRunDetails = lazyRetry(() => import('./pages/admin/PayRunDetails'), 'PayRunDetails');
const Approvals = lazyRetry(() => import('./pages/admin/Approvals'), 'Approvals');
const TaxRegimeChangeQueue = lazyRetry(() => import('./pages/hr/TaxRegimeChangeQueue'), 'TaxRegimeChangeQueue');
const SalaryStructureChangeQueue = lazyRetry(() => import('./pages/hr/SalaryStructureChangeQueue'), 'SalaryStructureChangeQueue');
const CompensationRequestQueue = lazyRetry(() => import('./pages/hr/CompensationRequestQueue'), 'CompensationRequestQueue');
const InvestmentProofQueue = lazyRetry(() => import('./pages/hr/InvestmentProofQueue'), 'InvestmentProofQueue');
const ProbationReviews = lazyRetry(() => import('./pages/common/ProbationReviews'), 'ProbationReviews');
const LeaverHome = lazyRetry(() => import('./pages/user/LeaverHome'), 'LeaverHome');
const EmployeeDocumentQueue = lazyRetry(() => import('./pages/hr/EmployeeDocumentQueue'), 'EmployeeDocumentQueue');
const SupportTicketQueue = lazyRetry(() => import('./pages/hr/SupportTicketQueue'), 'SupportTicketQueue');
const Reports = lazyRetry(() => import('./pages/admin/Reports'), 'Reports');
const Settings = lazyRetry(() => import('./pages/admin/Settings'), 'Settings');
const Taxes = lazyRetry(() => import('./pages/admin/Taxes'), 'Taxes');

// ── HR portal pages ───────────────────────────────────────────────────────────
const HRDashboard = lazyRetry(() => import('./pages/hr/HRDashboard'), 'HRDashboard');
const HRProfile = lazyRetry(() => import('./pages/hr/HRProfile'), 'HRProfile');
const HRAttendance = lazyRetry(() => import('./pages/hr/HRAttendance'), 'HRAttendance');
const HrAttendanceApprovals = lazyRetry(() => import('./pages/hr/HrAttendanceApprovals'), 'HrAttendanceApprovals');
const HrAttendanceReview = lazyRetry(() => import('./pages/hr/HrAttendanceReview'), 'HrAttendanceReview');
const HrEmployees = lazyRetry(() => import('./pages/hr/HrEmployees'), 'HrEmployees');
const HrEmployeeProfile = lazyRetry(() => import('./pages/hr/HrEmployeeProfile'), 'HrEmployeeProfile');

// ── Manager portal pages ──────────────────────────────────────────────────────
const ManagerDashboard = lazyRetry(() => import('./pages/manager/ManagerDashboard'), 'ManagerDashboard');
const Team = lazyRetry(() => import('./pages/manager/Team'), 'Team');
const ManagerAttendance = lazyRetry(() => import('./pages/manager/ManagerAttendance'), 'ManagerAttendance');
const ManagerPayslips = lazyRetry(() => import('./pages/manager/ManagerPayslips'), 'ManagerPayslips');
const ManagerProfile = lazyRetry(() => import('./pages/manager/ManagerProfile'), 'ManagerProfile');

const EmployeeDetail = lazyRetry(() => import('./pages/manager/EmployeeDetail'), 'EmployeeDetail');
const ManagerApprovals = lazyRetry(() => import('./pages/manager/ManagerApprovals'), 'ManagerApprovals');
const Compensation = lazyRetry(() => import('./pages/manager/Compensation'), 'Compensation');
const ManagerPayrollSummary = lazyRetry(() => import('./pages/manager/ManagerPayrollSummary'), 'ManagerPayrollSummary');

// ── Employee portal pages ─────────────────────────────────────────────────────
const UserDashboard = lazyRetry(() => import('./pages/user/UserDashboard'), 'UserDashboard');
const UserPayslips = lazyRetry(() => import('./pages/user/UserPayslips'), 'UserPayslips');
const UserPayslipDetail = lazyRetry(() => import('./pages/user/UserPayslipDetail'), 'UserPayslipDetail');
const UserPayUpdates = lazyRetry(() => import('./pages/user/UserPayUpdates'), 'UserPayUpdates');
const UserAttendance = lazyRetry(() => import('./pages/user/UserAttendance'), 'UserAttendance');
const UserHolidays = lazyRetry(() => import('./pages/user/UserHolidays'), 'UserHolidays');
const UserProfile = lazyRetry(() => import('./pages/user/UserProfile'), 'UserProfile');
const UserSettings = lazyRetry(() => import('./pages/user/UserSettings'), 'UserSettings');
const UserHelp = lazyRetry(() => import('./pages/user/UserHelp'), 'UserHelp');
const UserNotifications = lazyRetry(() => import('./pages/user/UserNotifications'), 'UserNotifications');
const TaxDeclarationPage = lazyRetry(() => import('./pages/user/TaxDeclarationPage'), 'TaxDeclarationPage');

import Placeholder from './pages/common/Placeholder';

// ── Payroll Run Wizard (FSM-aligned, 7 stages) ────────────────────────────────
const PayrollWizardLayout = lazyRetry(() => import('./pages/admin/payroll/PayrollWizardLayout'), 'PayrollWizardLayout');
const StageInitiateSync = lazyRetry(() => import('./pages/admin/payroll/StageInitiateSync'), 'StageInitiateSync');
const StageReviewLock = lazyRetry(() => import('./pages/admin/payroll/StageReviewLock'), 'StageReviewLock');
const StageProcess = lazyRetry(() => import('./pages/admin/payroll/StageProcess'), 'StageProcess');
const StageVerify = lazyRetry(() => import('./pages/admin/payroll/StageVerify'), 'StageVerify');
const StageManagerApproval = lazyRetry(() => import('./pages/admin/payroll/StageManagerApproval'), 'StageManagerApproval');
const StagePayment = lazyRetry(() => import('./pages/admin/payroll/StagePayment'), 'StagePayment');
const StagePaid = lazyRetry(() => import('./pages/admin/payroll/StagePaid'), 'StagePaid');

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Redirects a legacy path prefix to its new prefix, preserving the sub-path. */
function LegacyRedirect({ from, to }) {
  const location = useLocation();
  const rest = location.pathname.startsWith(from)
    ? location.pathname.slice(from.length)
    : '';
  return <Navigate to={`${to}${rest}${location.search}`} replace />;
}

/** The employee portal. Someone who has left sees one read-only page, wherever their link points. */
function EmployeeArea() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (user?.leaver && pathname.replace(/\/$/, '') !== '/employee') return <Navigate to="/employee" replace />;
  return <RequireRole role="employee" />;
}

function EmployeeHome() {
  const { user } = useAuth();
  return page(user?.leaver ? <LeaverHome /> : <UserDashboard />);
}

/** Role-gated subtree: wraps all child routes in a single ProtectedRoute. */
function RequireRole({ role }) {
  return (
    <ProtectedRoute requiredRole={role}>
      <Outlet />
    </ProtectedRoute>
  );
}

// Every page is its own chunk (React.lazy): the first screen after login downloads only the shell and
// that one page instead of all four panels' code (the single bundle was ~2.5 MB / 711 KB gzipped).
const PageLoading = () => (
  <div role="status" aria-live="polite" style={{ padding: '48px 24px', textAlign: 'center', opacity: 0.7 }}>
    Loading…
  </div>
);

const page = (el) => (
  <PageTransition>
    <Suspense fallback={<PageLoading />}>{el}</Suspense>
  </PageTransition>
);

/**
 * Error boundary that RESETS on navigation. The top-level boundary in main.jsx
 * sits above the Router, so once it caught a page crash it stayed stuck on the
 * fallback for every subsequent route. Keying by pathname remounts this
 * boundary per route, so a single broken page can never blank the whole app.
 *
 * QA: keying on the FULL pathname remounted this boundary — and everything
 * below it, e.g. all of PayrollWizardLayout — on every sub-route navigation,
 * silently wiping any state a nested layout route means to keep across its
 * own child routes (the Run Payroll stepper's "visited stage" tracking never
 * accumulated because the whole wizard remounted on every stage change).
 * Cap the key at 3 path segments so it's stable across a feature's own
 * sub-routes (/admin/payroll/run/initiate, /review, ... all share
 * "/admin/payroll/run") but still resets when navigating to a genuinely
 * different page/section.
 */
function RouteBoundary({ children }) {
  const location = useLocation();
  const boundaryKey = location.pathname.split('/').slice(0, 4).join('/');
  return <ErrorBoundary key={boundaryKey}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <Router>
      <SettingsProvider>
      <AuthProvider>
        <NotificationProvider>
          <Toaster richColors position="top-right" />
          <CompanyDataProvider>
            <HashScroll />
            <RouteBoundary>
            <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/auth" element={page(<Auth />)} />
              <Route path="/" element={page(<Home />)} />
              <Route path="/book-demo" element={page(<BookDemo />)} />
              <Route path="/support" element={page(<Support />)} />

              <Route element={<DashboardLayout />}>
                {/* ════════ ADMIN PORTAL — /admin/* ════════ */}
                <Route path="/admin" element={<RequireRole role="admin" />}>
                  <Route index element={page(<Dashboard />)} />
                  <Route path="profile" element={page(<AdminProfile />)} />
                  <Route path="employees" element={page(<Employees basePath="/admin/employees" />)} />
                  <Route path="employees/:id" element={page(<EmployeeProfile backPath="/admin/employees" />)} />
                  <Route path="employee-whitelist" element={page(<EmployeeWhitelist />)} />
                  <Route path="payroll" element={page(<Payroll />)} />
                  <Route path="approvals" element={page(<Approvals />)} />
                  {/* The Admin is a Reporting Manager too (Demo Manager reports to admin@): the Admin approves the pay of the people
                      who report to the Admin, and of anyone with no reporting manager login, on the same page managers use. */}
                  {/* Raises and bonus: the same two screens the Manager (propose) and HR (decide) use. The server already lets
                      an Admin do both; `scope="all"` only widens the list of people from "my team" to every employee. */}
                  <Route path="compensation" element={page(<Compensation scope="admin" />)} />
                  {/* HR alone decides compensation requests (2026-12-08): the Admin proposes, so the Admin has no decision queue.
                      Old links and bookmarks land on Compensation, where the Admin follows the requests the Admin made. */}
                  <Route path="compensation-requests" element={<Navigate to="/admin/compensation" replace />} />
                  <Route path="reports" element={page(<Reports />)} />
                  <Route path="taxes" element={page(<Taxes />)} />
                  <Route path="support-tickets" element={page(<SupportTicketQueue />)} />
                  <Route path="settings" element={page(<Settings />)} />
                  {/* Payroll Setup retired — Run Payroll is the single end-to-end workflow. */}
                  <Route path="setup" element={<Navigate to="/admin/payroll/run" replace />} />
                  {/* Payroll Run Wizard — the one workflow; maps 1:1 onto the 8-state FSM */}
                  <Route path="payroll/run" element={<PayrollWizardLayout />}>
                    <Route index element={<StageInitiateSync />} />
                    <Route path="initiate" element={<StageInitiateSync />} />
                    <Route path="review" element={<StageReviewLock />} />
                    <Route path="process" element={<StageProcess />} />
                    <Route path="verify" element={<StageVerify />} />
                    <Route path="approval" element={<StageManagerApproval />} />
                    <Route path="payment" element={<StagePayment />} />
                    <Route path="paid" element={<StagePaid />} />
                  </Route>
                </Route>

                {/* ════════ HR PORTAL — /hr/* ════════ */}
                <Route path="/hr" element={<RequireRole role="hr" />}>
                  <Route index element={page(<HRDashboard />)} />
                  <Route path="dashboard" element={<Navigate to="/hr" replace />} />
                  {/* HR-scoped directory + profile — the People First design, not the
                      Admin table/profile. HR authorization: READ-ONLY (view + export) —
                      add/edit/archive/restore/permanent-delete are all ADMIN-only (2026-09-10).
                      HR does still get a direct tax regime override for exceptional cases
                      (HrEmployeeProfile); the normal path is the request/approval queue
                      below (tax-regime-changes), which is where an employee's in-app
                      request actually lands. */}
                  <Route path="employees" element={page(<HrEmployees />)} />
                  <Route path="employees/:id" element={page(<HrEmployeeProfile />)} />
                  <Route path="attendance" element={page(<HRAttendance />)} />
                  <Route path="probation" element={page(<ProbationReviews />)} />
                  <Route path="approvals" element={page(<HrAttendanceApprovals />)} />
                  <Route path="tax-regime-changes" element={page(<TaxRegimeChangeQueue />)} />
                  <Route path="compensation-requests" element={page(<CompensationRequestQueue />)} />
                  <Route path="salary-structure-requests" element={page(<SalaryStructureChangeQueue />)} />
                  <Route path="investment-proofs" element={page(<InvestmentProofQueue />)} />
                  <Route path="employee-documents" element={page(<EmployeeDocumentQueue />)} />
                  <Route path="support-tickets" element={page(<SupportTicketQueue />)} />
                  <Route path="attendance-review/:runId" element={page(<HrAttendanceReview />)} />
                  {/* Run Payroll is Admin-owned (/admin/payroll/run) — the HR-side
                      cycle wizard is retired; HR reviews attendance via /hr/approvals */}
                  <Route path="payroll-cycle" element={<Navigate to="/hr/approvals" replace />} />
                  <Route path="payroll" element={page(<PayRunDetails />)} />
                  <Route path="reports" element={page(<Reports />)} />
                  <Route path="profile" element={page(<HRProfile />)} />
                  {/* Company-wide settings are Admin-only (RBAC decision 2026-07-22) —
                      HR only needed the shared page for personal account info, already
                      covered by /hr/profile. Redirect old links/bookmarks there. */}
                  <Route path="settings" element={<Navigate to="/hr/profile" replace />} />
                </Route>

                {/* ════════ MANAGER PORTAL — /manager/* ════════ */}
                <Route path="/manager" element={<RequireRole role="manager" />}>
                  <Route index element={page(<ManagerDashboard />)} />
                  <Route path="team" element={<ErrorBoundary>{page(<Team />)}</ErrorBoundary>} />
                  <Route path="team/:id" element={page(<EmployeeDetail />)} />
                  <Route path="attendance" element={page(<ManagerAttendance />)} />
                  <Route path="approvals" element={page(<ManagerApprovals />)} />
                  <Route path="compensation" element={page(<Compensation />)} />
                  <Route path="probation" element={page(<ProbationReviews />)} />
                  <Route path="payroll-summary" element={page(<ManagerPayrollSummary />)} />
                  <Route path="payslips" element={page(<ManagerPayslips />)} />
                  <Route path="profile" element={page(<ManagerProfile />)} />
                  {/* Company-wide settings are Admin-only (RBAC decision 2026-07-22) —
                      Manager only needed the shared page for personal account info,
                      already covered by /manager/profile. Redirect old links there. */}
                  <Route path="settings" element={<Navigate to="/manager/profile" replace />} />
                </Route>

                {/* ════════ EMPLOYEE PORTAL — /employee/* ════════ */}
                <Route path="/employee" element={<EmployeeArea />}>
                  <Route index element={<EmployeeHome />} />
                  <Route path="payslips" element={page(<UserPayslips />)} />
                  <Route path="payslips/:year/:month" element={page(<UserPayslipDetail />)} />
                  <Route path="pay-updates" element={page(<UserPayUpdates />)} />
                  {/* the page was called Salary Revisions: old bookmarks and links still land on it */}
                  <Route path="salary-revisions" element={<Navigate to="/employee/pay-updates" replace />} />
                  {/* old name of this page — keep bookmarks and links working */}
                  <Route path="salary-history" element={<Navigate to="/employee/pay-updates" replace />} />
                  <Route path="attendance" element={page(<UserAttendance />)} />
                  <Route path="holidays" element={page(<UserHolidays />)} />
                  <Route path="tax-declaration" element={page(<TaxDeclarationPage />)} />
                  {/* legacy ESS path */}
                  <Route path="tax" element={<Navigate to="/employee/tax-declaration" replace />} />
                  <Route path="notifications" element={page(<UserNotifications />)} />
                  <Route path="profile" element={page(<UserProfile />)} />
                  <Route path="settings" element={page(<UserSettings />)} />
                  <Route path="help" element={page(<UserHelp />)} />
                </Route>

                {/* ════════ LEGACY REDIRECTS — keep every old URL working ════════ */}
                {/* Old admin root paths */}
                <Route path="/dashboard/*" element={<LegacyRedirect from="/dashboard" to="/admin" />} />
                <Route path="/employees/*" element={<LegacyRedirect from="/employees" to="/admin/employees" />} />
                <Route path="/employee-whitelist" element={<Navigate to="/admin/employee-whitelist" replace />} />
                <Route path="/pay-runs" element={<Navigate to="/admin/payroll" replace />} />
                <Route path="/approvals" element={<Navigate to="/admin/approvals" replace />} />
                <Route path="/reports" element={<Navigate to="/admin/reports" replace />} />
                <Route path="/settings/*" element={<LegacyRedirect from="/settings" to="/admin/settings" />} />
                <Route path="/taxes" element={<Navigate to="/admin/taxes" replace />} />
                <Route path="/payroll-setup" element={<Navigate to="/admin/payroll/run" replace />} />
                <Route path="/payslip-generator" element={<Navigate to="/admin/settings" replace />} />
                <Route path="/bulk-payslip-preview" element={<Navigate to="/admin/settings" replace />} />

                {/* Old 8-step wizard paths → FSM wizard */}
                <Route path="/payroll/initiate" element={<Navigate to="/admin/payroll/run" replace />} />
                <Route path="/payroll/sync" element={<Navigate to="/admin/payroll/run" replace />} />
                <Route path="/payroll/review" element={<Navigate to="/admin/payroll/run/review" replace />} />
                <Route path="/payroll/approve" element={<Navigate to="/admin/payroll/run/approval" replace />} />
                <Route path="/payroll/run" element={<Navigate to="/admin/payroll/run/process" replace />} />
                <Route path="/payroll/verify" element={<Navigate to="/admin/payroll/run/verify" replace />} />
                <Route path="/payroll/payslips" element={<Navigate to="/admin/payroll/run/payment" replace />} />
                <Route path="/payroll/dispatch" element={<Navigate to="/admin/payroll/run/payment" replace />} />
                <Route path="/payroll" element={<Navigate to="/admin/payroll" replace />} />

                {/* Old month/year admin run flow → FSM wizard */}
                <Route path="/admin/payroll-run" element={<Navigate to="/admin/payroll/run" replace />} />
                <Route path="/admin/payroll-variance" element={<Navigate to="/admin/payroll/run/verify" replace />} />
                <Route path="/admin/payroll-dispatch" element={<Navigate to="/admin/payroll/run/payment" replace />} />

                {/* Old role-prefixed portals */}
                <Route path="/hr-dashboard/*" element={<LegacyRedirect from="/hr-dashboard" to="/hr" />} />
                <Route path="/manager-dashboard/payroll-approval" element={<Navigate to="/manager/approvals" replace />} />
                <Route path="/manager-dashboard/*" element={<LegacyRedirect from="/manager-dashboard" to="/manager" />} />
                <Route path="/user-dashboard/*" element={<LegacyRedirect from="/user-dashboard" to="/employee" />} />

                <Route path="*" element={page(<Placeholder />)} />
              </Route>
            </Routes>
            </Suspense>
            </RouteBoundary>
          </CompanyDataProvider>
        </NotificationProvider>
      </AuthProvider>
      </SettingsProvider>
    </Router>
  );
}

export default App;
