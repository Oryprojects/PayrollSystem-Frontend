import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UserPayUpdates from './UserPayUpdates';
import api from '../../services/api';
import { toast } from 'sonner';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const raise = (over = {}) => ({
  id: 'REV-10', kind: 'INCREMENT', title: 'Salary increment', payMonth: 'NOV 2026', state: null, amount: null, detail: null,
  oldSalary: '60000.00', newSalary: '75000.00', oldAnnualCtc: '720000.00', newAnnualCtc: '900000.00',
  changedBy: 'hr.priya', recordedAt: '2026-10-19T04:30:00Z', ...over,
});
const edit = (over = {}) => ({
  id: 'REV-11', kind: 'REVISION', title: 'Annual revision', payMonth: null, state: null, amount: null, detail: null,
  oldSalary: '50000', newSalary: '60000', oldAnnualCtc: '600000', newAnnualCtc: '720000',
  changedBy: 'hr.priya', recordedAt: '2026-04-02T05:00:00Z', ...over,
});
const payment = (over = {}) => ({
  id: 'REQ-7', kind: 'BONUS', title: 'Festival bonus (Diwali)', payMonth: 'NOV 2026', state: 'UPCOMING', amount: '10000.00', detail: null,
  oldSalary: null, newSalary: null, oldAnnualCtc: null, newAnnualCtc: null, changedBy: null, recordedAt: '2026-10-18T04:30:00Z', ...over,
});
const arrears = (over = {}) => payment({
  id: 'REQ-8', kind: 'ARREARS', title: 'Arrears from your salary increment', payMonth: 'DEC 2026', amount: '15000.00',
  detail: 'For NOV 2026 to DEC 2026', recordedAt: '2026-10-17T04:30:00Z', ...over,
});

const show = async (rows) => {
  api.get.mockResolvedValue({ data: { data: rows } });
  render(<MemoryRouter><UserPayUpdates /></MemoryRouter>);
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/employee/pay-updates'));
};
const headings = async () => (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent);
const filter = () => screen.getByRole('combobox', { name: 'Show' });

beforeEach(() => { vi.clearAllMocks(); });

describe('Pay Updates (employee) — an approved raise', () => {
  it('is headed "Salary increment" and says from which pay month it applies', async () => {
    await show([raise()]);
    expect(await screen.findByRole('heading', { name: 'Salary increment' })).toBeInTheDocument();
    expect(screen.getByTestId('effective-month')).toHaveTextContent('Applies from NOV 2026 pay');
  });

  it('is on a page called Pay Updates', async () => {
    await show([raise()]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pay Updates' })).toBeInTheDocument();
  });

  it('shows the old and new CTC and the percentage', async () => {
    await show([raise()]);
    expect(await screen.findByText('₹7,20,000')).toBeInTheDocument();
    expect(screen.getByText('₹9,00,000')).toBeInTheDocument();
    expect(screen.getByTestId('increment-pct')).toHaveTextContent('+25.00%');
  });

  it('says when it was recorded and by whom, in IST', async () => {
    await show([raise()]);
    expect(await screen.findByText(/Recorded 19 Oct 2026, 10:00 am IST · by hr\.priya/)).toBeInTheDocument();
  });

  it('shows nothing of a reason, even if an older server still sent one', async () => {
    await show([raise({ reason: 'Keeps threatening to leave', requestId: 41 })]);
    await screen.findByRole('heading', { name: 'Salary increment' });
    expect(screen.queryByText(/threatening/)).not.toBeInTheDocument();
  });
});

describe('Pay Updates (employee) — a profile edit', () => {
  it('keeps the title HR gave it, with no pay month and no percentage badge', async () => {
    await show([edit()]);
    expect(await screen.findByRole('heading', { name: 'Annual revision' })).toBeInTheDocument();
    expect(screen.queryByTestId('effective-month')).not.toBeInTheDocument();
    expect(screen.queryByTestId('increment-pct')).not.toBeInTheDocument();
  });

  it('lists a raise and an edit together, newest first as the server sent them', async () => {
    await show([raise(), edit()]);
    expect(await headings()).toEqual(['Salary increment', 'Annual revision']);
  });
});

describe('Pay Updates (employee) — a bonus, a performance allowance and arrears', () => {
  it('a bonus is headed with its name, says what it is, how much, and that it is coming in its pay month', async () => {
    await show([payment()]);
    expect(await screen.findByRole('heading', { name: 'Festival bonus (Diwali)' })).toBeInTheDocument();
    expect(screen.getByTestId('payment-kind')).toHaveTextContent('Bonus');
    expect(screen.getByTestId('payment-amount')).toHaveTextContent('₹10,000');
    expect(screen.getByTestId('pay-state')).toHaveTextContent('Coming in NOV 2026 pay');
  });

  it('one that is already a line in that month\'s payroll says it is included', async () => {
    await show([payment({ state: 'IN_PAYROLL' })]);
    expect(await screen.findByTestId('pay-state')).toHaveTextContent('Included in NOV 2026 pay');
  });

  it('a performance allowance is named as one', async () => {
    await show([payment({ id: 'REQ-9', kind: 'PERFORMANCE_ALLOWANCE', title: 'Performance allowance' })]);
    expect(await screen.findByTestId('payment-kind')).toHaveTextContent('Performance allowance');
  });

  it('arrears say which months the money is for', async () => {
    await show([arrears()]);
    expect(await screen.findByRole('heading', { name: 'Arrears from your salary increment' })).toBeInTheDocument();
    expect(screen.getByTestId('payment-kind')).toHaveTextContent('Arrears');
    expect(screen.getByTestId('pay-detail')).toHaveTextContent('For NOV 2026 to DEC 2026');
    expect(screen.getByTestId('payment-amount')).toHaveTextContent('₹15,000');
  });

  it('says when it was recorded but never by whom, and shows nothing of a reason', async () => {
    await show([payment({ reason: 'Spot award: covered for the whole team', changedBy: 'manager.ravi' })]);
    expect(await screen.findByText(/Recorded 18 Oct 2026, 10:00 am IST/)).toBeInTheDocument();
    expect(screen.queryByText(/manager\.ravi/)).not.toBeInTheDocument();   // not printed even if a server sent it
    expect(screen.queryByText(/covered for the whole team/)).not.toBeInTheDocument();
  });

  it('a payment is not given a percentage or an old and new figure', async () => {
    await show([payment()]);
    await screen.findByRole('heading', { name: 'Festival bonus (Diwali)' });
    expect(screen.queryByTestId('increment-pct')).not.toBeInTheDocument();
    expect(screen.queryByText('Annual CTC')).not.toBeInTheDocument();
  });
});

describe('Pay Updates (employee) — the filter', () => {
  const everything = () => [raise(), payment(), payment({ id: 'REQ-9', kind: 'PERFORMANCE_ALLOWANCE', title: 'Performance allowance', recordedAt: '2026-10-16T04:30:00Z' }), arrears()];

  it('offers all updates, salary changes, bonuses and allowances, and arrears, each with how many there are', async () => {
    await show(everything());
    await screen.findByRole('heading', { name: 'Salary increment' });

    expect([...filter().options].map((o) => o.textContent)).toEqual([
      'All updates (4)', 'Salary changes (1)', 'Bonuses & allowances (2)', 'Arrears (1)',
    ]);
    expect(filter().value).toBe('ALL');
    expect(await headings()).toHaveLength(4);
  });

  it('bonuses and allowances shows only those', async () => {
    await show(everything());
    await screen.findByRole('heading', { name: 'Salary increment' });
    fireEvent.change(filter(), { target: { value: 'BONUS' } });

    expect(await headings()).toEqual(['Festival bonus (Diwali)', 'Performance allowance']);
  });

  it('arrears shows only arrears, and salary changes only the raise', async () => {
    await show(everything());
    await screen.findByRole('heading', { name: 'Salary increment' });

    fireEvent.change(filter(), { target: { value: 'ARREARS' } });
    expect(await headings()).toEqual(['Arrears from your salary increment']);

    fireEvent.change(filter(), { target: { value: 'SALARY' } });
    expect(await headings()).toEqual(['Salary increment']);
  });

  it('a category with nothing in it says so and offers to show everything again', async () => {
    await show([raise()]);
    await screen.findByRole('heading', { name: 'Salary increment' });
    fireEvent.change(filter(), { target: { value: 'ARREARS' } });

    expect(await screen.findByText('Nothing in arrears yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all updates' }));
    expect(await screen.findByRole('heading', { name: 'Salary increment' })).toBeInTheDocument();
    expect(filter().value).toBe('ALL');
  });
});

describe('Pay Updates (employee) — nothing yet, or a failed load', () => {
  it('an empty page says so and has no filter', async () => {
    await show([]);
    expect(await screen.findByText('No Pay Updates Yet')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Show' })).not.toBeInTheDocument();
  });

  it('a failed load says so, instead of looking like an empty history', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    render(<MemoryRouter><UserPayUpdates /></MemoryRouter>);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not load your pay updates. Please try again.'));
  });
});
