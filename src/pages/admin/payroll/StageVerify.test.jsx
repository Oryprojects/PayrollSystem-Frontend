import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StageVerify from './StageVerify';
import api from '../../../services/api';
import { usePayrollRun } from '../../../context/PayrollRunContext';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../../context/PayrollRunContext', () => ({ usePayrollRun: vi.fn() }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ADMIN' } }) }));

const row = (id, name, extra) => ({
  id, employeeId: id, employeeName: name, department: 'Engineering', lopDays: 0, grossEarnings: '30000', pf: '1440',
  professionalTax: '200', tds: 0, totalDeductions: '1640', netPay: '28360', employerPf: '1440', employerEsi: '0', ...extra,
});

function serve(rows) {
  usePayrollRun.mockReturnValue({ currentRun: { periodLabel: 'NOV 2026', status: 'COMPUTED' }, runId: 'r1', refreshRun: vi.fn() });
  api.get.mockImplementation((url) => Promise.resolve({ data: { data: url.endsWith('/payroll-register') ? rows : url.endsWith('/computation-summary') ? null : [] } }));
  render(<MemoryRouter><StageVerify /></MemoryRouter>);
}

beforeEach(() => vi.clearAllMocks());

describe('pay run register: employer contributions', () => {
  it('lists Employer PF in its own column with a total, leaving gross, deductions and net as they are', async () => {
    serve([row('E1', 'Asha'), row('E2', 'Ravi')]);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: /Employer PF/ })).toBeTruthy();
    expect(within(table).queryByRole('columnheader', { name: /Employer ESI/ })).toBeNull();
    const totals = within(table).getByText(/Totals \(2 employees\)/).closest('tr').textContent;
    expect(totals).toContain('60,000');   // gross: the employer share is not added to it
    expect(totals).toContain('56,720');   // net: nor taken from it
    expect(totals).toContain('2,880');    // the company's PF for the two
    expect(screen.getByText(/not part of Gross, Total Ded\. or Net Pay/)).toBeTruthy();
  });

  it('adds Employer ESI only when the company pays some', async () => {
    serve([row('E1', 'Asha', { employerEsi: '975' })]);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: /Employer ESI/ })).toBeTruthy();
  });
});

describe('pay run register: bonus, performance allowance and arrears', () => {
  const headers = (table) => within(table).getAllByRole('columnheader').map((h) => h.textContent.replace(/[↕↑↓]/g, '').trim());
  const cells = (tr) => within(tr).getAllByRole('cell').map((c) => c.textContent);
  const rowOf = (table, name) => within(table).getByText(name).closest('tr');

  it('shows each in its own column before Gross, with totals, and a dash for nothing', async () => {
    serve([
      row('E1', 'Asha', { bonus: '2500.00', performanceAllowance: '1000.00', arrears: '0.00', grossEarnings: '33500' }),
      row('E2', 'Ravi', { bonus: '1500.00', performanceAllowance: '0.00', arrears: '0.00', grossEarnings: '31500' }),
    ]);
    const table = await screen.findByRole('table');
    const names = headers(table);
    const at = names.indexOf('Sp Allow');
    expect(names.slice(at, at + 5)).toEqual(['Sp Allow', 'Bonus', 'Perf. Allow', 'Arrears', 'Gross']);

    expect(cells(rowOf(table, 'Asha')).slice(at, at + 5).slice(1)).toEqual(['₹2,500', '₹1,000', '—', '₹33,500']);

    // one cell for every heading, so each total sits under its own
    const totals = cells(within(table).getByText(/Totals \(2 employees\)/).closest('tr'));
    expect(totals.slice(at + 1, at + 5)).toEqual(['₹4,000', '₹1,000', '—', '₹65,000']);
    expect(totals).toHaveLength(names.length);
  });

  it('sorts money by amount, not as text', async () => {
    serve([row('E1', 'Asha', { bonus: '10000.00' }), row('E2', 'Ravi', { bonus: '2500.00' }), row('E3', 'Sana', { bonus: '0.00' })]);
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('columnheader', { name: /Bonus/ }));
    const order = within(table).getAllByRole('row').slice(1, 4).map((tr) => within(tr).getAllByRole('cell')[0].textContent.slice(0, 4));
    expect(order).toEqual(['Sana', 'Ravi', 'Asha']);
  });
});

describe('pay run register: everything needed to check a row', () => {
  const headers = (table) => within(table).getAllByRole('columnheader').map((h) => h.textContent.replace(/[↕↑↓]/g, '').trim());
  const cells = (tr) => within(tr).getAllByRole('cell').map((c) => c.textContent);

  it('runs from the monthly rate and days, through earnings and deductions, to net pay', async () => {
    serve([row('E1', 'Asha', { monthlyGross: '31000.00', cycleDays: 31, paidDays: 30, lopDays: 1, lopAmount: '1000.00', esi: '0.00' })]);
    const table = await screen.findByRole('table');
    const names = headers(table);
    expect(names.slice(0, 6)).toEqual(['Employee', 'Dept', 'Monthly Gross', 'Total Days', 'Paid Days', 'LOP Days']);
    expect(names.slice(names.indexOf('Gross'), names.indexOf('Net Pay') + 1)).toEqual(['Gross', 'PF', 'PT', 'ESI', 'TDS', 'LOP Amt', 'Total Ded.', 'Net Pay']);

    const asha = cells(within(table).getByText('Asha').closest('tr'));
    expect(asha.slice(2, 6)).toEqual(['₹31,000', '31', '30', '1']);
    expect(asha[names.indexOf('LOP Amt')]).toBe('₹1,000');
    expect(names).not.toContain('DA');
  });

  it('shows DA only when a month carries some, and a dash for a month whose rate was never kept', async () => {
    serve([row('E1', 'Asha', { da: '500.00' })]);
    const table = await screen.findByRole('table');
    const names = headers(table);
    expect(names).toContain('DA');
    expect(cells(within(table).getByText('Asha').closest('tr'))[names.indexOf('Monthly Gross')]).toBe('—');
    expect(cells(within(table).getByText(/Totals/).closest('tr'))[names.indexOf('Monthly Gross')]).toBe('—');
  });
});
