import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerPayslips from './ManagerPayslips';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const slip = (id, name, gross, net, lop) => ({
  employeeId: id, name, department: 'Eng', hasPayslip: true, grossSalary: gross, netSalary: net,
  totalDeductions: String(Number(gross) - Number(net)), lopDays: lop, status: 'Locked', payDate: '2026-07-31', month: 'July', year: 2026,
});

// MGR-PAY-004: the Total Net Pay KPI must equal what the rows add up to. Rows were rounded to whole rupees one by one
// while the KPI rounded the sum once, so they could differ; both now show paise and the KPI sums exactly.
describe('ManagerPayslips KPI cards vs the table', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/manager/dashboard/stats') return Promise.resolve({ data: { netPayMonth: 'July', netPayYear: 2026 } });
      if (url === '/manager/team/payslips') {
        return Promise.resolve({ data: [
          slip('E1', 'Asha Rao',  '60000.40', '50000.40', 0),
          slip('E2', 'Ravi Teja', '45000.40', '40000.40', 1.5),
          slip('E3', 'Mira Shah', '30000.40', '25000.40', 0),
          { employeeId: 'E4', name: 'No Slip', department: 'Eng', hasPayslip: false, month: 'July', year: 2026 },
        ] });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('shows money to the paisa and the KPI equals the sum of the rows (no whole-rupee rounding drift)', async () => {
    render(<MemoryRouter><ManagerPayslips /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    // three rows of x.40: whole-rupee rounding would show 50,000 + 40,000 + 25,000 = 1,15,000 against a KPI of 1,15,001
    expect(screen.getByText('₹50,000.40')).toBeInTheDocument();
    expect(screen.getByText('₹40,000.40')).toBeInTheDocument();
    expect(screen.getByText('₹25,000.40')).toBeInTheDocument();
    expect(screen.getByText('₹1,15,001.20')).toBeInTheDocument();                  // Total Net Pay KPI = 50000.40 + 40000.40 + 25000.40
    expect(screen.getByText('₹1,35,001.20')).toBeInTheDocument();                  // Total Gross Pay KPI
    expect(screen.getByText('3 / 4')).toBeInTheDocument();                         // payslips generated
    expect(screen.getAllByText('1.5')).toHaveLength(2);                          // total LOP days: the KPI and Ravi's row
  });

  it('while searching, the KPI cards describe the rows shown and say "(filtered)"', async () => {
    render(<MemoryRouter><ManagerPayslips /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'ravi' } });

    expect(screen.getByText('Total Net Pay (filtered)')).toBeInTheDocument();
    const kpi = screen.getByText('Total Net Pay (filtered)').closest('div').parentElement;
    expect(within(kpi).getByText('₹40,000.40')).toBeInTheDocument();
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
  });
});

// A manager nobody reports to (a second demo manager) was told "No team members found for <month>" and "Payslips appear here
// once HR runs payroll" - wrong on both counts: the endpoint returns a row per team member, payslip or not, so an empty list
// only ever means nobody has them as Reporting Manager. A failed request must not fall into that same message either.
describe('ManagerPayslips with no team, or a failed load', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('says nobody reports to the manager yet, and where HR sets it', async () => {
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === '/manager/team/payslips' ? [] : { netPayMonth: 'September', netPayYear: 2026 },
    }));
    render(<MemoryRouter><ManagerPayslips /></MemoryRouter>);

    expect(await screen.findByText('No one reports to you yet')).toBeInTheDocument();
    expect(screen.getByText(/Reporting Manager/)).toBeInTheDocument();
    expect(screen.queryByText(/No team members found/)).not.toBeInTheDocument();
  });

  it('shows a load error, not the no-team message, when the request fails', async () => {
    api.get.mockImplementation((url) => (url === '/manager/team/payslips'
      ? Promise.reject({ response: { data: { message: 'Server is down' } } })
      : Promise.resolve({ data: { netPayMonth: 'September', netPayYear: 2026 } })));
    render(<MemoryRouter><ManagerPayslips /></MemoryRouter>);

    expect(await screen.findByText("Couldn't load team payslips")).toBeInTheDocument();
    expect(screen.getByText('Server is down')).toBeInTheDocument();
    expect(screen.queryByText('No one reports to you yet')).not.toBeInTheDocument();
  });
});
