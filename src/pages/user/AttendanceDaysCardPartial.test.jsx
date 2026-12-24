import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import AttendanceDaysCard from './AttendanceDaysCard';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

// A month recorded as totals only, with leave/LOP: the calendar still shows (weekends, holidays) but no working day is guessed.
const payload = {
  available: true, partial: true, month: 'June', year: 2026, cycleStart: '2026-05-21', cycleEnd: '2026-05-25',
  note: 'Only the monthly totals were recorded for this month.',
  fromDays: { present: 2, paidLeave: 0, lop: 1 }, recorded: { present: 2, paidLeave: 0, lop: 1 },
  matchesTotals: true, adjustedByHr: false, derived: false, lopOnNonWorkingDay: false,
  days: [
    { date: '2026-05-21', dayOfWeek: 4, code: null, lop: 0, weekend: false, holiday: null, working: true, employed: true },
    { date: '2026-05-22', dayOfWeek: 5, code: null, lop: 0, weekend: false, holiday: null, working: true, employed: true },
    { date: '2026-05-23', dayOfWeek: 6, code: 'WO', label: 'Week off', lop: 0, weekend: true, holiday: null, working: false, employed: true },
    { date: '2026-05-24', dayOfWeek: 7, code: 'WO', label: 'Week off', lop: 0, weekend: true, holiday: null, working: false, employed: true },
    { date: '2026-05-25', dayOfWeek: 1, code: null, lop: 0, weekend: false, holiday: null, working: true, employed: true },
  ],
};

describe('AttendanceDaysCard - totals-only month', () => {
  it('shows the calendar with the recorded totals and a note, working days left blank, and no "No loss-of-pay day" claim', async () => {
    api.get.mockResolvedValue({ data: payload });
    render(<AttendanceDaysCard month={6} year={2026} />);

    const card = await screen.findByTestId('attendance-days');
    expect(within(card).getAllByTestId('day-cell')).toHaveLength(5);
    expect(screen.getByTestId('attendance-days-totals').textContent).toContain('Recorded for this month');
    expect(screen.getByTestId('attendance-days-totals').textContent).toContain('LOP 1');
    expect(screen.getByTestId('attendance-days-partial').textContent).toContain('Only the monthly totals');
    const cells = within(card).getAllByTestId('day-cell');
    expect(cells.map((c) => c.dataset.code)).toEqual(['', '', 'WO', 'WO', '']);
    expect(screen.queryByTestId('attendance-days-lop')).toBeNull();
  });
});
