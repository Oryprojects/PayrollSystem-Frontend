// Breadcrumb titles for every portal route, in one place (UI-HR-DASH-004). The header used to look the pathname up in a map that
// held the admin pages and the three dashboards only, so everything else - every HR, Manager and Employee page - fell through
// to "Dashboard". Labels match the sidebar so the crumb reads the same as the link that was clicked.

const TITLES = {
  // Admin
  '/admin': 'Dashboard',
  '/admin/employees': 'Employees',
  '/admin/employee-whitelist': 'Employee Whitelist',
  '/admin/payroll': 'Payroll',
  '/admin/payroll/run': 'Run Payroll',
  '/admin/approvals': 'Approvals',
  '/admin/compensation': 'Compensation',
  '/admin/taxes': 'Taxes',
  '/admin/reports': 'Reports & Compliance',
  '/admin/support-tickets': 'Support Tickets',
  '/admin/settings': 'Settings',
  '/admin/profile': 'My Profile',
  // HR
  '/hr': 'HR Dashboard',
  '/hr/employees': 'Employees',
  '/hr/attendance': 'Attendance',
  '/hr/approvals': 'Attendance Approvals',
  '/hr/tax-regime-changes': 'Tax Regime Changes',
  '/hr/compensation-requests': 'Compensation Requests',
  '/hr/probation': 'Probation Reviews',
  '/hr/salary-structure-requests': 'Salary Structure Requests',
  '/hr/investment-proofs': 'Investment Proofs',
  '/hr/employee-documents': 'Document Verification',
  '/hr/support-tickets': 'Support Tickets',
  '/hr/payroll': 'Payroll Records',
  '/hr/reports': 'Reports & Compliance',
  '/hr/profile': 'My Profile',
  // Manager
  '/manager': 'Manager Dashboard',
  '/manager/team': 'My Team',
  '/manager/attendance': 'Attendance',
  '/manager/approvals': 'Payroll Approvals',
  '/manager/compensation': 'Compensation',
  '/manager/probation': 'Probation Reviews',
  '/manager/payroll-summary': 'Payroll Summary',
  '/manager/payslips': 'Team Payslips',
  '/manager/profile': 'My Profile',
  // Employee
  '/employee': 'My Dashboard',
  '/employee/payslips': 'My Payslips',
  '/employee/pay-updates': 'Pay Updates',
  '/employee/attendance': 'My Attendance',
  '/employee/holidays': 'Holiday Calendar',
  '/employee/tax-declaration': 'Tax Declaration',
  '/employee/notifications': 'Notifications',
  '/employee/profile': 'My Profile',
  '/employee/settings': 'Settings',
  '/employee/help': 'Help & Support',
};

const RUN_STAGES = {
  initiate: 'Initiate', review: 'Attendance Review', process: 'Process', verify: 'Verify',
  approval: 'Approval', payment: 'Payment', paid: 'Paid',
};

// Pages below a list page (detail / wizard stage): [parent path, label of the page itself].
const PATTERNS = [
  [/^\/admin\/employees\/[^/]+$/, '/admin/employees', () => 'Employee Profile'],
  [/^\/hr\/employees\/[^/]+$/, '/hr/employees', () => 'Employee Profile'],
  [/^\/manager\/team\/[^/]+$/, '/manager/team', () => 'Team Member'],
  [/^\/hr\/attendance-review\/[^/]+$/, '/hr/approvals', () => 'Attendance Review'],
  [/^\/admin\/payroll\/run\/([^/]+)$/, '/admin/payroll/run', (m) => RUN_STAGES[m[1]] || humanize(m[1])],
  [/^\/employee\/payslips\/\d+\/\d+$/, '/employee/payslips', () => 'Payslip Details'],
];

const humanize = (seg) => decodeURIComponent(seg).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/**
 * The trail for a pathname, outermost first: [{ label, path }]. The last item is the current page (no link needed).
 * Never empty and never a wrong "Dashboard": an unknown path falls back to its nearest known parent, then to its own last segment.
 */
export function breadcrumbFor(pathname) {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  if (TITLES[path]) return [{ label: TITLES[path], path }];

  for (const [re, parent, label] of PATTERNS) {
    const m = path.match(re);
    if (m) return [{ label: TITLES[parent], path: parent }, { label: label(m), path }];
  }

  // Nearest known parent + this segment (e.g. a page added to the router before it is added here).
  const segs = path.split('/').filter(Boolean);
  for (let n = segs.length - 1; n >= 1; n--) {
    const parent = '/' + segs.slice(0, n).join('/');
    if (TITLES[parent]) return [{ label: TITLES[parent], path: parent }, { label: humanize(segs[segs.length - 1]), path }];
  }
  return [{ label: segs.length ? humanize(segs[segs.length - 1]) : 'Dashboard', path }];
}
