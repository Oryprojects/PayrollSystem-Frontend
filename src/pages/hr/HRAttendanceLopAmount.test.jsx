import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HRAttendance from './HRAttendance';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const row = (id, amt) => ({
  employeeId: id, employeeName: `Emp ${id}`, name: `Emp ${id}`, department: 'Engineering',
  presentDays: 19, absentDays: null, lopDays: 1, lopAmount: amt, workingDays: 20, attendancePercentage: 95, hasIssues: true,
});

// GAP-E: LOP Amount is shown to the paisa and the card is the exact sum of the rows. Whole-rupee rounding made
// 3 x 100.40 read 100 + 100 + 100 in the table against 301 on the card.
describe('HR attendance LOP amount', () => {
  it('shows paise and the card equals the sum of the rows', async () => {
    api.get.mockImplementation((url) => {
      if (url.startsWith('/attendance/review-summary')) {
        return Promise.resolve({ data: [row('E1', 100.4), row('E2', 100.4), row('E3', 100.4)] });
      }
      if (url === '/v1/payroll/runs/active') return Promise.resolve({ data: { success: true, data: { month: 'July', year: 2026 } } });
      if (url === '/v1/payroll/runs/last-locked') return Promise.resolve({ data: { success: true, data: null } });
      if (url.startsWith('/attendance/period')) return Promise.resolve({ data: null });
      return Promise.resolve({ data: {} });
    });
    render(<MemoryRouter><HRAttendance /></MemoryRouter>);

    await waitFor(() => expect(screen.getAllByText('₹100.40')).toHaveLength(3));
    expect(screen.getByText('₹301.20')).toBeInTheDocument();
  });
});
