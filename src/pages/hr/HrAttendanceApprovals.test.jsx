import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HrAttendanceApprovals from './HrAttendanceApprovals';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// HR-APR-001: the Review History time must be the real approval moment, in IST, with the zone written out.
describe('HrAttendanceApprovals — Review History timestamp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/v1/payroll/runs/awaiting-review') return Promise.resolve({ data: { data: [] } });
      if (url === '/v1/payroll/review/history') {
        return Promise.resolve({ data: { data: [
          { runId: 'r1', period: 'AUG 2026', decision: 'Approved', decidedBy: 'hr', decidedAt: '2026-10-05T12:06:07.549Z', notes: '' },
          { runId: 'r2', period: 'JUL 2026', decision: 'Rejected', decidedBy: 'hr', decidedAt: '2026-10-05T12:09:23.688Z',
            reason: 'wrong LOP for two employees', notes: 'Attendance review sent back to DRAFT' },
        ] } });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('shows the approval time in IST and says IST', async () => {
    render(<MemoryRouter><HrAttendanceApprovals /></MemoryRouter>);

    // 12:06 UTC is 05:36 pm IST
    await waitFor(() => expect(screen.getByText('05 Oct 2026, 05:36 pm IST')).toBeInTheDocument());
  });

  // HR-APR-002: a rejection is shown with its true IST time and the comment HR was required to enter.
  it('shows the rejection time in IST and the rejection comment, not only the generic note', async () => {
    render(<MemoryRouter><HrAttendanceApprovals /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText('05 Oct 2026, 05:39 pm IST')).toBeInTheDocument());   // 12:09 UTC
    expect(screen.getByText('Rejected — sent back')).toBeInTheDocument();
    expect(screen.getByText('wrong LOP for two employees')).toBeInTheDocument();
  });
});

// MGR-ATT-003: a manager's flag is a real entry in HR's console, with the employee, period, note and time.
describe('HrAttendanceApprovals — Flagged by managers', () => {
  const flag = (over = {}) => ({
    id: 1, employeeId: 'EMP-DEMO', employeeName: 'Demo Employee', period: 'July 2026', managerEmail: 'manager@oryfolks.com',
    managerNote: 'Present days (31) exceeds total calendar days (22). Please investigate.', status: 'OPEN',
    flaggedAt: '2026-10-06T04:39:04.027Z', ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/v1/payroll/runs/awaiting-review') return Promise.resolve({ data: { data: [] } });
      if (url === '/v1/payroll/review/history') return Promise.resolve({ data: { data: [] } });
      if (url === '/hr/attendance-flags') return Promise.resolve({ data: { data: [flag()] } });
      return Promise.resolve({ data: {} });
    });
    api.post.mockResolvedValue({ data: { data: {} } });
  });

  it('lists an open flag with employee name, period, manager note and the IST timestamp', async () => {
    render(<MemoryRouter><HrAttendanceApprovals /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText('Flagged by managers')).toBeInTheDocument());
    expect(screen.getByText('1 open')).toBeInTheDocument();
    expect(screen.getByText(/Demo Employee/)).toBeInTheDocument();
    expect(screen.getByText(/July 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Present days \(31\) exceeds total calendar days \(22\)\. Please investigate\./)).toBeInTheDocument();
    expect(screen.getByText(/Flagged by manager@oryfolks\.com · 06 Oct 2026, 10:09 am IST/)).toBeInTheDocument();   // 04:39 UTC
  });

  it('resolves a flag with an optional note and reloads the queue', async () => {
    render(<MemoryRouter><HrAttendanceApprovals /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Flagged by managers')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Mark resolved' }));
    fireEvent.change(screen.getByPlaceholderText(/What was done/), { target: { value: 'Sheet typo, corrected' } });
    api.get.mockImplementation((url) => {
      if (url === '/hr/attendance-flags') return Promise.resolve({ data: { data: [flag({ status: 'RESOLVED', resolvedBy: 'hr', resolvedAt: '2026-10-06T05:00:00Z', resolutionNote: 'Sheet typo, corrected' })] } });
      return Promise.resolve({ data: { data: [] } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm resolved' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/attendance-flags/1/resolve', { note: 'Sheet typo, corrected' }));
    await waitFor(() => expect(screen.getByText('0 open')).toBeInTheDocument());
    expect(screen.getByText(/Resolved \(1\)/)).toBeInTheDocument();
  });
});

