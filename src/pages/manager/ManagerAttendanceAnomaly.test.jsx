import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerAttendance from './ManagerAttendance';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base = { department: 'Eng', absentDays: 0, lopDays: 0, attendanceRate: 100, hasData: true, status: 'Pending',
  periodStatus: 'ATTENDANCE_REVIEW', periodSyncSource: 'EXCEL_UPLOAD', workingDays: 22 };

// UI-MGR-ATT-004
describe('ManagerAttendance — present-days anomaly flag', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: [
      { ...base, employeeId: 'EMP-DEMO', name: 'Demo Person', presentDays: 22, recordedPresentDays: 31, presentExceedsWorkingDays: true },
      { ...base, employeeId: 'EMP-2', name: 'Normal Person', presentDays: 22, recordedPresentDays: 22, presentExceedsWorkingDays: false },
      { ...base, employeeId: 'EMP-3', name: 'Payroll Tier', presentDays: 22 },   // no flag fields at all
    ] });
  });

  it('flags only the inconsistent row, with a tooltip saying what was recorded', async () => {
    render(<MemoryRouter><ManagerAttendance /></MemoryRouter>);
    const demo = (await screen.findByText('Demo Person')).closest('tr');
    const icon = within(demo).getByTestId('present-exceeds-working-days');
    expect(icon).toHaveAttribute('title', 'Present days (31) exceeds the 22 working days of this period. Please verify attendance data.');
    expect(icon).toHaveAttribute('tabindex', '0');   // reachable by keyboard, not only by mouse

    for (const name of ['Normal Person', 'Payroll Tier']) {
      expect(within(screen.getByText(name).closest('tr')).queryByTestId('present-exceeds-working-days')).not.toBeInTheDocument();
    }
    expect(screen.getAllByTestId('present-exceeds-working-days')).toHaveLength(1);
  });
});
