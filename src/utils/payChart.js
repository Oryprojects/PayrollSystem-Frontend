// The dashboard's "net pay by month" bars: the last six CALENDAR months up to the latest payslip, a month with no payslip kept as an
// empty slot instead of dropped from the axis (plotting "the six latest payslips" next to each other hid a missing month and the
// title still said "6 months"). Fewer months when the first payslip is more recent than that.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const monthIndex = (p) => new Date(`${p.month} 1, 2000`).getMonth();   // NaN for a name that is not a month
const keyOf = (p) => Number(p.year) * 12 + monthIndex(p);

/**
 * @param slips         payslips as the dashboard API sends them: {month: "September", year: 2026, netSalary, grossSalary}, any order
 * @param fallbackGross the employee's gross, used when a payslip carries none, to tell a normal month from one with deductions
 * @returns [{name: "Sep '26", Net: 63000, kind: 'normal' | 'deductions' | 'missing'}] oldest first; [] when there is no payslip
 */
export function buildNetPayChart(slips, fallbackGross = 0) {
  const known = (Array.isArray(slips) ? slips : []).filter((p) => p && p.month && p.year && !Number.isNaN(monthIndex(p)));
  if (!known.length) return [];
  const byKey = new Map(known.map((p) => [keyOf(p), p]));
  const latest = Math.max(...byKey.keys());
  const first = Math.max(latest - 5, Math.min(...byKey.keys()));
  const out = [];
  for (let k = first; k <= latest; k++) {
    const name = `${MONTHS[k % 12]} '${String(Math.floor(k / 12)).slice(2)}`;
    const p = byKey.get(k);
    if (!p) { out.push({ name, Net: 0, kind: 'missing' }); continue; }
    // the amounts are BigDecimal strings from the API; the chart needs numbers
    const gross = Number(p.grossSalary) || Number(fallbackGross) || 0;
    const net = Number(p.netSalary) || 0;
    out.push({ name, Net: net, kind: gross > 0 && net / gross < 0.88 ? 'deductions' : 'normal' });
  }
  return out;
}
