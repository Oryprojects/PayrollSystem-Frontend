import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import SlabLadderEditor from '../SlabLadderEditor';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

/**
 * The editor keeps its draft in local state, which is fine until the thing being edited
 * changes underneath it.
 *
 * Reported from the browser: open Edit on the New Regime ladder, switch to Old Regime, and
 * the New Regime's edited rows were still on screen under the Old Regime's heading — because
 * changing regime only refetched, it did not remount the editor. Saving from there would
 * have written one regime's rates into the other.
 *
 * The fix is `key={regime}` in IncomeTaxDetail. These tests pin the behaviour that key
 * produces, so a future refactor that drops it fails here rather than in production.
 */

const NEW_SLABS = [
    { min: 0, max: 400000, rate: 0 },
    { min: 400001, max: null, rate: 5 },
];

const OLD_SLABS = [
    { min: 0, max: 250000, rate: 0 },
    { min: 250001, max: null, rate: 20 },
];

/** Mirrors how IncomeTaxDetail mounts the editor, including the regime key. */
const Harness = ({ keyed = true }) => {
    const [regime, setRegime] = useState('NEW');
    const slabs = regime === 'NEW' ? NEW_SLABS : OLD_SLABS;
    const props = {
        title: `Tax Slabs — ${regime}`,
        slabs,
        rateLabel: 'Tax Rate',
        rateSuffix: '%',
        rateMax: 100,
        onSave: vi.fn().mockResolvedValue(undefined),
    };
    return (
        <>
            <button onClick={() => setRegime(r => (r === 'NEW' ? 'OLD' : 'NEW'))}>switch regime</button>
            {/* Written as two branches rather than a spread `key`, which React warns about. */}
            {keyed
                ? <SlabLadderEditor key={regime} {...props} />
                : <SlabLadderEditor {...props} />}
        </>
    );
};

const amountInputs = () => screen.queryAllByLabelText(/Slab \d+ (from|to)$/);
const isEditing = () => screen.queryByRole('button', { name: /Save ladder/i }) !== null;

describe('SlabLadderEditor — a draft must not survive a regime switch', () => {
    beforeEach(() => vi.clearAllMocks());

    it('shows the read-only ladder until Edit is pressed', () => {
        render(<Harness />);
        expect(isEditing()).toBe(false);
        expect(amountInputs()).toHaveLength(0);
        expect(screen.getByText('₹4,00,000')).toBeTruthy();
    });

    it('opens a draft seeded from the stored ladder', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        expect(isEditing()).toBe(true);
        expect(screen.getByLabelText('Slab 1 to')).toHaveValue('4,00,000');
    });

    it('discards an edited draft when the regime changes', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        // Type a value that belongs to neither regime, so its survival is unmistakable.
        fireEvent.focus(screen.getByLabelText('Slab 1 to'));
        fireEvent.change(screen.getByLabelText('Slab 1 to'), { target: { value: '999999' } });
        expect(screen.getByLabelText('Slab 1 to')).toHaveValue('999999');

        fireEvent.click(screen.getByRole('button', { name: 'switch regime' }));

        // Back to read mode, showing the OLD regime's own figures — not the typed draft.
        expect(isEditing()).toBe(false);
        expect(screen.queryByDisplayValue('999999')).toBeNull();
        expect(screen.getByText('₹2,50,000')).toBeTruthy();
        expect(screen.queryByText('₹4,00,000')).toBeNull();
    });

    it('without the key, the stale draft leaks across — the reported defect', () => {
        // Pinning the failure mode itself, so the key is understood as load-bearing rather
        // than tidied away by someone who reads it as noise.
        render(<Harness keyed={false} />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));
        fireEvent.focus(screen.getByLabelText('Slab 1 to'));
        fireEvent.change(screen.getByLabelText('Slab 1 to'), { target: { value: '999999' } });

        fireEvent.click(screen.getByRole('button', { name: 'switch regime' }));

        expect(isEditing()).toBe(true);
        expect(screen.getByLabelText('Slab 1 to')).toHaveValue('999999');
    });

    it('Cancel restores the stored ladder without saving', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));
        fireEvent.change(screen.getByLabelText('Slab 1 to'), { target: { value: '111111' } });
        fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

        expect(isEditing()).toBe(false);
        expect(screen.getByText('₹4,00,000')).toBeTruthy();
    });
});

describe('SlabLadderEditor — onEditingChange must not drive a render loop', () => {
    /**
     * The reported symptom was "Edit button is not functioning": clicking Edit froze the page
     * and left a half-rendered tree with duplicated cards.
     *
     * The cause was this prop. The parent built it inline — `onEditingChange={markDirty('slabs')}`
     * — so it arrived with a new function identity on every render, and it was listed as an
     * effect dependency. The effect therefore re-ran each render; its cleanup wrote `false` and
     * its body wrote `true`; each write re-rendered; React gave up with "Maximum update depth
     * exceeded". Nothing on the page responded after that.
     *
     * These tests pass a deliberately unstable callback, which is the shape that broke it.
     */
    const Unstable = () => {
        const [, force] = useState(0);
        const [count, setCount] = useState(0);
        return (
            <>
                <button onClick={() => force(n => n + 1)}>force render</button>
                <span data-testid="calls">{count}</span>
                <SlabLadderEditor
                    title="Tax Slabs"
                    slabs={NEW_SLABS}
                    rateLabel="Tax Rate"
                    rateSuffix="%"
                    rateMax={100}
                    onSave={vi.fn().mockResolvedValue(undefined)}
                    // New identity every render — exactly what the parent used to do.
                    onEditingChange={(v) => setCount(c => (v ? c + 1 : c))}
                />
            </>
        );
    };

    it('survives an inline callback that changes identity every render', () => {
        render(<Unstable />);
        // If the effect depended on the callback identity this would exhaust the update depth
        // and throw rather than simply entering edit mode.
        expect(() => fireEvent.click(screen.getByRole('button', { name: /Edit/i }))).not.toThrow();
        expect(isEditing()).toBe(true);
    });

    it('reports entering edit exactly once, not once per render', () => {
        render(<Unstable />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));
        expect(screen.getByTestId('calls').textContent).toBe('1');

        // Unrelated parent re-renders must not re-fire it.
        fireEvent.click(screen.getByRole('button', { name: 'force render' }));
        fireEvent.click(screen.getByRole('button', { name: 'force render' }));
        expect(screen.getByTestId('calls').textContent).toBe('1');
    });

    it('still reports the draft closing on Cancel', () => {
        const seen = [];
        render(
            <SlabLadderEditor
                title="Tax Slabs" slabs={NEW_SLABS} rateLabel="Tax Rate" rateSuffix="%" rateMax={100}
                onSave={vi.fn().mockResolvedValue(undefined)}
                onEditingChange={(v) => seen.push(v)}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));
        fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
        expect(seen).toContain(true);
        expect(seen[seen.length - 1]).toBe(false);
    });
});

describe('SlabLadderEditor — band arithmetic while editing', () => {
    it("moves the next band's lower limit when a ceiling changes, keeping the ladder contiguous", () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        fireEvent.change(screen.getByLabelText('Slab 1 to'), { target: { value: '500000' } });

        // The next band must start at the FIRST rupee above the ceiling, not at the ceiling.
        // Off by one here produced ₹3,19,799 where ₹3,19,800 was correct.
        expect(screen.getByLabelText('Slab 2 from')).toHaveValue('5,00,001');
    });

    it('blocks Save while the ladder is invalid', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        // Leave a gap: band 1 ends at 400000, band 2 still starts at 400001 → then break it.
        fireEvent.change(screen.getByLabelText('Slab 2 from'), { target: { value: '600000' } });

        const save = screen.getByRole('button', { name: /Save ladder/i });
        expect(save.hasAttribute('disabled')).toBe(true);
        expect(screen.getByText(/Gap between slabs/i)).toBeTruthy();
    });

    it('adds and removes bands while keeping the top one open-ended', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        fireEvent.click(screen.getByRole('button', { name: /Add slab/i }));
        expect(screen.getAllByLabelText(/Slab \d+ from/)).toHaveLength(3);
        // The new top band is the open-ended one.
        expect(screen.getByLabelText('Slab 3 to')).toHaveValue('');

        fireEvent.click(screen.getByRole('button', { name: 'Remove slab 3' }));
        expect(screen.getAllByLabelText(/Slab \d+ from/)).toHaveLength(2);
        expect(screen.getByLabelText('Slab 2 to')).toHaveValue('');
    });
});

describe('MoneyInput formatting', () => {
    it('groups digits when not focused and shows them bare while typing', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        const to = screen.getByLabelText('Slab 1 to');
        expect(to).toHaveValue('4,00,000');          // at rest: grouped

        fireEvent.focus(to);
        expect(to).toHaveValue('400000');            // focused: bare, so the cursor is stable

        fireEvent.blur(to);
        expect(to).toHaveValue('4,00,000');
    });

    it('strips grouping the user pastes in, so it never reaches state as text', () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

        const to = screen.getByLabelText('Slab 1 to');
        fireEvent.focus(to);
        fireEvent.change(to, { target: { value: '12,00,000' } });
        // "12,00,000" through parseFloat would otherwise become 12.
        expect(to).toHaveValue('1200000');
    });
});
