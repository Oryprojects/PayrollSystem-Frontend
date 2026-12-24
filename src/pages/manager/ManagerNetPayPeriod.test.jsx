import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerPayslips from './ManagerPayslips';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// MGR-DASH-001: the dashboard's Team Net Pay is the last PAID run's total. Team Payslips used to open on today's
// calendar month, so the two totals could never be compared. It now opens on the dashboard's pay month.
describe('ManagerPayslips default period', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/manager/dashboard/stats') {
        return Promise.resolve({ data: { netPayMonth: 'July', netPayYear: 2026, netPayPeriod: 'July 2026', totalNetPay: 350193.55 } });
      }
      if (url === '/manager/team/payslips') {
        return Promise.resolve({ data: [
          { employeeId: 'E1', name: 'Asha', department: 'Eng', hasPayslip: true, grossSalary: '60000.00', netSalary: '50000.55', totalDeductions: '10000', lopDays: 0, status: 'Locked', month: 'July', year: 2026 },
        ] });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('asks for the dashboard\'s pay month, not today\'s calendar month', async () => {
    render(<MemoryRouter><ManagerPayslips /></MemoryRouter>);

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/manager/team/payslips', { params: { month: 7, year: 2026 } }));
    // it must not first fetch the calendar month and then jump
    const calls = api.get.mock.calls.filter(([u]) => u === '/manager/team/payslips');
    expect(calls).toHaveLength(1);
    await waitFor(() => expect(screen.getByText(/Read-only view · July 2026/)).toBeInTheDocument());
  });

  it('falls back to the calendar month when the dashboard stats cannot be loaded', async () => {
    api.get.mockImplementation((url) => (url === '/manager/dashboard/stats'
      ? Promise.reject(new Error('down'))
      : Promise.resolve({ data: [] })));
    render(<MemoryRouter><ManagerPayslips /></MemoryRouter>);

    const now = new Date();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/manager/team/payslips',
      { params: { month: now.getMonth() + 1, year: now.getFullYear() } }));
  });
});
