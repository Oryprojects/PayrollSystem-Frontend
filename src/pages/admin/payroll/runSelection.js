/* ══════════════════════════════════════════════════════════════════════════
   Which payroll run should a page open on?

   Runs are ordered by cycleStart, so "the newest run" and "the run being paid
   right now" are NOT the same thing: a run created for a period that hasn't
   happened yet sorts above everything and never stops sorting above it.

   That is exactly what went wrong on 28 Jul 2026. The old month-suggestion bug
   (fixed in 4893bda) made the wizard offer AUG 2026 from 21 Jul onward, so an
   AUG 2026 run — cycle 21 Jul → 20 Aug, entirely in the future — was created and
   computed while JUL 2026 (cycle 21 Jun → 20 Jul, pay date 31 Jul) was never
   started. Payroll Management then showed AUG's register as the live payroll.

   The due period itself is NOT computed here: it comes from the backend's
   /v1/payroll/runs/initiate-summary, which owns the pay-date pivot rule
   (PayrollInitiateService.suggestedPayMonth). One rule, one implementation.
   ══════════════════════════════════════════════════════════════════════════ */

// A run at/after COMPUTED has a real register behind it.
export const COMPUTED_PLUS = ['COMPUTED', 'MANAGER_REVIEW', 'APPROVED', 'PAYMENT_INITIATED', 'PAID'];

/** ISO date strings compare correctly as strings — same basis as the list sort. */
const startOf = (run) => String(run?.cycleStart || '');

/**
 * Is this run's cycle later than the one currently due?
 * @param {object} run
 * @param {string|null} dueCycleStart cycleStart of the due period (ISO), or null if unknown.
 */
export function isFuturePeriod(run, dueCycleStart) {
    if (!dueCycleStart || !run?.cycleStart) return false;
    return startOf(run) > String(dueCycleStart);
}

/**
 * Default anchor for the Payroll Management overview.
 *
 * Prefers the latest run that actually has payroll data (never an empty DRAFT,
 * so the page opens on real figures), but only among runs whose cycle has
 * already started. Future runs stay selectable by hand — they just don't get to
 * be the default. If the due period is unknown (the summary call failed) or every
 * run is in the future, fall back to the whole list rather than showing nothing.
 *
 * @param {Array<object>} runs runs sorted by cycleStart DESC.
 * @param {string|null} dueCycleStart cycleStart of the due period (ISO), or null.
 * @returns {string|null} the run id to select.
 */
export function pickAnchorRunId(runs, dueCycleStart) {
    const list = Array.isArray(runs) ? runs : [];
    const dueOrPast = dueCycleStart
        ? list.filter(r => !isFuturePeriod(r, dueCycleStart))
        : list;
    const pool = dueOrPast.length ? dueOrPast : list;
    const withData = pool.find(r => COMPUTED_PLUS.includes(r.status));
    return (withData || pool[0])?.id ?? null;
}
