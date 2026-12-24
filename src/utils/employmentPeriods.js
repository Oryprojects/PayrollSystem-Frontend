// The lengths an internship and a probation can have, in months, and how they are written. The same lists the server accepts
// (EmploymentPeriods.java): a screen offers nothing the server would refuse.

/** An internship is one of these many months; 3 unless someone chooses otherwise. */
export const INTERNSHIP_MONTHS = [1, 2, 3, 6, 9, 12];
export const DEFAULT_INTERNSHIP_MONTHS = 3;

/** Probation is one of these many months, 0 being "not applicable"; 6 unless someone chooses otherwise. */
export const PROBATION_MONTHS = [0, 1, 2, 3, 6, 9, 12];
export const DEFAULT_PROBATION_MONTHS = 6;

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "3 months", "1 month", "12 months"; nothing recorded is "Not recorded". */
export const monthsLabel = (n) => {
  if (n == null || n === '') return 'Not recorded';
  return `${n} ${Number(n) === 1 ? 'month' : 'months'}`;
};

/** A probation length for a screen: 0 is "Not applicable"; nothing recorded is "Not recorded". */
export const probationLabel = (n) => (Number(n) === 0 && n !== null && n !== '' ? 'Not applicable' : monthsLabel(n));

const parts = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? { y: Number(m[1]), mo: Number(m[2]) - 1, d: Number(m[3]) } : null;
};

/** "2027-02-02" as "2 Feb 2027", read as text so a zone behind UTC cannot move it to the day before; '' when it is not a date. */
export const dayText = (iso) => {
  const p = parts(iso);
  return p ? `${p.d} ${MONTH_ABBR[p.mo]} ${p.y}` : '';
};

/** The day a period of `months` starting on `iso` ends, as "2027-02-02"; a day the month lacks falls back to its last day. '' for no start. */
export const endOfPeriod = (iso, months) => {
  const p = parts(iso);
  if (!p || months == null || months === '') return '';
  const total = p.mo + Number(months);
  const y = p.y + Math.floor(total / 12);
  const mo = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const d = Math.min(p.d, last);
  return `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/**
 * Which length on the probation list a stored end date is, counted from the join date: "0" (not applicable) when there is no end date,
 * the number of months as text when the date is exactly that long after joining, and "custom" for any other day (one HR agreed).
 */
export const probationLengthOf = (joinDate, endDate) => {
  const end = String(endDate || '').slice(0, 10);
  if (!end) return '0';
  const join = String(joinDate || '').slice(0, 10);
  const hit = PROBATION_MONTHS.find((n) => n > 0 && endOfPeriod(join, n) === end);
  return hit == null ? 'custom' : String(hit);
};

// A designation that names an intern ("Intern", "Software Intern", "Summer Internship"); "Internal Auditor" does not.
const INTERN_TITLE = /\bintern(ship)?s?\b/i;

/**
 * Whether someone is an intern: the employment type decides when it names a particular engagement (Intern is one; Part-Time,
 * Contract and Consultant are not). With "Full-Time" or no type, the designation decides. The same rule as the server's
 * EmployeeStatuses.isIntern, so the form shows the internship length for exactly the people the server treats as interns.
 */
export const isIntern = (employmentType, designation) => {
  const type = String(employmentType || '').trim().toLowerCase().replace(/\s+/g, '-');
  if (type === 'intern') return true;
  const unspecified = type === '' || type === 'full-time';
  return unspecified && INTERN_TITLE.test(String(designation || ''));
};
