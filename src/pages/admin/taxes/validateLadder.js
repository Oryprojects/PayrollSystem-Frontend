import { INR } from './tokens';

/**
 * The six slab-ladder invariants, checked client-side for immediate feedback.
 *
 * ── This is NOT the authority ────────────────────────────────────────────────
 * The server re-runs every one of these before any write, inside a transaction, and its
 * rejection message — which names the offending slab — is what the user is shown when a
 * save is refused. These checks exist so an admin sees the problem while typing rather
 * than after submitting. If the two ever disagree, the server wins.
 *
 * The wording deliberately mirrors the server's so that the two do not read as different
 * systems telling the user different things.
 *
 * ── QA bug TAX-003 ───────────────────────────────────────────────────────────
 * Overlapping slabs were accepted, and the stored ladder was lost when a save failed. Gaps
 * are rejected as firmly as overlaps here: a gap is the quieter defect — nothing errors, a
 * band of income simply matches no slab and is charged nothing — and it comes from the
 * identical careless edit.
 */

export const toNumber = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = parseFloat(String(v).replace(/,/g, ''));
    return Number.isFinite(n) ? n : NaN;
};

/**
 * @param rows  [{ min, max, rate }] — `max` empty/null means the open-ended top band
 * @param opts  { rateLabel, rateMax } — rateMax is 100 for a percentage, null for rupees
 * @returns     a message describing the first problem found, or null when the ladder is valid
 */
export function validateLadder(rows, { rateLabel = 'rate', rateMax = null } = {}) {
    // SLAB-1 — an empty ladder would silently zero the deduction for everyone.
    if (!rows || !rows.length) return 'A ladder needs at least one slab.';

    for (let i = 0; i < rows.length; i++) {
        const label = `Slab ${i + 1}`;
        const min = toNumber(rows[i].min);
        const max = toNumber(rows[i].max);
        const rate = toNumber(rows[i].rate);

        if (min === null || Number.isNaN(min)) return `${label}: 'from' amount is required.`;
        if (min < 0) return `${label}: 'from' cannot be negative.`;
        if (Number.isNaN(max)) return `${label}: 'to' is not a number.`;
        // SLAB-2 — an inverted band (from 5,00,000 to 4,00,000).
        if (max !== null && max <= min) {
            return `${label}: 'to' (${INR(max)}) must be greater than 'from' (${INR(min)}).`;
        }
        // SLAB-6 — rate sanity.
        if (rate === null || Number.isNaN(rate)) return `${label}: ${rateLabel} is required.`;
        if (rate < 0) return `${label}: ${rateLabel} cannot be negative.`;
        if (rateMax != null && rate > rateMax) {
            return `${label}: ${rateLabel} must be between 0 and ${rateMax} (got ${rate}).`;
        }
    }

    const sorted = [...rows].sort((a, b) => toNumber(a.min) - toNumber(b.min));

    // SLAB-3 — must start at zero, or anything below the floor matches no slab.
    if (toNumber(sorted[0].min) !== 0) {
        return `The first slab must start at 0 — as written, anything below `
             + `${INR(toNumber(sorted[0].min))} would match no slab and be charged nothing.`;
    }

    // SLAB-4 — exactly one open-ended band, and it must be the highest.
    const openEnded = sorted.filter(r => toNumber(r.max) === null);
    if (openEnded.length === 0) {
        return 'The highest slab must be open-ended (leave its upper limit blank), '
             + 'otherwise anything above it is charged nothing.';
    }
    if (openEnded.length > 1) {
        return `Only one slab may be open-ended; ${openEnded.length} are.`;
    }
    if (toNumber(sorted[sorted.length - 1].max) !== null) {
        return 'The open-ended slab must be the highest one.';
    }

    // SLAB-5 — contiguous. A band's `min` is the FIRST rupee taxed at that rate, so the
    // next band starts at the previous one's ceiling plus one. Off-by-one-rupee here
    // produced ₹3,19,799 where ₹3,19,800 was correct.
    for (let i = 0; i < sorted.length - 1; i++) {
        const curMax = toNumber(sorted[i].max);
        const nextMin = toNumber(sorted[i + 1].min);
        const expected = curMax + 1;
        if (nextMin < expected) {
            return `Slab overlap — a slab ends at ${INR(curMax)} but the next starts at `
                 + `${INR(nextMin)}. Anything in between would match two slabs.`;
        }
        if (nextMin > expected) {
            return `Gap between slabs — nothing covers ${INR(expected)} to ${INR(nextMin - 1)}, `
                 + `so that would be charged nothing.`;
        }
    }

    return null;
}
