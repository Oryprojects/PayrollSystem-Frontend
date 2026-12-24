// How the first month on a revised salary is worded. The server decides which month it is (SalaryRevisedMarker) and sends
// `salaryRevised` for that month only; these only turn it into words. Kept apart from the components that show it so the
// components file exports nothing but components.
import { formatINR } from './formatINR';

/** The tint a register row gets while it is that month, so it stands out in a long list. */
export const REVISED_ROW_BG = '#FFFBEB';

/**
 * "Salary revised: ₹60,000 → ₹75,000 a month, from SEP 2026 pay", or for an intern moved to Full-Time, "Moved to Full-Time: Intern →
 * Software Engineer, ₹15,000 → ₹40,000 a month, from SEP 2026 pay". A raise approved before the Monthly Gross was kept has no
 * amounts, and the sentence leaves them out.
 */
export function salaryRevisedText(revised) {
  return revised ? `${revised.conversion ? 'Moved to Full-Time' : 'Salary revised'}: ${salaryRevisedDetail(revised)}` : '';
}

/**
 * The figures of it without the heading: "Intern → Software Engineer, ₹15,000 → ₹40,000 a month, from SEP 2026 pay". A raise approved
 * after its first months were paid is shown on a later payslip (`firstPaidIn`), and says so: "from JUL 2026 pay (the months before
 * SEP 2026 get the difference as arrears)".
 */
export function salaryRevisedDetail(revised) {
  if (!revised) return '';
  const parts = [];
  if (revised.conversion && revised.oldDesignation && revised.newDesignation) parts.push(`${revised.oldDesignation} → ${revised.newDesignation}`);
  if (revised.oldGross != null && revised.newGross != null) parts.push(`${formatINR(revised.oldGross)} → ${formatINR(revised.newGross)} a month`);
  const late = revised.firstPaidIn && revised.firstPaidIn !== revised.payMonth;
  parts.push(`from ${revised.payMonth} pay${late ? ` (the months before ${revised.firstPaidIn} get the difference as arrears)` : ''}`);
  return parts.join(', ');
}
