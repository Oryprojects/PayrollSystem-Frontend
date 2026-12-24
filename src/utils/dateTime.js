// All timestamps are shown in Indian Standard Time, whatever timezone the viewer's device is set to.
// The API sends every date-time as a zoned instant ("2026-09-24T04:35:00Z"); these helpers only decide
// how to DISPLAY it. Use them for server timestamps and "now" stamps — not for plain calendar dates
// (those have no time of day and no zone to convert).
export const IST = 'Asia/Kolkata';

const toDate = (value) => (value instanceof Date ? value : new Date(value));
const valid = (d) => d instanceof Date && !Number.isNaN(d.getTime());

/** "24/9/2026, 10:05:00 am" in IST; pass Intl options to shape it. '' for empty/invalid input. */
export function formatDateTime(value, options = {}, locale = 'en-IN') {
  if (value == null || value === '') return '';
  const d = toDate(value);
  return valid(d) ? d.toLocaleString(locale, { timeZone: IST, ...options }) : '';
}

/** Time of day only, in IST. */
export function formatTime(value, options = {}, locale = 'en-IN') {
  if (value == null || value === '') return '';
  const d = toDate(value);
  return valid(d) ? d.toLocaleTimeString(locale, { timeZone: IST, ...options }) : '';
}

/** Calendar date of an instant, in IST (so 00:30 IST is not shown as the previous day). */
export function formatDate(value, options = {}, locale = 'en-IN') {
  if (value == null || value === '') return '';
  const d = toDate(value);
  return valid(d) ? d.toLocaleDateString(locale, { timeZone: IST, ...options }) : '';
}

/**
 * A date and time in IST with the zone written out ("05 Oct 2026, 05:36 pm IST"), for audit-style timestamps
 * (approvals, review history) where "which clock?" must be answerable from the screen itself (HR-APR-001).
 */
export function formatDateTimeIST(value, options = {}, locale = 'en-IN') {
  const text = formatDateTime(value, {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, ...options,
  }, locale);
  return text ? `${text} IST` : '';
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A plain calendar date ("2026-07-31": a pay date, a joining date, a date of birth) as "31 Jul 2026". These carry no time of day
 * and no zone, so they are read as written - `new Date("2026-07-31")` means midnight UTC, which shows as the PREVIOUS day on a
 * device west of UTC. A value that does carry a time (an instant) is shown as its IST calendar date instead.
 */
export function formatCalendarDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }, locale = 'en-IN') {
  if (value == null || value === '') return '';
  if (typeof value === 'string' && CALENDAR_DATE.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(locale, options);
  }
  return formatDate(value, options, locale);
}
