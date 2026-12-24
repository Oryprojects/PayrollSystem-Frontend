/**
 * Shared INR formatter (CLAUDE.md §11 — the one `formatINR(value)` helper; never
 * call `.toLocaleString` ad hoc). Promoted from `features/payroll-setup/utils/`,
 * which now re-exports this file rather than keeping its own copy.
 *
 * @param {number|string|null|undefined} value
 * @param {{ paise?: boolean }} [opts] - when paise=true, show 2 decimals; else whole rupees
 * @returns {string} e.g. "₹45,000" or "₹45,000.50"
 */
export function formatINR(value, opts = {}) {
  const n = typeof value === 'string' ? Number(value) : value;
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: opts.paise ? 2 : 0,
    maximumFractionDigits: opts.paise ? 2 : 0,
  }).format(n);
}

/** Plain number with Indian grouping, no currency symbol. */
export function formatIN(value) {
  const n = typeof value === 'string' ? Number(value) : value;
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-IN').format(n);
}

export default formatINR;
