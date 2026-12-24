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

// BuG-001: "Attendance table and Team summary card data (Absent and LOP) are not matching". The cards used to come from
// /manager/dashboard/stats, a separate reading of the run, so they could drift from the rows the manager can see.
// They now add up the table's own rows.
const STATS = {
  teamSize: 3, presentTotal: 999, absentTotal: 9, lopTotal: 9, attendanceRate: 95.2, pendingSync: 0,
  currentMonth: 'August', attendancePeriod: 'August 2026',
  totalNetPay: 100, payslipsFound: 3, netPayMonth: 'July', netPayYear: 2026, netPayPeriod: 'July 2026',
};

const row = (id, over = {}) => ({
  employeeId: id, name: `Employee ${id}`, department: 'Engineering',
  presentDays: 20, absentDays: 0, lopDays: 0, attendanceRate: 90, hasData: true, status: 'Approved', ...over,
});

function mockApi(attendance) {
  api.get.mockImplementation((url) => {
    if (url === '/manager/dashboard/stats') return Promise.resolve({ data: STATS });
    if (url === '/manager/team/attendance') return attendance instanceof Error ? Promise.reject(attendance) : Promise.resolve({ data: attendance });
    return Promise.resolve({ data: [] });
  });
}

// KpiCard and the summary card both render the value in the element just before its label.
const valueOf = (label) => screen.getByText(label).previousSibling.textContent;

describe('ManagerDashboard Present / Absent / LOP cards', () => {
  beforeEach(() => vi.clearAllMocks());

  it('add up the rows of the table, whatever the stats endpoint says', async () => {
    mockApi([
      row('EMP-1', { presentDays: 18.5, absentDays: 2, lopDays: 1.5 }),
      row('EMP-2', { presentDays: 20, absentDays: 0.5, lopDays: 0 }),
      row('EMP-3', { presentDays: 0, absentDays: 0, lopDays: 0, hasData: false }),
    ]);
    render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);

    await waitFor(() => expect(valueOf('Total Absent')).toBe('2.5'));
    expect(valueOf('Total LOP Days')).toBe('1.5');
    expect(valueOf('Absent Days')).toBe('2.5');
    expect(valueOf('LOP Days')).toBe('1.5');
    expect(valueOf('Present Days')).toBe('38.5');
    expect(screen.getByText('38.5 present days · August 2026')).toBeInTheDocument();
  });

  it('counts a payroll-record fallback row (no absentDays) for its LOP and as no leave days', async () => {
    mockApi([
      row('EMP-1', { absentDays: 1, lopDays: 0 }),
      { employeeId: 'EMP-2', name: 'Employee EMP-2', department: 'Engineering', presentDays: 21, lopDays: 2, attendanceRate: 91, hasData: true, status: 'Paid' },
    ]);
    render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);

    await waitFor(() => expect(valueOf('Total Absent')).toBe('1'));
    expect(valueOf('Total LOP Days')).toBe('2');
    expect(valueOf('Absent Days')).toBe('1');
    expect(valueOf('LOP Days')).toBe('2');
  });

  it('show a dash, not a made-up zero, while the table could not be loaded', async () => {
    mockApi(new Error('boom'));
    render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);

    await waitFor(() => expect(valueOf('Total Absent')).toBe('—'));
    expect(valueOf('Total LOP Days')).toBe('—');
    expect(valueOf('Absent Days')).toBe('—');
    expect(valueOf('LOP Days')).toBe('—');
  });

  it('shows exact decimal totals for half-day absent and LOP without rounding off to integer', async () => {
    mockApi([
      row('EMP-2024-004', { presentDays: 18.5, absentDays: 1.5, lopDays: 0 }),
      row('EMP-2024-001', { presentDays: 19, absentDays: 0, lopDays: 1 }),
      row('EMP-2024-002', { presentDays: 18, absentDays: 0, lopDays: 2 }),
      row('EMP-2024-003', { presentDays: 19.5, absentDays: 0, lopDays: 0.5 }),
      row('EMP-2024-005', { presentDays: 20, absentDays: 0, lopDays: 0 }),
    ]);
    render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);

    await waitFor(() => expect(valueOf('Total Absent')).toBe('1.5'));
    expect(valueOf('Absent Days')).toBe('1.5');
    expect(valueOf('Total LOP Days')).toBe('3.5');
    expect(valueOf('LOP Days')).toBe('3.5');
    expect(valueOf('Present Days')).toBe('95');
  });
});

