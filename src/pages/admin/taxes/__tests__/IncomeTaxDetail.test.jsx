import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const NEW_PAYLOAD = {
    regime: 'NEW',
    financialYear: '2026-27',
    effectiveYear: '2026-27',
    inherited: false,
    locked: false,
    lockReason: null,
    defaultRegime: 'NEW',
    slabs: [
        { minIncome: 0, maxIncome: 400000, ratePercent: 0 },
        { minIncome: 400001, maxIncome: null, ratePercent: 5 },
    ],
    config: {
        standardDeduction: 75000, rebateMax: 60000, rebateCeiling: 1200000,
        rebateBasis: 'TAXABLE', marginalRelief: true, cessPercent: 4,
    },
};

const OLD_PAYLOAD = {
    ...NEW_PAYLOAD,
    regime: 'OLD',
    slabs: [
        { minIncome: 0, maxIncome: 250000, ratePercent: 0 },
        { minIncome: 250001, maxIncome: null, ratePercent: 20 },
    ],
    config: { ...NEW_PAYLOAD.config, standardDeduction: 50000, rebateMax: 12500 },
};

const getIncomeTax = vi.fn();
const saveIncomeTaxSlabs = vi.fn().mockResolvedValue({});

vi.mock('../api', () => ({
    getIncomeTax: (...a) => getIncomeTax(...a),
    saveIncomeTaxSlabs: (...a) => saveIncomeTaxSlabs(...a),
    saveIncomeTaxConfig: vi.fn().mockResolvedValue({}),
    setDefaultRegime: vi.fn().mockResolvedValue({ message: 'ok' }),
    getDeductions: vi.fn().mockResolvedValue({ deductions: [], locked: false }),
    saveDeductions: vi.fn().mockResolvedValue({}),
    estimateTds: vi.fn().mockResolvedValue({}),
    errorMessage: (e, fallback) => fallback,
    isYearLocked: () => false,
}));

const IncomeTaxDetail = (await import('../IncomeTaxDetail')).default;

/**
 * The composed page, not the leaf components.
 *
 * Every leaf test passed while the real page was dead on arrival: clicking Edit froze it and
 * left duplicated, half-rendered cards. The defect lived in the wiring — IncomeTaxDetail
 * passed `onEditingChange` as an inline closure, the editor listed it as an effect
 * dependency, and the two together looped until React gave up with "Maximum update depth
 * exceeded".
 *
 * A harness that mounts the editor directly cannot see that, because it never supplies the
 * prop. These tests exercise the composition the user actually loads.
 */
describe('IncomeTaxDetail — the composed page responds to its own controls', () => {
    let consoleErrors;

    beforeEach(() => {
        vi.clearAllMocks();
        getIncomeTax.mockImplementation((regime) =>
            Promise.resolve(regime === 'OLD' ? OLD_PAYLOAD : NEW_PAYLOAD));

        // React reports duplicate keys and update-depth blowups through console.error and
        // otherwise carries on, so a test asserting only on visible output can pass while the
        // page is being silently duplicated. Both defects here announced themselves this way
        // and nothing was listening.
        consoleErrors = [];
        vi.spyOn(console, 'error').mockImplementation((...args) => {
            consoleErrors.push(args.join(' '));
        });
    });

    afterEach(() => {
        const fatal = consoleErrors.filter(m =>
            /same key|Maximum update depth|unique "key"/i.test(m));
        vi.restoreAllMocks();
        expect(fatal, `React reported: ${fatal.join(' | ')}`).toEqual([]);
    });

    const slabCards = () => screen.getAllByText(/^Tax Slabs — /);

    it('renders exactly one slab table, not a duplicate', async () => {
        render(<IncomeTaxDetail financialYear="2026-27" />);
        await screen.findByText(/Tax Slabs — New Regime/);
        expect(slabCards()).toHaveLength(1);
    });

    it('Edit opens the ladder for editing instead of freezing the page', async () => {
        render(<IncomeTaxDetail financialYear="2026-27" />);
        await screen.findByText(/Tax Slabs — New Regime/);

        const editButtons = screen.getAllByRole('button', { name: /^Edit$/ });
        expect(() => fireEvent.click(editButtons[0])).not.toThrow();

        await screen.findByRole('button', { name: /Save ladder/i });
        expect(screen.getByLabelText('Slab 1 to')).toHaveValue('4,00,000');
        // Still one card — the loop used to leave a second, half-rendered copy behind.
        expect(slabCards()).toHaveLength(1);
    });

    it('switches from New Regime to Old Regime and loads the Old ladder', async () => {
        render(<IncomeTaxDetail financialYear="2026-27" />);
        await screen.findByText(/Tax Slabs — New Regime/);

        fireEvent.click(screen.getByRole('button', { name: /Old Regime/ }));

        await screen.findByText(/Tax Slabs — Old Regime/);
        expect(getIncomeTax).toHaveBeenCalledWith('OLD', '2026-27');
        // The Old Regime's own figures, not the New Regime's.
        expect(screen.getByText('₹2,50,000')).toBeTruthy();
        expect(screen.queryByText('₹4,00,000')).toBeNull();
    });

    it('warns before discarding an open draft when the regime changes', async () => {
        render(<IncomeTaxDetail financialYear="2026-27" />);
        await screen.findByText(/Tax Slabs — New Regime/);

        fireEvent.click(screen.getAllByRole('button', { name: /^Edit$/ })[0]);
        await screen.findByRole('button', { name: /Save ladder/i });

        fireEvent.click(screen.getByRole('button', { name: /Old Regime/ }));

        // Held at the confirmation — the regime has NOT changed yet.
        await screen.findByText(/Discard your unsaved changes\?/i);
        expect(screen.getByText(/Tax Slabs — New Regime/)).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Keep editing/i }));
        expect(screen.queryByText(/Discard your unsaved changes\?/i)).toBeNull();
        expect(screen.getByRole('button', { name: /Save ladder/i })).toBeTruthy();
    });

    it('discards the draft and switches when the user confirms', async () => {
        render(<IncomeTaxDetail financialYear="2026-27" />);
        await screen.findByText(/Tax Slabs — New Regime/);

        fireEvent.click(screen.getAllByRole('button', { name: /^Edit$/ })[0]);
        await screen.findByRole('button', { name: /Save ladder/i });
        fireEvent.click(screen.getByRole('button', { name: /Old Regime/ }));
        await screen.findByText(/Discard your unsaved changes\?/i);

        fireEvent.click(screen.getByRole('button', { name: /Discard and switch/i }));

        await screen.findByText(/Tax Slabs — Old Regime/);
        // Back in read mode on the Old ladder, with nothing carried over.
        await waitFor(() =>
            expect(screen.queryByRole('button', { name: /Save ladder/i })).toBeNull());
        expect(slabCards()).toHaveLength(1);
    });

    it('switches straight through when there is no open draft', async () => {
        render(<IncomeTaxDetail financialYear="2026-27" />);
        await screen.findByText(/Tax Slabs — New Regime/);

        fireEvent.click(screen.getByRole('button', { name: /Old Regime/ }));

        await screen.findByText(/Tax Slabs — Old Regime/);
        expect(screen.queryByText(/Discard your unsaved changes\?/i)).toBeNull();
    });
});
