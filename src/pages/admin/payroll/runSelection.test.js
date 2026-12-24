import { describe, it, expect } from 'vitest';
import { isFuturePeriod, pickAnchorRunId } from './runSelection';

// Runs arrive sorted by cycleStart DESC, exactly as the page sorts them.
const run = (id, periodLabel, cycleStart, cycleEnd, status) =>
    ({ id, periodLabel, cycleStart, cycleEnd, status });

// The live 28 Jul 2026 state: an AUG 2026 run computed ahead of time by the old
// month-suggestion bug, JUN 2026 paid, and JUL 2026 — the cycle actually due —
// never started.
const AUG = run('a', 'AUG 2026', '2026-07-21', '2026-08-20', 'COMPUTED');
const JUN = run('j', 'JUN 2026', '2026-05-21', '2026-06-20', 'PAID');
const JUL_DUE_START = '2026-06-21';

describe('isFuturePeriod', () => {
    it('flags a cycle that starts after the due cycle', () => {
        expect(isFuturePeriod(AUG, JUL_DUE_START)).toBe(true);
    });

    it('does not flag the due cycle itself or older ones', () => {
        const jul = run('x', 'JUL 2026', JUL_DUE_START, '2026-07-20', 'DRAFT');
        expect(isFuturePeriod(jul, JUL_DUE_START)).toBe(false);
        expect(isFuturePeriod(JUN, JUL_DUE_START)).toBe(false);
    });

    it('flags nothing when the due period is unknown', () => {
        expect(isFuturePeriod(AUG, null)).toBe(false);
    });
});

describe('pickAnchorRunId', () => {
    it('does not anchor on a future run — the AUG 2026 regression', () => {
        expect(pickAnchorRunId([AUG, JUN], JUL_DUE_START)).toBe('j');
    });

    it('anchors on the due run once it has been computed', () => {
        const jul = run('x', 'JUL 2026', JUL_DUE_START, '2026-07-20', 'COMPUTED');
        expect(pickAnchorRunId([AUG, jul, JUN], JUL_DUE_START)).toBe('x');
    });

    it('prefers a past run with data over an empty DRAFT for the due period', () => {
        const jul = run('x', 'JUL 2026', JUL_DUE_START, '2026-07-20', 'DRAFT');
        expect(pickAnchorRunId([AUG, jul, JUN], JUL_DUE_START)).toBe('j');
    });

    it('falls back to a DRAFT when no run has data yet', () => {
        const jul = run('x', 'JUL 2026', JUL_DUE_START, '2026-07-20', 'DRAFT');
        expect(pickAnchorRunId([jul], JUL_DUE_START)).toBe('x');
    });

    it('still shows something when every run is in the future', () => {
        expect(pickAnchorRunId([AUG], JUL_DUE_START)).toBe('a');
    });

    it('keeps the old newest-with-data behaviour when the due period is unknown', () => {
        expect(pickAnchorRunId([AUG, JUN], null)).toBe('a');
    });

    it('returns null for an empty or missing list', () => {
        expect(pickAnchorRunId([], JUL_DUE_START)).toBeNull();
        expect(pickAnchorRunId(undefined, JUL_DUE_START)).toBeNull();
    });
});
