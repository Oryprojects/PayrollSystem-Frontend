import { formatTime, formatDate, formatDateTime } from './dateTime';

/**
 * Shared notification helpers used by both the header bell dropdown
 * (NotificationContext) and the full-page Notifications list (UserNotifications).
 * Extracted 2026-08-21 — the two surfaces used to keep independent copies of this
 * logic and had drifted: the bell dropdown ignored notification content entirely
 * and always navigated to a fixed per-role route, while this resolver (which
 * originated on the full page) correctly content-sniffs title/message.
 */

// Map a notification to the employee-portal route it should link to, or null
// if nothing matches (the click then falls back to whatever the caller wants).
export function resolveNavTarget(n) {
  if (n?.link && typeof n.link === 'string' && n.link.startsWith('/employee/')) return n.link;
  const combined = `${n.title || ''} ${n.message || ''}`.toLowerCase();
  const type     = (n.type || '').toLowerCase();

  if (type === 'payroll' || /payslip|pay slip/.test(combined))          return '/employee/payslips';
  if (/salary credited|net salary|credited to your/.test(combined))     return '/employee/payslips';
  if (/tax|tds|declaration|regime/.test(combined))                      return '/employee/tax-declaration';
  if (/attendance|lop|cycle close|present|absent/.test(combined))       return '/employee/attendance';
  // Corrected 2026-08-21 (Help sub-area pass): the note that used to sit here claimed
  // SupportTicketController's self-service side had no route to link to — that was
  // wrong (a grep for "ticket"/"SupportTicket" missed it, since the page/route is
  // named "help", not "ticket"). UserHelp.jsx is live at /employee/help, in the
  // sidebar, and genuinely calls this controller. Without this branch, a ticket-reply
  // notification sent the employee to Attendance (bell dropdown) or did nothing on
  // click (full page). No deep link to the specific ticket is possible yet — the
  // employee lands on the ticket list and has to find it themselves — since neither
  // this resolver nor UserHelp.jsx read the notification's referenceId.
  if (type === 'ticket' || /(?:support\s+)?ticket|helpdesk/.test(combined)) {
    return n?.relatedEntityId ? `/employee/help?ticket=${n.relatedEntityId}` : '/employee/help';
  }
  if (/document (verified|rejected|upload)/.test(combined))             return '/employee/profile';
  if (/profile|update request/.test(combined))                          return '/employee/profile';
  if (/password|login|security/.test(combined))                         return '/employee/settings';

  return null;
}

// Map a notification to the HR-portal route it should link to, or null if
// nothing matches. HR staff can also hold their own Employee record (e.g. a
// demo/dual-role account), so the same PAYSLIP_GENERATED/APPROVAL_REQUESTS/
// TAX_FILING_REMINDERS notifications an employee gets can land in an HR
// inbox too — the bell dropdown previously ignored content entirely for HR
// and always navigated to /hr/attendance (found 2026-09-07: a "Payslip
// available" notification sent an HR user to Attendance instead of Payroll
// Records). Falls back to /hr/attendance to preserve the prior default for
// content this doesn't recognize (e.g. profile-update notices).
export function resolveHrNavTarget(n) {
  if (n?.link && typeof n.link === 'string' && n.link.startsWith('/hr/')) return n.link;
  const combined = `${n.title || ''} ${n.message || ''}`.toLowerCase();
  const type     = (n?.type || '').toLowerCase();

  if (/probation review/.test(combined))                              return '/hr/probation';
  // Before the generic "approval" match below: a compensation request that "needs approval" is HR's queue, not Attendance Approvals.
  if (/compensation request/.test(combined))                          return '/hr/compensation-requests';
  // the morning list of probations ending and appraisals due (HR can also be somebody's Reporting Manager)
  if (/on your team to review/.test(combined))                        return '/hr/compensation-requests';
  if (/payslip|pay slip|salary.*(paid|credited)/.test(combined))      return '/hr/payroll';
  if (/investment proof/.test(combined))                              return '/hr/investment-proofs';
  if (/tax regime/.test(combined))                                    return '/hr/tax-regime-changes';
  if (/salary structure/.test(combined))                              return '/hr/salary-structure-requests';
  if (/document (verified|rejected|upload)/.test(combined))           return '/hr/employee-documents';
  if (type === 'ticket' || /(?:support\s+)?ticket|helpdesk/.test(combined)) {
    return n?.relatedEntityId ? `/hr/support-tickets?ticket=${n.relatedEntityId}` : '/hr/support-tickets';
  }
  if (/approval|awaiting your|pending approval|attendance.*review|review.*attendance/.test(combined)) return '/hr/approvals';
  if (/attendance|lop|cycle close|present|absent|anomaly|sync/.test(combined)) return '/hr/attendance';

  return null;
}

// Map a notification to the Admin-portal route it should link to, or null if
// nothing matches. Falls back to /admin/approvals in caller to preserve prior default.
export function resolveAdminNavTarget(n) {
  if (n?.link && typeof n.link === 'string' && n.link.startsWith('/admin/')) return n.link;
  const combined = `${n.title || ''} ${n.message || ''}`.toLowerCase();
  const type     = (n?.type || '').toLowerCase();

  if (type === 'ticket' || /(?:support\s+)?ticket|helpdesk/.test(combined)) {
    return n?.relatedEntityId ? `/admin/support-tickets?ticket=${n.relatedEntityId}` : '/admin/support-tickets';
  }
  // The other Admins are told when the compensation pay structure is changed or confirmed: the structure and its last change are on
  // Settings > Payroll. Before the generic "approval" match, which the typed reason can trip.
  if (/compensation request pay structure/.test(combined)) return '/admin/settings';
  // Any other compensation request notice an Admin gets is about a request the Admin proposed (HR decides it and tells whoever
  // asked): the Admin follows it on Compensation. The Admin has no decision queue.
  if (/compensation request|on your team to review/.test(combined)) return '/admin/compensation';
  // An employee asked to change a profile field: Approvals. Before the payroll match, which the typed reason can trip.
  if (/profile update/.test(combined)) return '/admin/approvals';
  // An old notice about payroll approval: the Admin approves nobody's pay, so it opens the run itself
  if (/payroll.*approval|approval.*payroll|waiting on your approval/.test(combined)) return '/admin/payroll';
  if (/approval|awaiting your|pending approval/.test(combined)) return '/admin/approvals';
  if (/payslip|pay slip|salary/.test(combined)) return '/admin/payroll';
  if (/attendance|lop|cycle close|present|absent|anomaly|sync/.test(combined)) return '/admin/attendance';
  if (/report/.test(combined)) return '/admin/reports';
  if (/setting/.test(combined)) return '/admin/settings';

  return null;
}

// Map a notification to the Manager-portal route it should link to, or null
// if nothing matches. Same anti-pattern as the pre-fix HR/Employee resolvers
// above, just never extended here: the bell dropdown's manager branch always
// navigated to a hardcoded /manager/attendance regardless of content (found
// 2026-09-08 — a "Payslip available" and a "Payroll Ready for Your Approval"
// notification both sent a manager to Attendance instead of Team Payslips /
// Payroll Approvals). Falls back to /manager/attendance to preserve the prior
// default for content this doesn't recognize, matching resolveHrNavTarget's
// fallback shape. Only covers routes that actually exist under /manager/**
// (see Sidebar.jsx's managerItems) — Manager has no investment-proofs,
// tax-regime-changes, salary-structure-requests, employee-documents or
// support-tickets pages, unlike HR.
export function resolveManagerNavTarget(n) {
  if (n?.link && typeof n.link === 'string' && n.link.startsWith('/manager/')) return n.link;
  const combined = `${n.title || ''} ${n.message || ''}`.toLowerCase();

  // "N probation reviews to fill in", and a review HR sent back: the manager's form, before the generic approval match below
  if (/probation review/.test(combined))                             return '/manager/probation';
  if (/compensation request|on your team to review/.test(combined))  return '/manager/compensation';
  if (/payslip|pay slip|salary.*(paid|credited)/.test(combined))      return '/manager/payslips';
  if (/approval|awaiting your|pending approval|salary.*approval|review.*salary/.test(combined)) return '/manager/approvals';
  if (/attendance|lop|cycle close|present|absent|anomaly|sync/.test(combined)) return '/manager/attendance';
  if (/profile|update request|password|login|security/.test(combined)) return '/manager/profile';

  return null;
}

const istDay = (d) => formatDate(d, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA'); // "2026-09-30"
const dayNumber = (d) => Date.parse(`${istDay(d)}T00:00:00Z`) / 86400000;

/**
 * Time label for a notification's createdAt, judged on IST calendar days (not "within 24h"):
 * a 11 pm notification seen at 9 am the next day used to show a bare "11:00 PM", which reads as
 * today's. `now` is injectable for tests.
 */
export function fmtNotificationTime(isoStr, now = new Date()) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const mins = Math.floor((now - d) / 60000);
  if (mins < 1) return 'Just now'; // also covers a few seconds of client/server clock skew
  if (mins < 60) return `${mins} min ago`;
  const clock = formatTime(d, { hour: '2-digit', minute: '2-digit', hour12: true });
  const days = dayNumber(now) - dayNumber(d);
  if (days <= 0) return clock;
  if (days === 1) return `Yesterday, ${clock}`;
  if (days < 7) return `${days} days ago`;
  const sameYear = istDay(d).slice(0, 4) === istDay(now).slice(0, 4);
  return formatDate(d, sameYear ? { day: '2-digit', month: 'short' } : { day: '2-digit', month: 'short', year: 'numeric' }, 'en-GB');
}

/** Full IST timestamp, for the hover tooltip next to the short label. */
export function fmtNotificationFullTime(isoStr) {
  return formatDateTime(isoStr, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }, 'en-GB');
}
