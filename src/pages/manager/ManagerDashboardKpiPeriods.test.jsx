import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerDashboard from './ManagerDashboard';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('recharts', async (orig) => {
  const actual = await orig();
  return { ...actual, ResponsiveContainer: ({ children }) => <div style={{ width: 400, height: 300 }}>{children}</div> };
});

// MGR-DASH-001: the attendance cards (August) and Team Net Pay (last PAID run, July) are different periods.
// Each card says which one it is, so a reader can match it with the right table or page.
describe('ManagerDashboard KPI periods', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/manager/dashboard/stats') {
        return Promise.resolve({ data: {
          teamSize: 2, presentTotal: 40, absentTotal: 1, lopTotal: 2, attendanceRate: 95.2, pendingSync: 0,
          currentMonth: 'August', attendancePeriod: 'August 2026',
          totalNetPay: 12445.68, payslipsFound: 2, netPayMonth: 'July', netPayYear: 2026, netPayPeriod: 'July 2026',
        } });
      }
      // BuG-001: the Present / Absent / LOP cards add up these rows (20 + 20 present days here)
      if (url === '/manager/team/attendance') return Promise.resolve({ data: [
        { employeeId: 'EMP-1', name: 'Asha Rao', department: 'Engineering', presentDays: 20, absentDays: 0, lopDays: 1, attendanceRate: 95, hasData: true, status: 'Approved' },
        { employeeId: 'EMP-2', name: 'Ravi Kumar', department: 'Engineering', presentDays: 20, absentDays: 1, lopDays: 1, attendanceRate: 95, hasData: true, status: 'Approved' },
      ] });
      return Promise.resolve({ data: [] });
    });
  });

  it('labels the Net Pay card with its own pay month and the attendance cards with the attendance month', async () => {
    render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText('2 payslips · July 2026')).toBeInTheDocument());
    expect(screen.getByText('40 present days · August 2026')).toBeInTheDocument();
    expect(screen.getAllByText('Across team · August 2026').length).toBeGreaterThanOrEqual(2);
  });

  // GAP-D: Team Payslips shows paise, so the dashboard card must too (12,445.68 read as 12,446 before).
  it('shows Team Net Pay to the paisa, like Team Payslips', async () => {
    render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('₹12,445.68')).toBeInTheDocument(), { timeout: 4000 });  // CountUp animates for ~0.9s
  });
});
