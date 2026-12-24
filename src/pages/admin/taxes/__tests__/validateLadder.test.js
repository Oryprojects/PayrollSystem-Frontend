import { describe, it, expect } from 'vitest';
import { validateLadder, toNumber } from '../validateLadder';

/**
 * Client-side mirror of the server's six slab invariants (QA bug TAX-003).
 *
 * These are the checks that stop an admin submitting a broken ladder in the first place.
 * They are NOT the authority — the server re-runs all six before any write — so what is
 * pinned here is that the client agrees with the server about what "broken" means, and
 * that it says so in terms naming the offending slab.
 */

const OPTS = { rateLabel: 'tax rate', rateMax: 100 };

/** The real FY 2025-26 New Regime ladder. */
const validLadder = [
    { min: 0,       max: 400000,  rate: 0 },
    { min: 400001,  max: 800000,  rate: 5 },
    { min: 800001,  max: 1200000, rate: 10 },
    { min: 1200001, max: null,    rate: 15 },
];

describe('validateLadder — the happy path', () => {
    it('accepts a contiguous ladder starting at 0 and ending open-ended', () => {
        expect(validateLadder(validLadder, OPTS)).toBeNull();
    });

    it('accepts a single open-ended slab', () => {
        expect(validateLadder([{ min: 0, max: null, rate: 0 }], OPTS)).toBeNull();
    });

    it('treats an empty-string upper limit as open-ended, the way the input supplies it', () => {
        expect(validateLadder([{ min: 0, max: '', rate: 10 }], OPTS)).toBeNull();
    });

    it('does not care what order the rows arrive in', () => {
        expect(validateLadder([...validLadder].reverse(), OPTS)).toBeNull();
    });
});

describe('validateLadder — SLAB-5, the reported TAX-003 defect', () => {
    it('rejects an overlap and names both boundaries', () => {
        const msg = validateLadder([
            { min: 0,      max: 500000,  rate: 0 },
            { min: 400000, max: null,    rate: 5 },   // starts below the previous ceiling
        ], OPTS);
        expect(msg).toContain('overlap');
        expect(msg).toContain('₹5,00,000');
        expect(msg).toContain('₹4,00,000');
    });

    it('rejects a gap as firmly as an overlap — that income would be charged nothing', () => {
        const msg = validateLadder([
            { min: 0,      max: 400000, rate: 0 },
            { min: 500000, max: null,   rate: 5 },   // ₹4,00,001–₹4,99,999 matches nothing
        ], OPTS);
        expect(msg).toContain('Gap between slabs');
        expect(msg).toContain('charged nothing');
    });

    it('accepts exactly one rupee above the previous ceiling, and rejects zero', () => {
        // A band's `min` is the FIRST rupee taxed at that rate — the off-by-one that
        // produced ₹3,19,799 where ₹3,19,800 was correct.
        expect(validateLadder([
            { min: 0, max: 400000, rate: 0 },
            { min: 400001, max: null, rate: 5 },
        ], OPTS)).toBeNull();

        expect(validateLadder([
            { min: 0, max: 400000, rate: 0 },
            { min: 400000, max: null, rate: 5 },
        ], OPTS)).toContain('overlap');
    });
});

describe('validateLadder — the remaining invariants', () => {
    it('SLAB-1: rejects an empty ladder rather than zeroing the deduction for everyone', () => {
        expect(validateLadder([], OPTS)).toContain('at least one slab');
        expect(validateLadder(null, OPTS)).toContain('at least one slab');
    });

    it('SLAB-2: rejects an inverted band', () => {
        const msg = validateLadder([
            { min: 0, max: 400000, rate: 0 },
            { min: 400001, max: 200000, rate: 5 },
        ], OPTS);
        expect(msg).toContain('Slab 2');
        expect(msg).toContain('must be greater than');
    });

    it('SLAB-3: rejects a ladder that does not start at 0', () => {
        expect(validateLadder([
            { min: 100000, max: 400000, rate: 0 },
            { min: 400001, max: null, rate: 5 },
        ], OPTS)).toContain('must start at 0');
    });

    it('SLAB-4: rejects a ladder with no open-ended slab', () => {
        expect(validateLadder([
            { min: 0, max: 400000, rate: 0 },
            { min: 400001, max: 800000, rate: 5 },
        ], OPTS)).toContain('must be open-ended');
    });

    it('SLAB-4: rejects more than one open-ended slab', () => {
        expect(validateLadder([
            { min: 0, max: null, rate: 0 },
            { min: 400001, max: null, rate: 5 },
        ], OPTS)).toContain('Only one slab may be open-ended');
    });

    it('SLAB-6: rejects a rate outside 0–100 for a percentage ladder', () => {
        expect(validateLadder([{ min: 0, max: null, rate: 140 }], OPTS))
            .toContain('between 0 and 100');
        expect(validateLadder([{ min: 0, max: null, rate: -5 }], OPTS))
            .toContain('cannot be negative');
    });

    it('SLAB-6: a rupee ladder (professional tax) has no upper rate bound', () => {
        // PT is a flat amount, not a percentage — 200 is a normal value, not 200%.
        expect(validateLadder(
            [{ min: 0, max: null, rate: 200 }],
            { rateLabel: 'monthly PT', rateMax: null },
        )).toBeNull();
    });

    it('rejects a missing or non-numeric amount', () => {
        expect(validateLadder([{ min: '', max: null, rate: 5 }], OPTS))
            .toContain("'from' amount is required");
        expect(validateLadder([{ min: 0, max: 'abc', rate: 5 }], OPTS))
            .toContain("'to' is not a number");
        expect(validateLadder([{ min: 0, max: null, rate: '' }], OPTS))
            .toContain('tax rate is required');
    });
});

describe('toNumber', () => {
    it('treats blank as "no upper limit" rather than zero', () => {
        // The distinction the whole open-ended band depends on: blank is null (unbounded),
        // not 0 (a band ending at zero).
        expect(toNumber('')).toBeNull();
        expect(toNumber(null)).toBeNull();
        expect(toNumber(undefined)).toBeNull();
        expect(toNumber(0)).toBe(0);
    });

    it('strips grouping separators pasted in from a spreadsheet', () => {
        expect(toNumber('4,00,000')).toBe(400000);
    });

    it('reports unparseable text as NaN rather than silently zero', () => {
        expect(Number.isNaN(toNumber('abc'))).toBe(true);
    });
});
