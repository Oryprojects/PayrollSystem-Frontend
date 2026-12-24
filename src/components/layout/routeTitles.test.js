import { describe, it, expect } from 'vitest';
import { breadcrumbFor } from './routeTitles';

const labels = (p) => breadcrumbFor(p).map(c => c.label);

// UI-HR-DASH-004: the breadcrumb read "Dashboard" on every page that was not in the old admin-only map.
describe('breadcrumbFor', () => {
  it.each([
    ['/hr', ['HR Dashboard']],
    ['/hr/employees', ['Employees']],
    ['/hr/attendance', ['Attendance']],
    ['/hr/approvals', ['Attendance Approvals']],
    ['/hr/tax-regime-changes', ['Tax Regime Changes']],
    ['/hr/payroll', ['Payroll Records']],
    ['/hr/reports', ['Reports & Compliance']],
    ['/hr/profile', ['My Profile']],
    ['/manager/team', ['My Team']],
    ['/manager/payslips', ['Team Payslips']],
    ['/manager/probation', ['Probation Reviews']],
    ['/hr/probation', ['Probation Reviews']],
    ['/employee/tax-declaration', ['Tax Declaration']],
    ['/employee/help', ['Help & Support']],
    ['/admin/taxes', ['Taxes']],
  ])('%s -> %j', (path, want) => expect(labels(path)).toEqual(want));

  it('shows the parent list page for detail pages', () => {
    expect(labels('/hr/employees/EMP-2024-001')).toEqual(['Employees', 'Employee Profile']);
    expect(labels('/hr/attendance-review/abc-123')).toEqual(['Attendance Approvals', 'Attendance Review']);
    expect(labels('/manager/team/EMP-9')).toEqual(['My Team', 'Team Member']);
    expect(labels('/employee/payslips/2026/7')).toEqual(['My Payslips', 'Payslip Details']);
    expect(labels('/admin/payroll/run/payment')).toEqual(['Run Payroll', 'Payment']);
  });

  it('ignores a trailing slash and never answers "Dashboard" for an unknown page', () => {
    expect(labels('/hr/payroll/')).toEqual(['Payroll Records']);
    expect(labels('/hr/some-new-page')).toEqual(['HR Dashboard', 'Some New Page']);
    expect(labels('/nowhere/else')).toEqual(['Else']);
  });

  it('every crumb carries the path it links to', () => {
    expect(breadcrumbFor('/hr/employees/E1')).toEqual([
      { label: 'Employees', path: '/hr/employees' },
      { label: 'Employee Profile', path: '/hr/employees/E1' },
    ]);
  });
});
