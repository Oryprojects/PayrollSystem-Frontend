import { describe, it, expect } from 'vitest';
import { resolveNavTarget, resolveHrNavTarget, resolveManagerNavTarget, resolveAdminNavTarget, fmtNotificationTime } from './notificationNav';

// QA bug found 2026-08-21 (Employee Help sub-area): a support-ticket-reply/status
// notification matched none of resolveNavTarget's branches, so clicking it sent the
// employee to Attendance (bell dropdown fallback) or did nothing (full page, target
// was null). UserHelp.jsx is the real, live route for this — /employee/help.
describe('resolveNavTarget — support tickets', () => {
  it('routes a ticket-reply notification to /employee/help', () => {
    const n = { title: 'Support ticket updated — VPN access issue', message: 'There\'s a new reply on your support ticket "VPN access issue".' };
    expect(resolveNavTarget(n)).toBe('/employee/help');
  });

  it('routes a ticket-reply notification with relatedEntityId to /employee/help?ticket=12', () => {
    const n = { title: 'Support ticket updated — VPN access issue', message: 'There\'s a new reply on your support ticket "VPN access issue".', relatedEntityId: '12' };
    expect(resolveNavTarget(n)).toBe('/employee/help?ticket=12');
  });

  it('routes a ticket-status-change notification to /employee/help', () => {
    const n = { title: 'Support ticket resolved — VPN access issue', message: 'Your support ticket "VPN access issue" is now resolved.' };
    expect(resolveNavTarget(n)).toBe('/employee/help');
  });
});

describe('resolveNavTarget — sanity checks on pre-existing branches', () => {
  it('routes a payslip notification to /employee/payslips', () => {
    expect(resolveNavTarget({ title: 'Payslip Generated', message: 'Your payslip is ready.' })).toBe('/employee/payslips');
  });

  it('returns null for content that matches nothing', () => {
    expect(resolveNavTarget({ title: 'Welcome', message: 'Hello there.' })).toBeNull();
  });
});

// Bug found 2026-09-07: an HR account's own "Payslip available" notification
// (HR staff can hold an Employee record too) always sent the bell-dropdown
// click to /hr/attendance, regardless of content, matching the pre-2026-08-21
// employee bug this file already covers above.
describe('resolveHrNavTarget', () => {
  // 2026-12-10: HR is told when an employee submits something that waits for HR; each opens its own queue
  it.each([
    ['Tax regime change requested — Priya Sharma (EMP-1)', 'Priya Sharma (EMP-1) asks to move to the Old Regime. Reason: approval of rent', '/hr/tax-regime-changes'],
    ['Investment proofs submitted for review — Priya Sharma (EMP-1)', 'Priya Sharma (EMP-1) submitted 2 investment proofs for FY 2026-27 to verify.', '/hr/investment-proofs'],
    ['Document upload submitted for verification — Priya Sharma (EMP-1)', 'Priya Sharma (EMP-1) submitted 1 document to verify.', '/hr/employee-documents'],
  ])('routes "%s" to its queue', (title, message, path) => {
    expect(resolveHrNavTarget({ title, message })).toBe(path);
  });

  it('routes a payslip notification to /hr/payroll, not /hr/attendance', () => {
    const n = { title: 'Payslip available — September 2026', message: 'Your salary for September 2026 has been paid. Your payslip is now available under Payslips.' };
    expect(resolveHrNavTarget(n)).toBe('/hr/payroll');
  });

  it('routes an investment proof notification to /hr/investment-proofs', () => {
    expect(resolveHrNavTarget({ title: 'Investment proof approved', message: 'Your 80C proof was approved.' })).toBe('/hr/investment-proofs');
  });

  it('routes a tax regime notification to /hr/tax-regime-changes', () => {
    expect(resolveHrNavTarget({ title: 'Tax regime change approved', message: 'Your request to switch regime was approved.' })).toBe('/hr/tax-regime-changes');
  });

  it('routes a document notification to /hr/employee-documents', () => {
    expect(resolveHrNavTarget({ title: 'Document verified', message: 'Your PAN card was verified.' })).toBe('/hr/employee-documents');
  });

  it('routes a support ticket notification to /hr/support-tickets', () => {
    expect(resolveHrNavTarget({ title: 'Support ticket resolved — VPN access', message: 'Your ticket is now resolved.' })).toBe('/hr/support-tickets');
  });

  it('routes a payroll-approval notification to /hr/approvals', () => {
    expect(resolveHrNavTarget({ title: 'Payroll Ready for Your Approval', message: 'September payroll is waiting on your approval.' })).toBe('/hr/approvals');
  });

  it('routes an attendance-review notification to /hr/approvals', () => {
    expect(resolveHrNavTarget({ title: 'Attendance Review Required: 2026-10', message: 'Payroll run 2026-10 attendance requires your review and approval.' })).toBe('/hr/approvals');
  });

  it('routes directly to notification link if within /hr/', () => {
    expect(resolveHrNavTarget({ link: '/hr/attendance-review/42', title: 'Review', message: 'Click to review' })).toBe('/hr/attendance-review/42');
  });

  it('falls back to null (caller defaults to /hr/attendance) for unrecognized content', () => {
    expect(resolveHrNavTarget({ title: 'Welcome', message: 'Hello there.' })).toBeNull();
  });
});

// Bug found 2026-09-08: a manager's own "Payslip available" / "Payroll Ready
// for Your Approval" notifications both always sent the bell-dropdown click
// to /manager/attendance regardless of content — the identical bug shape
// resolveHrNavTarget above was already introduced to fix, just never
// extended to the Manager role.
describe('resolveManagerNavTarget', () => {
  it('routes a payslip notification to /manager/payslips, not /manager/attendance', () => {
    const n = { title: 'Payslip available — September 2026', message: 'Your salary for September 2026 has been paid. Your payslip is now available under Payslips.' };
    expect(resolveManagerNavTarget(n)).toBe('/manager/payslips');
  });

  it('routes a payroll-approval notification to /manager/approvals', () => {
    const n = { title: 'Payroll Ready for Your Approval', message: 'SEP 2026 payroll has been computed and is waiting on your approval (4 department(s)).' };
    expect(resolveManagerNavTarget(n)).toBe('/manager/approvals');
  });

  it('routes a salary approval notification to /manager/approvals', () => {
    expect(resolveManagerNavTarget({ title: 'Salary Approvals Needed', message: 'Please review salary approval for Engineering department.' })).toBe('/manager/approvals');
  });

  // the form that opens 15 days before probation ends, and one HR sent back, are the manager's to fill in
  it('routes a probation review notice to /manager/probation, not the payroll approvals', () => {
    expect(resolveManagerNavTarget({ title: '2 probation reviews to fill in', message: 'Riya (EMP-1): probation ends on 3 Jan 2027.' }))
      .toBe('/manager/probation');
    expect(resolveManagerNavTarget({ title: 'Probation review sent back: Riya', message: 'HR: add examples. Awaiting your approval.' }))
      .toBe('/manager/probation');
  });

  it('routes directly to notification link if within /manager/', () => {
    expect(resolveManagerNavTarget({ link: '/manager/approvals', title: 'Approvals', message: 'Pending' })).toBe('/manager/approvals');
  });

  it('routes an attendance notification to /manager/attendance', () => {
    expect(resolveManagerNavTarget({ title: 'Attendance sync complete', message: 'August attendance has been synced.' })).toBe('/manager/attendance');
  });

  it('falls back to null (caller defaults to /manager/attendance) for unrecognized content', () => {
    expect(resolveManagerNavTarget({ title: 'Welcome', message: 'Hello there.' })).toBeNull();
  });
});

// Compensation requests: the backend (CompensationNotifier) starts every title "Compensation request", and a request that "needs
// approval" must open HR's compensation queue, not the Attendance Approvals page the generic "approval" match would pick.
describe('compensation request notifications', () => {
  it('HR: a request that needs a decision opens the compensation queue, not Attendance Approvals', () => {
    const n = {
      title: 'Compensation request needs approval — raise for Priya',
      message: 'manager1 asked for a raise for Priya (EMP-P) from ₹7,20,000 to ₹9,00,000 a year, from NOV 2026 pay. Reason: Annual review',
    };
    expect(resolveHrNavTarget(n)).toBe('/hr/compensation-requests');
  });

  it('HR: a payment that needs a decision routes the same way', () => {
    expect(resolveHrNavTarget({
      title: 'Compensation request needs approval — performance allowance for Priya',
      message: 'manager1 asked for a performance allowance of ₹40,000 for Priya (EMP-P) in OCT 2026 pay. Reason: Top performer',
    })).toBe('/hr/compensation-requests');
  });

  it('Manager: an approval and a rejection open the manager\'s Compensation page', () => {
    expect(resolveManagerNavTarget({
      title: 'Compensation request approved — raise for Priya', message: 'Approved: a raise for Priya (EMP-P) from ₹7,20,000 to ₹9,00,000 a year, from NOV 2026 pay.',
    })).toBe('/manager/compensation');
    expect(resolveManagerNavTarget({
      title: 'Compensation request rejected — bonus for Priya', message: 'Rejected: a bonus of ₹40,000 for Priya (EMP-P) in OCT 2026 pay. Reason: Outside the bonus policy',
    })).toBe('/manager/compensation');
  });

  it('does not steal other notifications: a payslip and an attendance approval still go where they went', () => {
    expect(resolveHrNavTarget({ title: 'Payslip available', message: 'Your payslip is ready.' })).toBe('/hr/payroll');
    expect(resolveHrNavTarget({ title: 'Payroll Ready for Your Approval', message: 'September payroll is waiting on your approval.' })).toBe('/hr/approvals');
    expect(resolveManagerNavTarget({ title: 'Payroll Ready for Your Approval', message: 'waiting on your approval' })).toBe('/manager/approvals');
  });
});

describe('resolveAdminNavTarget', () => {
  it('routes a profile update request to Approvals, even when its reason mentions payroll approval', () => {
    const n = { title: 'Profile update awaiting your approval — Priya Sharma (EMP-1)', message: 'Priya Sharma (EMP-1) asks to change bankAccountNumber. Reason: needed before payroll approval' };
    expect(resolveAdminNavTarget(n)).toBe('/admin/approvals');
  });

  it('routes a support ticket notification to /admin/support-tickets', () => {
    const n = { title: 'New Support Ticket [PAYROLL] — Missing pay', message: 'Employee EMP-001 raised a PAYROLL ticket: "Missing pay".' };
    expect(resolveAdminNavTarget(n)).toBe('/admin/support-tickets');
  });

  it('routes a support ticket notification with relatedEntityId to /admin/support-tickets?ticket=99', () => {
    const n = { title: 'New Support Ticket [GENERAL] — Help', message: 'Help needed', relatedEntityId: '99' };
    expect(resolveAdminNavTarget(n)).toBe('/admin/support-tickets?ticket=99');
  });

  // An Admin approves nobody's pay (2026-12-14): an old notice about it opens the payroll run, not a page that is gone
  it('routes an old payroll approval notice to /admin/payroll, and any other approval to /admin/approvals', () => {
    expect(resolveAdminNavTarget({ title: 'Payroll Ready for Your Approval', message: 'Pending approval' })).toBe('/admin/payroll');
    expect(resolveAdminNavTarget({ title: 'Payroll approval reopened — OCT 2026', message: 'Your approval (Reports of Demo Admin) is back to Pending' }))
      .toBe('/admin/payroll');
    expect(resolveAdminNavTarget({ title: 'Profile update request', message: 'Pending approval' })).toBe('/admin/approvals');
  });

  it('routes directly to notification link if within /admin/', () => {
    expect(resolveAdminNavTarget({ link: '/admin/reports/monthly', title: 'Report', message: 'Generated' })).toBe('/admin/reports/monthly');
  });

  it('falls back to null (caller defaults to /admin/approvals) for unrecognized content', () => {
    expect(resolveAdminNavTarget({ title: 'System Notice', message: 'Scheduled maintenance tonight.' })).toBeNull();
  });

  // An Admin now has its own compensation queue, so a raise or payment waiting for a decision (or one that was decided) opens it,
  // not Approvals — which the generic "approval" match would pick for "needs approval".
  it('routes a raise or payment that needs a decision to the Admin compensation queue', () => {
    expect(resolveAdminNavTarget({
      title: 'Compensation request needs approval — raise for Priya',
      message: 'manager1 asked for a raise for Priya (EMP-P) from ₹7,20,000 to ₹9,00,000 a year, from NOV 2026 pay. Reason: Annual review',
    })).toBe('/admin/compensation');
    expect(resolveAdminNavTarget({
      title: 'Compensation request approved — bonus for Priya', message: 'Approved: a bonus of ₹40,000 for Priya (EMP-P) in OCT 2026 pay.',
    })).toBe('/admin/compensation');
  });

  // The other Admins are told when the compensation pay structure is changed or confirmed (CompensationNotifier): the structure,
  // and who last changed it and why, is on Settings > Payroll.
  it('routes a change to the compensation pay structure to Settings, even when the reason mentions an approval', () => {
    expect(resolveAdminNavTarget({
      title: 'Compensation request pay structure changed — Spot award (recognition): ₹1,000 to ₹10,000, 4 a year → ₹1,000 to ₹12,000, 6 a year',
      message: 'admin changed the pay structure that managers\' requests are checked against. Reason: Board approval, 9 Nov',
    })).toBe('/admin/settings');
    expect(resolveAdminNavTarget({
      title: 'Compensation request pay structure changed — no figure changed: the pay structure was confirmed as it is',
      message: 'admin changed the pay structure that managers\' requests are checked against. Reason: Reviewed with HR',
    })).toBe('/admin/settings');
  });

  it('leaves the other notices an Admin gets where they went', () => {
    expect(resolveAdminNavTarget({ title: 'Payroll Ready for Your Approval', message: 'Pending approval' })).toBe('/admin/payroll');
    expect(resolveAdminNavTarget({ title: 'New Support Ticket [GENERAL] — Help', message: 'Help needed' })).toBe('/admin/support-tickets');
  });
});

describe('fmtNotificationTime (IST calendar days)', () => {
  const now = new Date('2026-09-30T04:30:00Z'); // 10:00 am IST on 30 Sep
  it('says "Just now" / minutes for recent items', () => {
    expect(fmtNotificationTime('2026-09-30T04:29:50Z', now)).toBe('Just now');
    expect(fmtNotificationTime('2026-09-30T04:15:00Z', now)).toBe('15 min ago');
  });
  it('shows clock time only for the same IST day', () => {
    expect(fmtNotificationTime('2026-09-30T00:30:00Z', now).toLowerCase()).toBe('06:00 am');
  });
  it('marks an item from the previous IST day as Yesterday even if under 24h old', () => {
    // 5:30 pm IST on 29 Sep = 16 h before "now": the old rule showed a bare "05:30 pm".
    expect(fmtNotificationTime('2026-09-29T12:00:00Z', now)).toMatch(/^Yesterday, 05:30/i);
  });
  it('uses IST, not the viewer device zone, to decide the day', () => {
    // 19:00Z on 29 Sep is 00:30 IST on 30 Sep => same day as now, not yesterday.
    expect(fmtNotificationTime('2026-09-29T19:00:00Z', now)).toMatch(/^12:30/);
  });
  it('falls back to days ago, then a date', () => {
    expect(fmtNotificationTime('2026-09-27T04:30:00Z', now)).toBe('3 days ago');
    expect(fmtNotificationTime('2026-09-01T04:30:00Z', now)).toBe('01 Sept');
  });
});
