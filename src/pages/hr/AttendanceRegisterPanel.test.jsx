import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const get = vi.fn();
vi.mock('../../services/api', () => ({ default: { get: (...a) => get(...a) } }));
vi.mock('../user/AttendanceDaysCard', () => ({
  default: ({ endpoint }) => <div data-testid="card">{endpoint}</div>,
}));

import AttendanceRegisterPanel from './AttendanceRegisterPanel';

const payload = {
  columns: [
    { date: '2026-05-21', dayOfWeek: 4, weekend: false, holiday: null },
    { date: '2026-05-22', dayOfWeek: 5, weekend: false, holiday: null },
    { date: '2026-05-23', dayOfWeek: 6, weekend: true, holiday: null },
  ],
  rows: [
    { employeeId: 'EMP-1', name: 'Asha', basis: 'DAYS', codes: ['P', 'LOP', 'WO'], present: 1, paidLeave: 0, lop: 1 },
    { employeeId: 'EMP-2', name: 'Ravi', basis: 'NOT_RECORDED', codes: [null, null, null], present: 0, paidLeave: 0, lop: 0 },
  ],
  exceptions: [{ employeeId: 'EMP-1', name: 'Asha', date: '2026-05-22', type: 'LOP', label: 'Loss of pay', lop: 1 }],
  warnings: [{ employeeId: 'EMP-2', name: 'Ravi', type: 'DATES_NOT_RECORDED', detail: 'No day-by-day attendance is recorded for this month.' }],
};

describe('AttendanceRegisterPanel', () => {
  beforeEach(() => { get.mockReset(); get.mockResolvedValue({ data: payload }); });

  it('asks for the pay month and lays codes across the cycle; unrecorded stays blank', async () => {
    render(<AttendanceRegisterPanel month={5} year={2026} />);
    await screen.findByText('Asha');
    expect(get).toHaveBeenCalledWith('/hr/attendance-register', { params: { month: 5, year: 2026 } });
    expect(screen.getByText('LOP', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText('Ravi').parentElement.textContent).toContain('dates not recorded');
  });

  it('lists exceptions with the employee and date, and warnings for months without dates', async () => {
    render(<AttendanceRegisterPanel month={5} year={2026} />);
    await screen.findByText('Asha');
    fireEvent.click(screen.getByRole('tab', { name: /Exceptions \(2\)/ }));
    expect(screen.getByText('Loss of pay')).toBeTruthy();
    expect(screen.getByText(/22 May, 2026/)).toBeTruthy();
    expect(screen.getByTestId('attendance-warnings').textContent).toContain('No dates recorded');
  });

  it('opens the employee calendar when a name is clicked', async () => {
    render(<AttendanceRegisterPanel month={5} year={2026} />);
    fireEvent.click(await screen.findByText('Asha'));
    expect(screen.getByTestId('card').textContent).toBe('/hr/employees/EMP-1/attendance-days');
  });

  it('shows an error line when the register cannot be loaded', async () => {
    get.mockRejectedValue(new Error('x'));
    render(<AttendanceRegisterPanel month={5} year={2026} />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Could not load'));
  });
});
