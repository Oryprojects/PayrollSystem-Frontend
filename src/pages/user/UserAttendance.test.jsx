import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UserAttendance from './UserAttendance';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const renderPage = () => render(<MemoryRouter><UserAttendance /></MemoryRouter>);

// BUG-005: a period with no records showed 0 / 0 / 0 / "—%" cards above "No records", which read as
// "present 0, absent 0" and contradicted the payslip shown elsewhere. Dashes in those cards were still four cards of
// nothing next to "No records" (reopened), so an empty period now has the message alone.
describe('UserAttendance — empty period', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the not-synced message and NO summary cards at all', async () => {
    api.get.mockResolvedValue({ data: { records: [], summary: { present: 0, paidLeave: 0, lop: 0, total: 0, attendancePercentage: null } } });

    renderPage();

    await waitFor(() => expect(screen.getByText(/No records for/)).toBeInTheDocument());
    expect(screen.getByText(/hasn't been synced yet/)).toBeInTheDocument();
    expect(screen.queryAllByTestId('attendance-kpi')).toHaveLength(0);
    ['Present Days', 'Absent', 'LOP Days', 'Attendance %'].forEach((label) =>
      expect(screen.queryByText(label)).not.toBeInTheDocument());
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
    expect(screen.queryByText('—%')).not.toBeInTheDocument();
  });

  it('shows placeholders, never numbers, while the month is loading', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    // the opening request (no month yet) waits for the gate; the month request that follows answers at once
    api.get.mockImplementation(async (_url, opts) => {
      if (!opts?.params) await gate;
      return { data: { records: [], summary: {} } };
    });

    renderPage();

    // still opening: no cards, no numbers, and no "No records" flash before we know the month
    expect(screen.queryAllByTestId('attendance-kpi')).toHaveLength(0);
    expect(screen.queryByText(/No records for/)).not.toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.getByText(/No records for/)).toBeInTheDocument());
    expect(screen.queryAllByTestId('attendance-kpi')).toHaveLength(0);
  });

  it('shows four cards with the real numbers when the period has a record', async () => {
    api.get.mockResolvedValue({ data: {
      records: [{ month: 'August', year: 2026, presentDays: 21, paidLeaveDays: 0, lopDays: 1, status: 'Locked' }],
      summary: { present: 21, paidLeave: 0, lop: 1, total: 1, attendancePercentage: 95.5 },
    } });

    renderPage();

    await waitFor(() => expect(screen.getAllByTestId('attendance-kpi')).toHaveLength(4));
    expect(screen.getByText('95.5%')).toBeInTheDocument();
  });

  it('shows real numbers and the table when the period has a record', async () => {
    api.get.mockResolvedValue({ data: {
      records: [{ month: 'August', year: 2026, presentDays: 21, paidLeaveDays: 0, lopDays: 1, status: 'Locked' }],
      summary: { present: 21, paidLeave: 0, lop: 1, total: 1, attendancePercentage: 95.5 },
    } });

    renderPage();

    await waitFor(() => expect(screen.getByText('95.5%')).toBeInTheDocument());
    expect(screen.queryByText(/No records for/)).not.toBeInTheDocument();
  });
});

// BUG-008: a month rebuilt from a payslip has LOP days but no paid-leave count. It used to show Absent 0 next to
// LOP 2 as if that were a fact; now Absent is "unknown" ("—") in the card and in the row.
describe('UserAttendance — payslip-derived month (paid leave unknown)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows "—" for Absent in the card and the row, but real numbers for Present and LOP', async () => {
    api.get.mockResolvedValue({ data: {
      records: [{ month: 'May', year: 2026, presentDays: 19, lopDays: 2, status: 'Locked' }],   // no paidLeaveDays
      summary: { present: 19, paidLeave: 0, paidLeaveKnown: false, lop: 2, total: 1, attendancePercentage: 90.5 },
    } });

    renderPage();

    await waitFor(() => expect(screen.getByText('90.5%')).toBeInTheDocument());
    // card + table row both read "—" for Absent
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('19').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(1);
  });

  it('still shows a real Absent count when the month came from a run record', async () => {
    api.get.mockResolvedValue({ data: {
      records: [{ month: 'May', year: 2026, presentDays: 19, paidLeaveDays: 3, lopDays: 2, status: 'Synced' }],
      summary: { present: 19, paidLeave: 3, paidLeaveKnown: true, lop: 2, total: 1, attendancePercentage: 79.2 },
    } });

    renderPage();

    await waitFor(() => expect(screen.getByText('79.2%')).toBeInTheDocument());
    expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('labels the column and card "Absent", never "Absent", and shows halves of paid half-days', async () => {
    api.get.mockResolvedValue({ data: {
      records: [{ month: 'May', year: 2026, presentDays: 20.5, paidLeaveDays: 1.5, lopDays: 1, status: 'Synced' }],
      summary: { present: 20.5, paidLeave: 1.5, paidLeaveKnown: true, lop: 1, total: 1, attendancePercentage: 89.1 },
    } });

    renderPage();

    await waitFor(() => expect(screen.getByText('89.1%')).toBeInTheDocument());
    expect(screen.getAllByText('Absent').length).toBeGreaterThanOrEqual(2);   // card + table header
    expect(screen.getByTestId('absent-note')).toHaveTextContent(/paid leave.*not loss of pay/);
    expect(screen.getAllByText('1.5').length).toBeGreaterThanOrEqual(2);          // card + row
  });
});

// BUG-011: HR/Admin/Manager see a month once it is synced; the employee only after HR locks it. Instead of an
// unexplained empty page, the employee is told it is under review (no numbers are shown).
describe('UserAttendance — month under HR review', () => {
  beforeEach(() => vi.clearAllMocks());

  it('says the month is under HR review and shows no summary cards', async () => {
    api.get.mockResolvedValue({ data: { records: [], underReview: true,
      summary: { present: 0, paidLeave: 0, lop: 0, total: 0, attendancePercentage: null } } });

    renderPage();

    await waitFor(() => expect(screen.getByText(/attendance is under HR review/)).toBeInTheDocument());
    expect(screen.getByText(/appears here once HR confirms it/)).toBeInTheDocument();
    expect(screen.queryByText(/No records for/)).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('attendance-kpi')).toHaveLength(0);
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});

// Opening on the calendar month showed "—" everywhere because attendance only exists for locked cycles.
describe('UserAttendance — opens on the newest month with attendance', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads the newest record first, then shows that month instead of the empty current month', async () => {
    api.get.mockImplementation(async (_url, opts) => {
      const p = opts?.params;
      if (!p) return { data: { records: [{ month: 'August', year: 2026, presentDays: 21, paidLeaveDays: 0, lopDays: 1, status: 'Locked' }], summary: {} } };
      return { data: {
        records: [{ month: 'August', year: 2026, presentDays: 21, paidLeaveDays: 0, lopDays: 1, status: 'Locked' }],
        summary: { present: 21, paidLeave: 0, lop: 1, total: 1, attendancePercentage: 95.5 },
      } };
    });

    renderPage();

    await waitFor(() => expect(screen.getByText('95.5%')).toBeInTheDocument());
    expect(api.get).toHaveBeenCalledWith('/employee/attendance', { params: { month: 8, year: 2026 } });
    expect(screen.queryByText(/No records for/)).not.toBeInTheDocument();
  });
});

// The page opens on the first row of the unfiltered call, which the server now lists newest-first. However the month
// was stored ("Sept", "AUG", "8"), it must still be recognised - otherwise the page fell back to the current calendar
// month, which has no attendance, and said "No records" next to a visible payslip (BUG-005).
describe('UserAttendance — opening month is read tolerantly', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([['Sept', 9], ['AUG', 8], ['8', 8], ['september', 9]])('opens on the month stored as "%s"', async (stored, expectedMonth) => {
    api.get.mockImplementation(async (_url, opts) => {
      const rec = { month: stored, year: 2026, presentDays: 20, lopDays: 0, status: 'Locked' };
      if (!opts?.params) return { data: { records: [rec], summary: {} } };
      return { data: { records: [rec], summary: { present: 20, paidLeave: 0, paidLeaveKnown: false, lop: 0, total: 1, attendancePercentage: 100 } } };
    });

    renderPage();

    await waitFor(() => expect(screen.getAllByTestId('attendance-kpi')).toHaveLength(4));
    expect(api.get).toHaveBeenCalledWith('/employee/attendance', { params: { month: expectedMonth, year: 2026 } });
    expect(screen.queryByText(/No records for/)).not.toBeInTheDocument();
  });
});

// BUG-008: the monthly totals say "LOP 2"; the employee also needs to see WHICH days, and that no weekend or holiday was
// counted. The day-by-day card sits under the monthly table, for the same month, and only for a month that has records.
describe('UserAttendance — day by day', () => {
  beforeEach(() => vi.clearAllMocks());

  const monthly = {
    records: [{ month: 'June', year: 2026, presentDays: 19.5, lopDays: 1.5, status: 'Locked' }],
    summary: { present: 19.5, paidLeave: 0, lop: 1.5, total: 1, attendancePercentage: 92.9 },
    cycle: { start: '2026-05-21', end: '2026-06-20', calendarDays: 31, workingDays: 21, nonWorkingDays: 10 },
  };
  const day = (date, dayOfWeek, code, lop = 0, extra = {}) => ({
    date, dayOfWeek, code, label: code, lop, weekend: dayOfWeek >= 6, holiday: null, working: dayOfWeek < 6, employed: true, ...extra,
  });
  const daysAnswer = {
    available: true, month: 'June', year: 2026, cycleStart: '2026-05-21', cycleEnd: '2026-05-23',
    days: [day('2026-05-21', 4, 'P'), day('2026-05-22', 5, 'LOP', 1), day('2026-05-23', 6, 'WO')],
    fromDays: { present: 1, paidLeave: 0, lop: 1 }, recorded: { present: 1, paidLeave: 0, lop: 1 },
    matchesTotals: true, adjustedByHr: false, lopOnNonWorkingDay: false,
  };
  const serve = (days) => api.get.mockImplementation(async (url, opts) => {
    if (url === '/employee/attendance/days') return { data: days };
    return { data: opts?.params ? monthly : { records: monthly.records, summary: {} } };
  });

  it('shows the day-by-day card under the monthly table, asked for the month on screen', async () => {
    serve(daysAnswer);

    renderPage();

    const card = await screen.findByTestId('attendance-days');
    expect(card).toHaveTextContent('LOP on: Fri 22 May');
    expect(api.get).toHaveBeenCalledWith('/employee/attendance/days', { params: { month: 6, year: 2026 } });
    // the monthly row ("Locked") is above it
    const row = screen.getAllByText('Locked')[0];
    expect(row.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('does not ask for days when the month has no records', async () => {
    api.get.mockImplementation(async () => ({ data: { records: [], summary: { present: 0, paidLeave: 0, lop: 0, total: 0 } } }));

    renderPage();

    await screen.findByText(/No records for/);
    expect(api.get).not.toHaveBeenCalledWith('/employee/attendance/days', expect.anything());
    expect(screen.queryByTestId('attendance-days')).not.toBeInTheDocument();
  });

  it('tells a totals-only month that its dates were not kept', async () => {
    serve({ available: false, reason: 'NOT_RECORDED', month: 'June', year: 2026 });

    renderPage();

    expect(await screen.findByTestId('attendance-days-note')).toHaveTextContent('recorded as monthly totals only');
    expect(screen.getAllByTestId('attendance-kpi')).toHaveLength(4);       // the monthly figures are still there
  });

  it('leaves the monthly page whole when the days cannot be loaded', async () => {
    api.get.mockImplementation(async (url, opts) => {
      if (url === '/employee/attendance/days') throw new Error('boom');
      return { data: opts?.params ? monthly : { records: monthly.records, summary: {} } };
    });

    renderPage();

    expect(await screen.findByTestId('attendance-days-note')).toHaveTextContent('could not be loaded');
    expect(screen.getAllByTestId('attendance-kpi')).toHaveLength(4);
  });
});
