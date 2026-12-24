import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ManagerPayrollSummary from './ManagerPayrollSummary';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

const dept = (department, count, gross, ded, net, lop = 0) => ({
  department, employeeCount: count, totalGross: gross, totalDeductions: ded, totalNet: net, totalLopAmount: '0.00', totalLopDays: lop,
});

// MGR-PAY-001: Total Deductions did not match the sum of the table, and Gross - Deductions = Net did not hold on screen,
// because every number was rounded to whole rupees separately. Shown to the paisa, totals added in paise.
describe('ManagerPayrollSummary — totals reconcile with the table', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/v1/payroll/runs') {
        return Promise.resolve({ data: { data: [{ id: 'r1', periodLabel: 'JUL 2026', status: 'PAID', cycleStart: '2026-06-21', cycleEnd: '2026-07-20' }] } });
      }
      if (url === '/v1/payroll/runs/r1/department-summary') {
        return Promise.resolve({ data: { data: [
          dept('Engineering', 3, '220174.80', '21406.51', '198768.29', 1.5),
          dept('Finance', 1, '66853.20', '14069.43', '52783.77'),
          dept('Sales', 1, '76660.80', '7028.29', '69632.51'),
        ] } });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('shows paise, and each card equals the sum of its column', async () => {
    render(<ManagerPayrollSummary />);
    await waitFor(() => expect(screen.getByText('Engineering')).toBeInTheDocument());

    // row: gross - deductions = net, visibly (220174.80 - 21406.51 = 198768.29)
    expect(screen.getByText('₹2,20,174.80')).toBeInTheDocument();
    expect(screen.getByText('₹21,406.51')).toBeInTheDocument();
    expect(screen.getByText('₹1,98,768.29')).toBeInTheDocument();

    // cards: 21406.51 + 14069.43 + 7028.29 = 42504.23 ; whole-rupee rows would add to 42,505 against a KPI of 42,504
    const card = (label) => screen.getByText(label).previousSibling;
    expect(card('Total Gross').textContent).toBe('₹3,63,688.80');       // 220174.80 + 66853.20 + 76660.80
    expect(card('Total Deductions').textContent).toBe('₹42,504.23');
    expect(card('Total Net Pay').textContent).toBe('₹3,21,184.57');      // 198768.29 + 52783.77 + 69632.51
    expect(card('Total Headcount').textContent).toBe('5');
    // gross - deductions = net also holds for the totals
    expect(363688.80 - 42504.23).toBeCloseTo(321184.57, 2);
  });

  it('says the summary covers the manager\'s direct reports only', async () => {
    render(<ManagerPayrollSummary />);
    await waitFor(() => expect(screen.getByText(/your direct\s+reports only/)).toBeInTheDocument());
    expect(screen.queryByText(/can be larger than the Team Net Pay/)).toBeNull();
  });

  it('opens on the newest computed run, not a newer one still in attendance review', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/v1/payroll/runs') {
        return Promise.resolve({ data: { data: [
          { id: 'r2', periodLabel: 'AUG 2026', status: 'ATTENDANCE_LOCKED', cycleStart: '2026-07-21', cycleEnd: '2026-08-20' },
          { id: 'r1', periodLabel: 'JUL 2026', status: 'PAID', cycleStart: '2026-06-21', cycleEnd: '2026-07-20' },
        ] } });
      }
      if (url === '/v1/payroll/runs/r1/department-summary') {
        return Promise.resolve({ data: { data: [dept('Engineering', 1, '1000.00', '100.00', '900.00')] } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    render(<ManagerPayrollSummary />);
    await waitFor(() => expect(screen.getByText('Engineering')).toBeInTheDocument());
    expect(api.get).toHaveBeenCalledWith('/v1/payroll/runs/r1/department-summary');
  });
});
