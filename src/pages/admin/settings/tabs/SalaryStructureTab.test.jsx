import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SalaryStructureTab from './SalaryStructureTab';
import api from '../../../../services/api';

// QA bug SET-010 (RC-6): editing Conveyance auto-balances Special Allowance server-side
// to keep active earnings at 100%, but the PUT response only ever returns the row that
// was directly edited — the UI used to show Special Allowance stuck at its stale value
// until a manual refresh. Fixed by re-fetching the full component list after a successful
// save instead of patching only the edited row in local state.

vi.mock('../../../../services/api', () => ({
  default: { get: vi.fn(), put: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const earning = (id, code, name, percentage) => ({
  id, code, name, componentType: 'EARNING', calcMethod: 'PERCENTAGE_OF_GROSS',
  percentage, fixedAmount: null, statutoryCap: null, statutory: false,
  taxable: true, active: true, displayOrder: id, effectiveFrom: '2026-01-01',
});

const initialComponents = [
  earning(1, 'BASIC', 'Basic Salary', 40),
  earning(2, 'HRA', 'House Rent Allowance', 20),
  earning(3, 'CONVEYANCE', 'Conveyance Allowance', 11.25),
  earning(4, 'MEDICAL', 'Medical Allowance', 6.25),
  earning(5, 'SPECIAL', 'Special Allowance', 22.5),
];

// What the backend actually holds after the PUT: Conveyance edited AND Special
// silently auto-balanced (11.25→12.25 means Special must drop 22.5→21.5).
const rebalancedComponents = initialComponents.map(c =>
  c.code === 'CONVEYANCE' ? { ...c, percentage: 12.25 }
  : c.code === 'SPECIAL' ? { ...c, percentage: 21.5 }
  : c
);

describe('SalaryStructureTab — RC-6 / QA bug SET-010', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updates BOTH the edited component and the auto-balanced Special Allowance after save, without a full-page loading flash', async () => {
    const user = userEvent.setup();
    let componentsCallCount = 0;

    api.get.mockImplementation((url) => {
      if (url.includes('/salary-components/history')) return Promise.resolve({ data: [] });
      if (url.includes('/pt-slabs')) return Promise.resolve({ data: [] });
      if (url.includes('/salary-components')) {
        componentsCallCount += 1;
        // 1st call = initial mount fetch. 2nd call = the post-save refresh this fix adds.
        return Promise.resolve({ data: componentsCallCount === 1 ? initialComponents : rebalancedComponents });
      }
      return Promise.resolve({ data: [] });
    });
    api.put.mockResolvedValue({
      data: { message: 'Component updated successfully', component: { ...initialComponents[2], percentage: 12.25 } },
    });

    render(<SalaryStructureTab />);

    // Initial load renders the stale values.
    await screen.findByText('Conveyance Allowance');
    expect(screen.getByText('11.25%')).toBeInTheDocument();
    expect(screen.getByText('22.5%')).toBeInTheDocument();

    // Edit Conveyance: 11.25 → 12.25.
    const convRow = screen.getByText('Conveyance Allowance').closest('tr');
    await user.click(within(convRow).getByTitle('Edit percentage'));
    const input = within(convRow).getByRole('spinbutton');
    await user.clear(input);
    await user.type(input, '12.25');
    await user.click(within(convRow).getByTitle('Save'));

    // Confirm in the modal.
    await screen.findByText('Confirm Salary Component Change');
    await user.click(screen.getByText('Confirm Change'));

    // Both rows must reflect the server-authoritative post-save state — not just the
    // one the admin directly edited.
    await waitFor(() => {
      expect(screen.getByText('12.25%')).toBeInTheDocument();
      expect(screen.getByText('21.5%')).toBeInTheDocument();
    });
    expect(screen.queryByText('22.5%')).not.toBeInTheDocument(); // stale Special value gone
    expect(screen.queryByText('11.25%')).not.toBeInTheDocument(); // stale Conveyance value gone

    // The post-save refresh must not trigger fetchAll()'s full-page loading state —
    // the table (and its unrelated rows) stays mounted throughout.
    expect(screen.queryByText('Loading salary structure...')).not.toBeInTheDocument();
    expect(screen.getByText('Basic Salary')).toBeInTheDocument();
    expect(screen.getByText('House Rent Allowance')).toBeInTheDocument();

    // Exactly two GETs to /settings/salary-components: mount + the one post-save refresh.
    expect(componentsCallCount).toBe(2);
  });
});
