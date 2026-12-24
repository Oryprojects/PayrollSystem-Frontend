import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HRAttendance from './HRAttendance';
import api from '../../services/api';

function renderWithRouter(ui) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), put: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Every api.get call HRAttendance makes on mount besides the one under test —
// resolved to harmless empty responses so the component doesn't error.
function mockOtherEndpoints({ activeRun = null, lastLockedRun = null } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/v1/payroll/runs/active') {
      return Promise.resolve({ data: { success: true, data: activeRun } });
    }
    if (url === '/v1/payroll/runs/last-locked') {
      return Promise.resolve({ data: { success: true, data: lastLockedRun } });
    }
    if (url === '/settings/lop-method') {
      return Promise.resolve({ data: {} });
    }
    if (url.startsWith('/attendance/period')) {
      return Promise.resolve({ data: null });
    }
    if (url.startsWith('/attendance/review-summary')) {
      return Promise.resolve({ data: [] });
    }
    return Promise.resolve({ data: {} });
  });
}

describe('HRAttendance default period', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens on the most recent payroll run\'s month/year, locked or not', async () => {
    mockOtherEndpoints({ activeRun: { month: 'August', year: 2026 } });
    renderWithRouter(<HRAttendance />);

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/v1/payroll/runs/active'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('August')).toBeInTheDocument();
      expect(screen.getByDisplayValue('2026')).toBeInTheDocument();
    });

    // Never falls back to last-locked when the active run already has a month.
    expect(api.get).not.toHaveBeenCalledWith('/v1/payroll/runs/last-locked');
  });

  it('falls back to the last attendance-locked run when there is no active run', async () => {
    mockOtherEndpoints({ activeRun: null, lastLockedRun: { month: 'July', year: 2026 } });
    renderWithRouter(<HRAttendance />);

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/v1/payroll/runs/last-locked'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('July')).toBeInTheDocument();
      expect(screen.getByDisplayValue('2026')).toBeInTheDocument();
    });
  });

  it('falls back to today\'s calendar month when no run exists at all', async () => {
    mockOtherEndpoints({ activeRun: null, lastLockedRun: null });
    renderWithRouter(<HRAttendance />);

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/v1/payroll/runs/last-locked'));

    const now = new Date();
    const expectedMonth = MONTHS[now.getMonth()];
    const expectedYear = String(now.getFullYear());

    await waitFor(() => {
      expect(screen.getByDisplayValue(expectedMonth)).toBeInTheDocument();
      expect(screen.getByDisplayValue(expectedYear)).toBeInTheDocument();
    });
  });

  it('never fetches the period/review data before the target month is resolved', async () => {
    let resolveActive;
    api.get.mockImplementation((url) => {
      if (url === '/v1/payroll/runs/active') {
        return new Promise((resolve) => { resolveActive = resolve; });
      }
      if (url === '/settings/lop-method') return Promise.resolve({ data: {} });
      return Promise.resolve({ data: null });
    });

    renderWithRouter(<HRAttendance />);

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/v1/payroll/runs/active'));

    // Still resolving — must not have guessed at today's month yet.
    expect(api.get).not.toHaveBeenCalledWith(expect.stringMatching(/^\/attendance\/period/));
    expect(api.get).not.toHaveBeenCalledWith(expect.stringMatching(/^\/attendance\/review-summary/));

    resolveActive({ data: { success: true, data: { month: 'August', year: 2026 } } });

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/attendance/period?payMonth=August&payYear=2026'));
  });
});


// HR-ATT-001: "Working Days 20" next to 21 present days. The backend now counts working days the same way everywhere
// (weekdays minus holidays) and flags a row whose present days exceed them, so HR sees why instead of a silent contradiction.
describe('HRAttendance present vs working days', () => {
  beforeEach(() => vi.clearAllMocks());

  const row = (over = {}) => ({
    employeeId: 'EMP-1', employeeName: 'Asha Rao', department: 'Eng', salary: 60000,
    presentDays: 20, absentDays: 0, lateDays: 0, halfDays: 0, weekOffDays: 10, lopDays: 0, lopAmount: 0,
    workingDaysInPeriod: 20, cycleDays: 30, attendancePercentage: 100, hasIssues: false,
    presentExceedsWorkingDays: false, totalRecords: 0, dailyRecords: [], dataSource: 'PAYROLL_AGGREGATE', ...over,
  });

  const setup = (rows) => {
    api.get.mockImplementation((url) => {
      if (url === '/v1/payroll/runs/active') return Promise.resolve({ data: { success: true, data: { month: 'July', year: 2026 } } });
      if (url.startsWith('/attendance/period')) return Promise.resolve({ data: { workingDaysInPeriod: 20, status: 'PENDING_REVIEW',
        payMonth: 'July', payYear: 2026, periodStart: '2026-06-21', periodEnd: '2026-07-20', salaryDay: '2026-07-31' } });
      if (url.startsWith('/attendance/review-summary')) return Promise.resolve({ data: rows });
      return Promise.resolve({ data: {} });
    });
  };

  it('flags a row whose present days are more than the working days', async () => {
    setup([row({ presentDays: 21, hasIssues: true, presentExceedsWorkingDays: true })]);
    renderWithRouter(<HRAttendance />);

    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    const flag = screen.getByTestId('present-exceeds-working-days');
    expect(flag.getAttribute('title')).toMatch(/Present days \(21\) are more than the 20 working days/);
  });

  it('does not flag a normal row', async () => {
    setup([row()]);
    renderWithRouter(<HRAttendance />);

    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    expect(screen.queryByTestId('present-exceeds-working-days')).not.toBeInTheDocument();
  });
});

// UI-HR-ATT-004: a cutoff on a weekend is moved to the PRECEDING working day (decided rule); the banner must say what moved
// to what, and must not claim a shift when the configured day is a working day.
describe('HRAttendance cutoff banner', () => {
  const periodWith = (over) => ({
    workingDaysInPeriod: 22, status: 'PENDING_REVIEW', payMonth: 'June', payYear: 2026,
    periodStart: '2026-05-21', periodEnd: '2026-06-20', periodLabel: '21 May 2026 - 20 Jun 2026',
    salaryDay: '2026-06-30', salaryDayFormatted: '30 Jun 2026 (Tuesday)', daysUntilSalary: 0, ...over,
  });
  const setup = (period) => api.get.mockImplementation((url) => {
    if (url === '/v1/payroll/runs/active') return Promise.resolve({ data: { success: true, data: { month: 'June', year: 2026 } } });
    if (url.startsWith('/attendance/period')) return Promise.resolve({ data: period });
    if (url.startsWith('/attendance/review-summary')) return Promise.resolve({ data: [] });
    return Promise.resolve({ data: {} });
  });

  it('names the configured Saturday and the Friday it moved to', async () => {
    setup(periodWith({ cutoffShifted: true, configuredCutoffFormatted: '20 Jun 2026 (Saturday)', effectiveCutoffFormatted: '19 Jun 2026 (Friday)' }));
    renderWithRouter(<HRAttendance />);
    const note = await screen.findByText(/Cutoff 20 Jun 2026 \(Saturday\) is a non-working day/);
    expect(note).toHaveTextContent('Effective cutoff: 19 Jun 2026 (Friday)');
  });

  it('shows a plain cutoff, with no shift warning, when the configured day is a working day', async () => {
    setup(periodWith({ cutoffShifted: false, configuredCutoffFormatted: '18 Jun 2026 (Thursday)', effectiveCutoffFormatted: '18 Jun 2026 (Thursday)' }));
    renderWithRouter(<HRAttendance />);
    const cut = await screen.findByText((_, el) => el?.tagName === 'SPAN' && /^🔒\s*Cutoff:\s*18 Jun 2026 \(Thursday\)$/.test(el.textContent.trim()));
    expect(cut).toBeInTheDocument();
    expect(screen.queryByText(/non-working day/)).not.toBeInTheDocument();
  });
});
