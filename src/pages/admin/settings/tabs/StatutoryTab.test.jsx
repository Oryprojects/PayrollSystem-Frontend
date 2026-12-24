import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StatutoryTab from './StatutoryTab';
import api from '../../../../services/api';

// Settings > Statutory must explain the whole chain end to end (QA ask, 28-Oct-2026): "where is the explanation of
// Net Pay = Gross Pay - Deductions". The worked example comes from the backend payroll engine, the PT ladder, tax
// configuration and salary split are read live, and the policy switches shown are the real ones.

vi.mock('../../../../services/api', () => ({
  default: { get: vi.fn() },
}));

const overview = {
  defaultRegime: 'NEW',
  professionalTax: {
    effectiveYear: '2026-27',
    slabs: [
      { id: 1, minSalary: 0, maxSalary: 12000, monthlyPt: 0 },
      { id: 2, minSalary: 12001, maxSalary: 25000, monthlyPt: 175 },
      { id: 3, minSalary: 25001, maxSalary: null, monthlyPt: 225 },
    ],
  },
  incomeTax: {
    newConfig: { standardDeduction: 75000, cessPercent: 4 },
    oldConfig: { standardDeduction: 50000 },
  },
};

const earning = (id, code, name, percentage) => ({
  id, code, name, componentType: 'EARNING', percentage, active: true, displayOrder: id,
});
const components = [
  earning(1, 'BASIC', 'Basic Salary', 45),
  earning(2, 'HRA', 'House Rent Allowance', 20),
  earning(3, 'SPECIAL', 'Special Allowance', 35),
];

const example = {
  inputs: {
    monthlyGross: 50000, employmentType: 'Full-Time', status: 'Active', lopDays: 0, taxRegime: 'NEW',
    payMonth: 'November 2026', cycleStart: '2026-10-21', cycleEnd: '2026-11-20',
  },
  earnings: [
    { code: 'BASIC', label: 'Basic Salary', amount: 20000, percentOfGross: 40 },
    { code: 'SPECIAL', label: 'Special Allowance', amount: 30000, percentOfGross: 60, rule: 'Balancing figure, so the lines add up to the gross' },
  ],
  grossPay: 50000,
  deductions: [
    { code: 'PF', label: 'Provident Fund (employee)', amount: 1800, rule: '12% of (Basic + DA); PF wage capped at ₹15,000, so at most ₹1,800 a month' },
    { code: 'ESI', label: 'ESI (employee)', amount: 0, rule: 'Not deducted: ESI is switched off by company policy' },
    { code: 'PT', label: 'Professional Tax', amount: 200, rule: 'Fixed monthly amount for this gross, from the Andhra Pradesh Professional Tax ladder' },
    { code: 'TDS', label: 'Income Tax (TDS)', amount: 0, rule: 'New regime: no tax, annual income is within the rebate limit' },
    { code: 'LOP', label: 'Loss of Pay (LOP)', amount: 0, rule: 'No loss-of-pay days in this example' },
  ],
  totalDeductions: 2000,
  netPay: 48000,
  employer: { pf: 1800, esi: 0, note: 'Employer PF and ESI are shown for information.' },
  lop: { cycleDays: 31, perDayRate: 1612.9 },
  rounding: ['Every payslip line is a whole rupee: paise from .01 to .50 round down, .51 to .99 round up.'],
};

function mockApi({ failOverview = false } = {}) {
  api.get.mockImplementation((url) => {
    if (url.includes('/v1/taxes/overview')) {
      return failOverview ? Promise.reject(new Error('down')) : Promise.resolve({ data: { data: overview } });
    }
    if (url.includes('/settings/salary-components')) return Promise.resolve({ data: components });
    if (url.includes('/net-pay-example')) return Promise.resolve({ data: { data: example } });
    return Promise.resolve({ data: [] });
  });
}

// Wait for the live worked example, so no async state update lands after a test has finished.
const settled = () => screen.findByRole('table', { name: 'Worked example of net pay' }, { timeout: 5000 });

const baseSettings = {
  taxRegime: 'NEW',
  pfApplyStatutoryCeiling: true,
  esiEnabled: false,
  pfDuringProbation: false,
  pfForInterns: false,
  ptDuringProbation: true,
};

describe('StatutoryTab — end-to-end statutory explanation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi();
  });

  it('explains Net Pay = Gross Pay - Total Deductions and what the deductions are', async () => {
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await settled();

    const banner = screen.getByLabelText('Net pay formula');
    expect(within(banner).getByText('Net Pay')).toBeInTheDocument();
    expect(within(banner).getByText('Gross Pay')).toBeInTheDocument();
    expect(within(banner).getByText('Total Deductions')).toBeInTheDocument();
    expect(screen.getByText(/Total Deductions = Provident Fund \+ ESI \+ Professional Tax \+ Income Tax \(TDS\) \+ Loss of Pay \(LOP\)/))
      .toBeInTheDocument();
    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(screen.getByText('Step 2')).toBeInTheDocument();
    expect(screen.getByText('Step 3')).toBeInTheDocument();
    expect(screen.getByText(/Employer PF and ESI are not deducted from the employee and are not part of Net Pay/)).toBeInTheDocument();
  });

  it('shows the worked example the payroll engine produced, line by line, ending in Net Pay', async () => {
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);

    const table = await screen.findByRole('table', { name: 'Worked example of net pay' }, { timeout: 5000 });
    expect(within(table).getByText('Provident Fund (employee)')).toBeInTheDocument();
    expect(within(table).getByText('₹1,800')).toBeInTheDocument();
    expect(within(table).getByText('Total Deductions')).toBeInTheDocument();
    expect(within(table).getByText('₹2,000')).toBeInTheDocument();
    const netRow = within(table).getByText('Net Pay').closest('tr');
    expect(within(netRow).getByText('₹48,000')).toBeInTheDocument();
    expect(within(netRow).getByText('₹50,000 − ₹2,000')).toBeInTheDocument();   // gross - deductions, spelled out
    expect(screen.getByText(/November 2026 cycle/)).toBeInTheDocument();
    expect(screen.getByText(/Employer contributions for this example \(information only\): PF ₹1,800, ESI ₹0/)).toBeInTheDocument();
  });

  it('asks the backend again, with the new inputs, when the gross changes', async () => {
    const user = userEvent.setup();
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await screen.findByRole('table', { name: 'Worked example of net pay' }, { timeout: 5000 });

    const gross = screen.getByLabelText('Monthly gross');
    await user.clear(gross);
    await user.type(gross, '75000');

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/v1/taxes/net-pay-example', {
        params: expect.objectContaining({ monthlyGross: 75000, employmentType: 'FULL_TIME', probation: false, lopDays: 0 }),
      });
    }, { timeout: 3000 });
  });

  it('does not call the backend for an impossible gross and says what is valid instead', async () => {
    const user = userEvent.setup();
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await screen.findByRole('table', { name: 'Worked example of net pay' }, { timeout: 5000 });
    const calls = api.get.mock.calls.filter(([u]) => u.includes('/net-pay-example')).length;

    await user.clear(screen.getByLabelText('Monthly gross'));

    expect(await screen.findByText(/Enter a monthly gross between ₹1 and ₹1,00,00,000/)).toBeInTheDocument();
    expect(api.get.mock.calls.filter(([u]) => u.includes('/net-pay-example')).length).toBe(calls);
  });

  it('reads the Professional Tax ladder live instead of showing a fixed copy', async () => {
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);

    expect(await screen.findByText('₹12,001 – ₹25,000')).toBeInTheDocument();
    expect(screen.getByText('Up to ₹12,000')).toBeInTheDocument();
    expect(screen.getByText('₹25,001 and above')).toBeInTheDocument();
    expect(screen.getByText('₹175')).toBeInTheDocument();
    expect(screen.getByText('₹2,100')).toBeInTheDocument();       // 175 x 12
    expect(screen.getByText(/\(FY 2026-27\)/)).toBeInTheDocument();
  });

  it('falls back to the standard Andhra Pradesh ladder when the live read fails, so the tab is never blank', async () => {
    mockApi({ failOverview: true });
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await settled();

    expect(screen.getByText('Up to ₹15,000')).toBeInTheDocument();
    expect(screen.getByText('₹15,001 – ₹20,000')).toBeInTheDocument();
    expect(screen.getByText('₹20,001 and above')).toBeInTheDocument();
  });

  it('reads the salary split from the Salary Structure tab data', async () => {
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);

    expect(await screen.findByText('45%')).toBeInTheDocument();                // Basic as configured, not the old fixed 40%
    expect(screen.getByText('Special Allowance (balancing)')).toBeInTheDocument();
    expect(screen.getByText('35%')).toBeInTheDocument();
  });

  it('shows who is charged PF from the real policy switches (BuG-003)', async () => {
    const { unmount } = render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await settled();
    const probation = screen.getByText('Employees on probation').closest('tr');
    const interns = screen.getByText('Interns').closest('tr');
    expect(within(probation).getByText('Not deducted')).toBeInTheDocument();
    expect(within(interns).getByText('Not deducted (exempt)')).toBeInTheDocument();
    unmount();

    render(<StatutoryTab settings={{ ...baseSettings, pfDuringProbation: true, pfForInterns: true }} onChange={() => {}} readOnly={false} />);
    await settled();
    const probation2 = screen.getByText('Employees on probation').closest('tr');
    const interns2 = screen.getByText('Interns').closest('tr');
    expect(within(probation2).getByText('Deducted')).toBeInTheDocument();
    expect(within(interns2).getByText('Deducted')).toBeInTheDocument();
  });

  it('says whether the PF wage ceiling and ESI are on, from the settings', async () => {
    const { unmount } = render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await settled();
    expect(screen.getByText(/with the wage capped at ₹15,000/)).toBeInTheDocument();   // the PF card, not the example's rule text
    expect(screen.getByText('not deducted')).toBeInTheDocument();             // ESI strong text, switched off by policy
    unmount();

    render(<StatutoryTab settings={{ ...baseSettings, pfApplyStatutoryCeiling: false, esiEnabled: true }} onChange={() => {}} readOnly={false} />);
    await settled();
    expect(screen.getByText(/no wage ceiling is applied/)).toBeInTheDocument();
    expect(screen.getByText('deducted')).toBeInTheDocument();
  });

  it('covers the rest of the chain: LOP rule, TDS working, employer contributions and the statutory reports', async () => {
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await settled();

    expect(screen.getByText('Gross Pay ÷ cycle days')).toBeInTheDocument();
    expect(screen.getByText(/Absent marked as approved paid leave never reduces pay/)).toBeInTheDocument();
    expect(screen.getByText(/Add 4% health & education cess/)).toBeInTheDocument();
    expect(screen.getByText(/Monthly TDS = annual tax ÷ 12/)).toBeInTheDocument();
    expect(screen.getByText('Employer contributions')).toBeInTheDocument();
    expect(screen.getByText('Statutory reports')).toBeInTheDocument();
    expect(screen.getByText('PF Report')).toBeInTheDocument();
    expect(screen.getByText('Bank File (NEFT)')).toBeInTheDocument();
  });

  it('shows the default tax regime payroll really applies (from the Taxes configuration), not the unused company setting', async () => {
    // company_settings.taxRegime is "OLD" by default but nothing in payroll reads it; the Taxes page says New.
    const { unmount } = render(<StatutoryTab settings={{ ...baseSettings, taxRegime: 'OLD' }} onChange={() => {}} readOnly={false} />);
    await settled();
    const row = screen.getByText('Default Tax Regime').closest('div');
    expect(within(row.parentElement).getByText('New Regime')).toBeInTheDocument();
    expect(screen.getByText(/New Regime \(FY 2025-26\): 0–4L Nil/)).toBeInTheDocument();
    expect(screen.getByText(/to change\s+this default, use the Taxes page/)).toBeInTheDocument();
    // it is no longer an editable control that silently stores a value payroll ignores
    const regimeSelect = screen.getAllByRole('combobox')
      .find((el) => el.querySelector('option[value="NEW"]') && el.querySelector('option[value="OLD"]'));
    expect(regimeSelect).toBeUndefined();
    unmount();

    // and follows the Taxes configuration when that says Old
    api.get.mockImplementation((url) => {
      if (url.includes('/v1/taxes/overview')) return Promise.resolve({ data: { data: { ...overview, defaultRegime: 'OLD' } } });
      if (url.includes('/settings/salary-components')) return Promise.resolve({ data: components });
      if (url.includes('/net-pay-example')) return Promise.resolve({ data: { data: example } });
      return Promise.resolve({ data: [] });
    });
    render(<StatutoryTab settings={baseSettings} onChange={() => {}} readOnly={false} />);
    await settled();
    expect(await screen.findByText('Old Regime')).toBeInTheDocument();
    expect(screen.getByText(/Old Regime: up to ₹2\.5L Nil/)).toBeInTheDocument();
  });
});
