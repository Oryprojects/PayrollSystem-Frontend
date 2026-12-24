import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import AttendanceDaysCard from './AttendanceDaysCard';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

// HR and Managers get the same day-by-day card the employee has, pointed at one employee's month, with wording for staff.
describe('AttendanceDaysCard - staff audience (HR / Manager)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks the endpoint it is given, for the month, once (no re-fetch loop from a fresh params object)', async () => {
    api.get.mockResolvedValue({ data: { available: false, reason: 'NOT_RECORDED', month: 'July', year: 2026 } });
    render(<AttendanceDaysCard endpoint="/hr/employees/EMP-1/attendance-days" month={7} year={2026} audience="staff" />);
    await screen.findByTestId('attendance-days-note');
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/hr/employees/EMP-1/attendance-days', { params: { month: 7, year: 2026 } });
  });

  it('tells staff how to get the dates of a totals-only month, not to "ask HR"', async () => {
    api.get.mockResolvedValue({ data: { available: false, reason: 'NOT_RECORDED', month: 'July', year: 2026 } });
    render(<AttendanceDaysCard endpoint="/manager/team/attendance/days/EMP-1" month={7} year={2026} audience="staff" />);
    const note = await screen.findByTestId('attendance-days-note');
    expect(note).toHaveTextContent('load the day-wise attendance sheet');
    expect(note).not.toHaveTextContent('ask HR');
  });

  it('re-asks when the month or the employee changes', async () => {
    api.get.mockResolvedValue({ data: { available: false, reason: 'NOT_RECORDED', month: 'July', year: 2026 } });
    const { rerender } = render(<AttendanceDaysCard endpoint="/manager/team/attendance/days/EMP-1" month={7} year={2026} audience="staff" />);
    await screen.findByTestId('attendance-days-note');
    rerender(<AttendanceDaysCard endpoint="/manager/team/attendance/days/EMP-1" month={8} year={2026} audience="staff" />);
    await screen.findByTestId('attendance-days-note');
    rerender(<AttendanceDaysCard endpoint="/manager/team/attendance/days/EMP-2" month={8} year={2026} audience="staff" />);
    await screen.findByTestId('attendance-days-note');
    expect(api.get.mock.calls.map(c => `${c[0]}|${c[1].params.month}`)).toEqual([
      '/manager/team/attendance/days/EMP-1|7', '/manager/team/attendance/days/EMP-1|8', '/manager/team/attendance/days/EMP-2|8',
    ]);
  });
});
