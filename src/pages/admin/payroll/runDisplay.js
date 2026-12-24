// Small display helpers the payroll wizard's later steps share (Payment, Finalize), kept out of the component files so the
// components stay components.

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const monthFromAbbr = (word) => MONTH_NAMES.findIndex((m) => m.slice(0, 3).toLowerCase() === String(word).slice(0, 3).toLowerCase());

// "2026-08-31" read as text: new Date("2026-08-31") is midnight UTC, which is still 30 August in a zone behind UTC.
const ymdParts = (value) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return m ? { year: Number(m[1]), monthIndex: Number(m[2]) - 1 } : null;
};

/**
 * The pay month a run is for, as the report and bank-file endpoints want it: { month: 'August', year: 2026 }.
 * The pay date's month first, then the run's label ("AUG 2026"), then the month its cycle ends in. Only if the run names none
 * of them is it today's month - and that last guess used to be the first one tried for a label like "AUG 2026", which the old
 * code could not read (it wanted a full month name), so a run without a pay date quietly downloaded the wrong month.
 */
export function payPeriodOf(run, now = new Date()) {
  const fromPayDate = ymdParts(run?.payDate);
  if (fromPayDate) return { month: MONTH_NAMES[fromPayDate.monthIndex], year: fromPayDate.year };

  const label = /^([A-Za-z]{3,9})\s+(\d{4})$/.exec(String(run?.periodLabel || '').trim());
  if (label) {
    const idx = monthFromAbbr(label[1]);
    if (idx >= 0) return { month: MONTH_NAMES[idx], year: Number(label[2]) };
  }

  const fromCycleEnd = ymdParts(run?.cycleEnd);
  if (fromCycleEnd) return { month: MONTH_NAMES[fromCycleEnd.monthIndex], year: fromCycleEnd.year };

  return { month: MONTH_NAMES[now.getMonth()], year: now.getFullYear() };
}

const STATUS_LABEL = {
  DRAFT: 'Draft',
  ATTENDANCE_REVIEW: 'Attendance review',
  ATTENDANCE_LOCKED: 'Attendance locked',
  PROCESSING: 'Calculating',
  COMPUTED: 'Calculated',
  MANAGER_REVIEW: 'Manager approval',
  APPROVED: 'Approved',
  PAYMENT_INITIATED: 'Payment initiated',
  PAID: 'Paid',
};

/** A run's status in words, never the raw name. */
export const runStatusLabel = (status) => STATUS_LABEL[status] || (status ? String(status) : '—');

/** The day after a cycle ends, as "21 Aug 2026": when the next pay cycle opens. */
export function dayAfter(isoDate) {
  const p = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ''));
  if (!p) return null;
  const d = new Date(Date.UTC(Number(p[1]), Number(p[2]) - 1, Number(p[3]) + 1));
  return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
}

/** "2026-08-31" as "31 Aug 2026" (text only, no zone). */
export function dayLabel(isoDate) {
  const p = ymdParts(isoDate);
  if (!p) return isoDate || '—';
  return `${Number(String(isoDate).slice(8, 10))} ${MONTH_NAMES[p.monthIndex].slice(0, 3)} ${p.year}`;
}

/** Today as "2026-08-31", in the browser's own zone (the same way a date input reads it). */
export const todayText = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/**
 * Is it still before the day this run's payslips are meant to go out? Payslips are emailed on the last working day of the month,
 * which is the run's pay date; before then a send is early. False when the run has no pay date (nothing to compare with).
 */
export function isBeforePayDate(run, today = todayText()) {
  const payDate = String(run?.payDate || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(payDate) && today < payDate;
}

/** A PAN or similar identifier with the middle hidden: "ABCDE1234F" -> "ABC••••34F". */
export function maskId(value) {
  const v = String(value || '');
  if (v.length <= 6) return '•'.repeat(v.length);
  return `${v.slice(0, 3)}${'•'.repeat(v.length - 6)}${v.slice(-3)}`;
}
