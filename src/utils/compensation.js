// Compensation rules that need no screen, shared by the manager's Compensation page, HR's request queue and the employee's Salary
// Revisions: what a raise must look like before it is sent, which pay months a payment can go to, and how a request reads. The
// server is the authority on every one of them (CompensationRequestService and ManagerCompensationController); these keep a form
// from sending what would be refused and a list from showing a status the server did not give.
//
// What a request may be comes from the pay structure (CompensationStructure): each request names a pay type, with its own least, most
// and times a year. The server works out every range in rupees for the person (the team rows carry `ranges` and `usageByYear`), so no
// screen does the sums.
import { formatINR } from './formatINR';
import { annualCtcFor, monthlyGrossForCtc, grossAgreesWithCtc } from './salaryStructure';

/** Above this annual CTC (₹10 crore) is treated as a typing mistake. Raises have no percentage cap. */
export const MAX_ANNUAL_CTC = 100000000;

/** The pay type that is the salary of a month the company skipped: it also needs the month it is for. */
export const SKIPPED_SALARY = 'ARREARS_SKIPPED_SALARY';

/** The kinds of payment, and the heading each one's pay types are listed under. */
export const PAYMENT_KINDS = [
  { value: 'BONUS', label: 'Bonus' },
  { value: 'PERFORMANCE_ALLOWANCE', label: 'Performance allowance' },
  { value: 'ARREARS', label: 'Arrears' },
];

/** The pay types of one kind that a manager can ask for, in the order the structure gives them. */
export function typesOfKind(structure, kind) {
  return (Array.isArray(structure?.types) ? structure.types : []).filter((t) => t.kind === kind && t.manual !== false);
}

/** "3% to 20% rise", "₹1,000 to ₹10,000", with how often: the one line that says what a pay type allows. */
export function typeSummary(t) {
  return t ? `${t.rangeText}, ${t.limitText}` : '';
}

/** The adjustment type a payroll line carries -> what a person calls it. (INCENTIVE is the performance allowance.) */
export const ADJUSTMENT_TYPE_LABELS = { BONUS: 'Bonus', INCENTIVE: 'Performance allowance', ARREARS: 'Arrears' };

export const adjustmentTypeLabel = (type) => ADJUSTMENT_TYPE_LABELS[type] || type;

/** "9,00,000" or "₹ 9,00,000" or "900000" -> 900000. '' -> null. Anything else -> NaN. */
export function parseRupees(text) {
  if (text == null) return null;
  const cleaned = String(text).replace(/[₹,\s]/g, '');
  if (cleaned === '') return null;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

/** (next - current) / current as a percentage with two decimals ("25.00"), or null when there is nothing to compare. */
export function percentUp(current, next) {
  const c = Number(current);
  const n = Number(next);
  if (!(c > 0) || !Number.isFinite(n)) return null;
  return (((n - c) * 100) / c).toFixed(2);
}

// Same test payroll uses to tell who is an intern: a title like "Intern" or "Software Internship", not "Internal Auditor".
const INTERN_TITLE = /\bintern(ship)?s?\b/i;

/**
 * Why an intern's move to Full-Time cannot be sent, or '' when it can. Same rules as the server, which checks them again: a Full-Time
 * role, a Monthly Gross that is a whole number and not lower than today's, and an annual CTC that covers twelve months of it.
 */
export function conversionProblem({ role, gross, ctc, currentGross, opts = {} }) {
  const r = String(role || '').trim();
  if (r && INTERN_TITLE.test(r)) return `"${r}" is still an intern title. Enter the Full-Time role.`;
  if (Number.isNaN(gross) || Number.isNaN(ctc)) return 'Enter the amounts as plain numbers.';
  if (gross != null) {
    if (!Number.isInteger(gross) || gross <= 0) return 'Monthly Gross must be a whole number of rupees.';
    if (gross < Number(currentGross)) return `The new Monthly Gross is lower than the current ${formatINR(currentGross)}. A pay cut cannot be recorded here.`;
  }
  if (ctc != null) {
    if (!Number.isInteger(ctc) || ctc <= 0) return 'Annual CTC must be a whole number of rupees.';
    if (gross != null && gross > 0 && !grossAgreesWithCtc(gross, ctc, opts)) {
      return `A Monthly Gross of ${formatINR(gross)} is a CTC of ${formatINR(annualCtcFor(gross, opts))}: (gross + employer PF + ₹1,000 `
        + `health insurance) × 12. Change one of them so they go together.`;
    }
  }
  return '';
}

/**
 * What a raise adds to one month's gross, to the nearest rupee, the way the server sets it on approval: for a record on the
 * company's rule, the new CTC's gross (CTC / 12 less employer PF and ₹1,000 health insurance) less the gross the person is paid
 * on now (or, with none on record, the current CTC's); for one not yet on it, the same proportion of gross to CTC as today. `opts` says whether PF applies and the ceiling is on (ctcOptions in salaryStructure.js).
 */
export function monthlyChange(current, next, monthlyGross, opts = {}) {
  const c = Number(current);
  const n = Number(next);
  const m = Number(monthlyGross);
  if (!Number.isFinite(c) || !Number.isFinite(n)) return 0;
  // a record not yet re-worked to the rule keeps its own proportion of gross to CTC, as the server does
  if (m > 0 && c > 0 && !grossAgreesWithCtc(m, c, opts)) return Math.round((m * n) / c - m);
  const newGross = Number(monthlyGrossForCtc(n, opts)) || 0;
  const nowGross = m > 0 ? m : Number(monthlyGrossForCtc(c, opts)) || 0;
  return Math.round(newGross - nowGross);
}

/**
 * Why this new CTC cannot be sent, or '' if it can. Same rules as the server: a whole-rupee figure, higher than today's, and
 * inside any configured min/max range for the pay type (no built-in percentage cap).
 */
export function raiseProblem(current, next, payType, range) {
  const c = Number(current);
  if (next == null || Number.isNaN(next)) return 'Enter the new annual CTC as a number.';
  if (!Number.isInteger(next)) return 'Annual CTC must be a whole-rupee amount (no paise).';
  if (!(next > c)) return 'The new CTC must be higher than the current one. A pay cut cannot be recorded here.';
  if (next > MAX_ANNUAL_CTC) {
    return 'That annual CTC looks like a typing mistake.';
  }
  // inside the pay type's own range, when the pay type defines a least and/or most
  if (payType && range) {
    if (range.newCtcLow != null) {
      const low = Number(range.newCtcLow);
      if (next < low) return `A raise of ${percentUp(c, next)}% is below the least for ${payType.label}: ${payType.rangeText}, so at least ${formatINR(low)}.`;
    }
    if (range.newCtcHigh != null) {
      const high = Number(range.newCtcHigh);
      if (next > high) return `A raise of ${percentUp(c, next)}% is above the most for ${payType.label}: ${payType.rangeText}, so at most ${formatINR(high)}.`;
    }
  }
  return '';
}

/** The lowest and/or highest new annual CTC a raise of this pay type can reach for this person, or null when uncapped. */
export function raiseRange(person, payType) {
  const r = person?.ranges?.[payType?.code];
  if (!r || (r.newCtcLow == null && r.newCtcHigh == null)) return null;
  const out = {};
  if (r.newCtcLow != null) out.newCtcLow = r.newCtcLow;
  if (r.newCtcHigh != null) out.newCtcHigh = r.newCtcHigh;
  return out;
}

/**
 * The least and most a payment of this pay type can be for this person, in rupees, or null when it is not known yet. The salary of a
 * skipped month depends on the month, so its range is that month's (from the picker); the others come with the person.
 */
export function paymentRange(person, payType, skippedMonth) {
  if (!payType) return null;
  if (payType.code === SKIPPED_SALARY) {
    return skippedMonth ? { low: Number(skippedMonth.least), high: Number(skippedMonth.most) } : null;
  }
  const r = person?.ranges?.[payType.code];
  return r && r.low != null ? { low: Number(r.low), high: Number(r.high) } : null;
}

/** Why this amount is outside the pay type's range, or ''. The same rule the server applies; the server decides. */
export function paymentRangeProblem(amount, range, payType) {
  if (!range || !(amount > 0)) return '';
  if (amount < range.low) return `Below the least for ${payType?.label || 'this pay type'}: at least ${formatINR(range.low)}.`;
  if (amount > range.high) return `Above the most for ${payType?.label || 'this pay type'}: at most ${formatINR(range.high)}.`;
  return '';
}

/** "₹1,000 to ₹10,000" for a range in rupees. */
export function rangeInRupees(range) {
  return range ? `${formatINR(range.low)} to ${formatINR(range.high)}` : '';
}

/**
 * The HR sidebar badge counts requests waiting for a decision and re-reads that count once a minute. When the person deciding
 * is looking at the badge, a minute is too long: the queue page announces each change and the sidebar re-reads at once.
 */
export const COMPENSATION_QUEUE_CHANGED = 'ofps:compensation-queue-changed';

export function announceCompensationQueueChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(COMPENSATION_QUEUE_CHANGED));
}

/** The pay months the server listed (newest first), oldest first. */
export function chronological(months) {
  return [...(Array.isArray(months) ? months : [])].sort((a, b) => String(a.cycleStart).localeCompare(String(b.cycleStart)));
}

/** The months that can still take a one-off payment, oldest first. */
export function paymentMonths(months) {
  return chronological(months).filter((m) => m.payable);
}

/** The earliest month that can still take a payment at or after {@code from} (a cycleStart), or null. */
export function firstPayable(months, from) {
  return chronological(months).find((m) => m.payable && (!from || String(m.cycleStart) >= String(from))) || null;
}

/** The month a form opens on: the earliest one that is still open. */
export function defaultMonth(months) {
  return firstPayable(months);
}

/**
 * What a raise's arrears come to when HR has marked some of the months with no payroll as skipped: each one chosen adds a whole month
 * at the new pay, in the financial year of the month it is for. {@code preview} is the server's arrearsPreview (without any month
 * chosen); {@code chosen} is the cycle starts HR ticked. The server works out the real figure when it approves; this is what the
 * dialog shows while HR is still deciding, built from the server's own numbers, so no tax-year arithmetic is done here.
 *
 * @returns {{ total: number, byYear: Array<{financialYear: string, amount: number, earlierYear: boolean}>, earlier: number }}
 */
export function arrearsWithSkipped(preview, chosen) {
  const whole = Number(preview?.wholeMonthAmount) || 0;
  const byYear = new Map((preview?.byFinancialYear || []).map((y) => [y.financialYear, Number(y.amount)]));
  let total = Number(preview?.total) || 0;
  for (const c of preview?.noRecordCycles || []) {
    if (!(chosen || []).includes(c.cycleStart)) continue;
    total += whole;
    byYear.set(c.financialYear, (byYear.get(c.financialYear) || 0) + whole);
  }
  const payYear = preview?.payFinancialYear || '';
  const years = [...byYear.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([financialYear, amount]) => ({ financialYear, amount, earlierYear: payYear !== '' && financialYear < payYear }));
  return { total, byYear: years, earlier: years.filter((y) => y.earlierYear).reduce((sum, y) => sum + y.amount, 0) };
}

/** "NOV 2025", "NOV 2025 and DEC 2025", "NOV 2025, DEC 2025 and JAN 2026". */
export function joinMonths(labels) {
  if (!Array.isArray(labels) || labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

/**
 * How a pay month reads in a list of months, with the true reason it cannot take a payment when it cannot: a month nobody ran
 * payroll for in OFPS is not "paid", and a run that is signed off but not yet confirmed paid is not either. A server that does not
 * say (no {@code state}) gets the old wording.
 */
export function payMonthOption(m) {
  const base = `${m.label}${m.current ? ' (current)' : ''}`;
  if (m.payable) return base;
  if (m.state === 'NO_RUN') return `${base} — no payroll run`;
  if (m.state === 'SIGNED_OFF') return `${base} — signed off`;
  return `${base} — already paid`;
}

/**
 * For a raise starting in {@code chosen}: what happens to the months from it that are not open. Months that were run and signed off
 * become arrears when HR approves; months OFPS never ran pay nothing at all, and saying so is the point (the dialog used to call them
 * "already paid" and promise arrears for them). '' when the month is still open.
 */
export function raiseMonthNote(months, chosen) {
  if (!chosen || chosen.payable) return '';
  const next = firstPayable(months, chosen.cycleStart);
  const closed = chronological(months).filter((m) => !m.payable && String(m.cycleStart) >= String(chosen.cycleStart));
  const noRun = closed.filter((m) => m.state === 'NO_RUN');
  const withRun = closed.filter((m) => m.state !== 'NO_RUN');
  const parts = [];
  if (noRun.length) {
    const labels = joinMonths(noRun.map((m) => m.label));
    parts.push(`No payroll was run in OFPS for ${labels}, so the raise pays nothing for ${noRun.length > 1 ? 'them' : 'it'}. `
      + `If ${noRun.length > 1 ? 'they were' : 'it was'} paid at the old CTC elsewhere, add the difference by hand.`);
  }
  if (withRun.length) {
    const first = withRun[0].label;
    parts.push(`${first} pay is already closed. The difference for the months already paid, from ${first}, will be worked out `
      + `as arrears when HR approves the raise${next ? `, and paid with ${next.label} pay` : ''}.`);
  }
  return parts.join(' ');
}

/** 1st, 2nd, 3rd, 4th. */
export function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
}

/**
 * Where a person stands against a yearly limit for the financial year of a pay month: how many they already have there
 * ({@code byYear} is what the server sent, e.g. { '2026-27': 1 }), the limit (0 = none), and whether one more is not allowed. The
 * server decides; this only keeps the form from offering what it will refuse and says why.
 */
export function yearlyUse(byYear, month, limit) {
  const year = month?.financialYear || '';
  const count = (byYear && year && Number(byYear[year])) || 0;
  const max = Number(limit) > 0 ? Number(limit) : 0;
  return { year, count, max, full: max > 0 && count >= max };
}

/** The first month in the list that falls in a later financial year than {@code month}: when the next one can start. */
export function firstMonthOfNextYear(months, month) {
  if (!month?.financialYear) return null;
  return chronological(months).find((m) => m.financialYear && m.financialYear > month.financialYear) || null;
}

const TONE = { PENDING: 'warning', APPROVED: 'success', APPLIED: 'success', REJECTED: 'danger', CANCELLED: 'neutral', REVOKED: 'neutral' };

/** How a request reads on the list: { label, tone } with tone one of the Badge tones. */
export function requestStatus(r) {
  const isPayment = r?.kind && r.kind !== 'INCREMENT';
  switch (r?.status) {
    case 'PENDING':
      // nobody decided a payment before its month closed: HR can no longer approve it
      if (isPayment && r.missed) return { label: `Missed — ${r.payMonth} is closed`, tone: 'danger' };
      return { label: 'Waiting for HR', tone: TONE.PENDING };
    case 'APPROVED':
      if (!isPayment) return { label: 'Approved', tone: TONE.APPROVED };
      if (r.missed) return { label: `Missed — ${r.payMonth} is closed`, tone: 'danger' };
      return { label: `HR approved — queued for ${r.payMonth}`, tone: 'info' };
    case 'APPLIED':
      return { label: `In the ${r.payMonth} payroll run`, tone: TONE.APPLIED };
    case 'REJECTED':
      return { label: 'Rejected', tone: TONE.REJECTED };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: TONE.CANCELLED };
    case 'REVOKED':
      return { label: 'Reversed', tone: TONE.REVOKED };
    default:
      return { label: r?.status || '', tone: 'neutral' };
  }
}

/** One line saying what a request is for, without the money formatted (the screen formats it). */
export function requestKindLabel(r) {
  return r?.kind === 'INCREMENT' ? 'Raise' : (r?.kindLabel || r?.kind || '');
}

/** What the request is, by the pay type it names ("Spot award (recognition)"); a request without one by its kind. */
export function requestTypeLabel(r) {
  return r?.payTypeLabel || requestKindLabel(r);
}

/** The month a skipped salary is for: "AUG 2026", or "AUG 2026 to OCT 2026" for arrears that cover several. '' when it is for none. */
export function relatesText(r) {
  if (!r?.relatesTo) return '';
  return !r.relatesFrom || r.relatesFrom === r.relatesTo ? r.relatesTo : `${r.relatesFrom} to ${r.relatesTo}`;
}
