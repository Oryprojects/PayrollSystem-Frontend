import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import UserDashboard from './UserDashboard';
import api from '../../services/api';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn() },
}));

const navigateMock = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
}));

// QA bug found 2026-08-21 (UAT, Final Phase): `attendanceThisMonth` is really "the
// latest LOCKED cycle" — on day one of a brand-new pay period, that's still last
// month's fully-present data. The "Current Pay Period" card labels itself with THIS
// period but used to show attendanceThisMonth's present/paid-leave counts unconditionally,
// making a period that had just started (nothing synced yet) look fully attended.
describe('UserDashboard — Current Pay Period card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const baseStats = (overrides = {}) => ({
    employeeName: 'Asha',
    designation: 'Engineer',
    department: 'Engineering',
    netSalary: '50000.00',
    grossSalary: '60000.00',
    recentPayslips: [],
    recentAttendance: [],
    payPeriodInfo: {
      periodLabel: '21 Aug 2026 - 20 Sep 2026',
      workingDaysInPeriod: 22,
      salaryDayFormatted: '30 Sep 2026',
      daysUntilSalary: 10,
      month: 'September',
      year: 2026,
    },
    attendanceThisMonth: { presentDays: 21, paidLeaveDays: 0, lopDays: 0, month: 'August', year: '2026' },
    ...overrides,
  });

  it('does not show a stale prior-period present-day count under the new period\'s label', async () => {
    api.get.mockResolvedValue({ data: baseStats() });

    render(<UserDashboard />);

    await waitFor(() => expect(screen.getByText("Attendance for this period hasn't synced yet.")).toBeInTheDocument());

    // The stale "21" (August's present days) must not appear as the "Present So Far" figure.
    const presentSoFarLabel = screen.getByText('Present So Far');
    const presentSoFarValue = presentSoFarLabel.previousSibling;
    expect(presentSoFarValue.textContent).toBe('—');
  });

  // The cards show the latest payslip while "Next Salary Day" follows the calendar: when payroll is behind, say which months are owed.
  it('says which months have not been processed, and what the latest payslip is, when payroll is behind', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      payPeriodInfo: { ...baseStats().payPeriodInfo, salaryDayFormatted: '31 Dec 2026', daysUntilSalary: 28, pendingPayMonths: ['OCT 2026', 'NOV 2026'],
        nextSalaryDayFormatted: '31 Oct 2026', nextSalaryDayMonth: 'OCT 2026', daysUntilNextSalaryDay: -33 },
      recentPayslips: [{ month: 'September', year: 2026, netSalary: '63000.00', grossSalary: '65000.00', status: 'Locked' }],
    }) });

    render(<UserDashboard />);

    const note = await screen.findByTestId('payroll-behind');
    expect(note).toHaveTextContent("Salary for OCT 2026 and NOV 2026 hasn't been processed yet, so your latest payslip is September 2026.");
  });

  // The cards show the latest payslip, so the next salary day is the oldest month still owed, not the calendar's 31 Dec.
  it('shows the oldest owed month\'s pay day as the Next Salary Day, and says how many days overdue it is', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      payPeriodInfo: { ...baseStats().payPeriodInfo, salaryDayFormatted: '31 Dec 2026', daysUntilSalary: 28, pendingPayMonths: ['NOV 2026'],
        nextSalaryDayFormatted: '30 Nov 2026', nextSalaryDayMonth: 'NOV 2026', daysUntilNextSalaryDay: -3 },
      recentPayslips: [{ month: 'October', year: 2026, netSalary: '63000.00', grossSalary: '65000.00', status: 'Locked' }],
    }) });

    render(<UserDashboard />);

    expect(await screen.findByTestId('next-salary-day')).toHaveTextContent('30 Nov 2026');
    expect(screen.getByTestId('salary-overdue')).toHaveTextContent('3 days overdue');
    expect(screen.queryByText('31 Dec 2026')).not.toBeInTheDocument();
    expect(screen.queryByText(/days to go/)).not.toBeInTheDocument();
    expect(screen.getByTestId('payroll-behind')).toHaveTextContent("Salary for NOV 2026 hasn't been processed yet, so your latest payslip is October 2026.");
  });

  it('one day late reads "1 day overdue"', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      payPeriodInfo: { ...baseStats().payPeriodInfo, pendingPayMonths: ['NOV 2026'], nextSalaryDayFormatted: '30 Nov 2026', daysUntilNextSalaryDay: -1 },
    }) });

    render(<UserDashboard />);

    expect(await screen.findByTestId('salary-overdue')).toHaveTextContent('1 day overdue');
  });

  it('with payroll up to date the Next Salary Day is the calendar one, with its countdown, and nothing is overdue', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      payPeriodInfo: { ...baseStats().payPeriodInfo, salaryDayFormatted: '31 Dec 2026', daysUntilSalary: 28, pendingPayMonths: [] },
    }) });

    render(<UserDashboard />);

    expect(await screen.findByTestId('next-salary-day')).toHaveTextContent('31 Dec 2026');
    expect(screen.getByText('⏳ 28 days to go')).toBeInTheDocument();
    expect(screen.queryByTestId('salary-overdue')).not.toBeInTheDocument();
  });

  it('names a single month plainly, and says there is no payslip when there is none at all', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      payPeriodInfo: { ...baseStats().payPeriodInfo, pendingPayMonths: ['OCT 2026'] },
    }) });

    render(<UserDashboard />);

    expect(await screen.findByTestId('payroll-behind')).toHaveTextContent("Salary for OCT 2026 hasn't been processed yet, so there is no payslip for it yet.");
  });

  it('says nothing when payroll is up to date, or when an older server sends no list', async () => {
    api.get.mockResolvedValue({ data: baseStats({ payPeriodInfo: { ...baseStats().payPeriodInfo, pendingPayMonths: [] } }) });
    const { unmount } = render(<UserDashboard />);
    await screen.findByText('Next Salary Day');
    expect(screen.queryByTestId('payroll-behind')).not.toBeInTheDocument();
    unmount();

    api.get.mockResolvedValue({ data: baseStats() });
    render(<UserDashboard />);
    await screen.findByText('Next Salary Day');
    expect(screen.queryByTestId('payroll-behind')).not.toBeInTheDocument();
  });

  it('shows the real present-day count when attendanceThisMonth genuinely belongs to the current period', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      attendanceThisMonth: { presentDays: 5, paidLeaveDays: 0, lopDays: 0, month: 'September', year: 2026 },
    }) });

    render(<UserDashboard />);

    await waitFor(() => expect(screen.getByText('Present So Far').previousSibling.textContent).toBe('5'));

    expect(screen.queryByText("Attendance for this period hasn't synced yet.")).not.toBeInTheDocument();
  });

  // BUG-002: the dashboard KPI card and the Attendance History rows must show the same
  // backend-computed Attendance % that My Attendance shows for that cycle.
  it('shows the backend Attendance % on the KPI card and on each history row', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      attendanceThisMonth: { presentDays: 20.5, paidLeaveDays: 1, lopDays: 1, attendancePercentage: 91.1, month: 'August', year: '2026' },
      recentAttendance: [
        { month: 'August', year: '2026', presentDays: 20.5, paidLeaveDays: 1, lopDays: 1, attendancePercentage: 91.1, status: 'Synced' },
        { month: 'July', year: '2026', presentDays: 22, paidLeaveDays: 0, lopDays: 0, attendancePercentage: 100, status: 'Synced' },
      ],
    }) });

    render(<UserDashboard />);

    // wait for the data itself: the "Attendance History" heading is also on screen while the page is still loading
    await waitFor(() => expect(screen.getAllByText('91.1%').length).toBeGreaterThanOrEqual(2)); // KPI card + August row
    // "Absent" pairs with Present, and a sub-note says an absent day is paid leave that does not reduce pay
    expect(screen.getAllByText('Absent').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('absent-note')).toHaveTextContent(/paid leave.*not loss of pay/);
    expect(screen.getByText('100.0%')).toBeInTheDocument();                // July row
  });

  // A half day makes the count 22.5. The Present Days card counted up in whole numbers and showed 23 while My Attendance showed 22.5.
  it('shows a half day on the Present Days card (22.5), and whole days without a decimal', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      attendanceThisMonth: { presentDays: 22.5, paidLeaveDays: 0.5, lopDays: 0, attendancePercentage: 97.8, month: 'August', year: '2026' },
    }) });

    const { unmount } = render(<UserDashboard />);
    await waitFor(() => expect(screen.getByLabelText(/Present Days: August 2026/)).toHaveTextContent('22.5'), { timeout: 3000 });
    unmount();

    api.get.mockResolvedValue({ data: baseStats({
      attendanceThisMonth: { presentDays: 23, paidLeaveDays: 0, lopDays: 0, attendancePercentage: 100, month: 'August', year: '2026' },
    }) });
    render(<UserDashboard />);
    await waitFor(() => {
      const card = screen.getByLabelText(/Present Days: August 2026/).textContent;
      expect(card).toMatch(/23/);
      expect(card).not.toMatch(/23\.\d/);
    }, { timeout: 3000 });
  });

  // BUG-012: Present / Paid Leave / Attendance % said "May 2026" while Net Pay said "August 2026". The backend now
  // sends one period for all four cards (kpiAttendance + the latest payslip); the labels must agree.
  it('labels every KPI card with the same month and shows unknown paid leave as a dash', async () => {
    api.get.mockResolvedValue({ data: baseStats({
      netSalary: '52000.00',
      recentPayslips: [{ month: 'August', year: 2026, netSalary: '52000.00', grossSalary: '57000.00', status: 'Locked' }],
      netPayPeriod: { estimated: false, month: 'August', year: 2026, sameAsAttendance: true },
      attendanceThisMonth: { presentDays: 18, paidLeaveDays: 1, lopDays: 1, month: 'May', year: '2026' },   // stale source
      kpiAttendance: { presentDays: 23, paidLeaveDays: null, lopDays: 0, attendancePercentage: 100, month: 'August', year: '2026' },
    }) });

    render(<UserDashboard />);

    await waitFor(() => expect(screen.getAllByText('August 2026').length).toBeGreaterThanOrEqual(4)); // 3 attendance cards + Net Pay
    expect(screen.queryByText('May 2026')).not.toBeInTheDocument();
    expect(screen.getByText('100.0%')).toBeInTheDocument();
    // the KPI card (first "Paid Leave" label on the page) shows a dash, not a made-up 0
    expect(screen.getAllByText('Absent')[0].previousSibling.textContent).toBe('—');
  });

  it('says Net Pay is an estimate when there is no payslip yet', async () => {
    api.get.mockResolvedValue({ data: baseStats({ netPayPeriod: { estimated: true, sameAsAttendance: false } }) });

    render(<UserDashboard />);

    await waitFor(() => expect(screen.getByText('Estimate — no payslip yet')).toBeInTheDocument());
  });
});

// BUG-001 (UI-EMP-DASH-003): Recent Payslips rows were not clickable at all.
describe('UserDashboard — Recent Payslips navigation', () => {
  it('opens the payslip detail for the clicked month', async () => {
    navigateMock.mockClear();
    api.get.mockResolvedValue({ data: {
      employeeName: 'Asha', netSalary: '52000.00',
      recentPayslips: [
        { month: 'August', year: 2026, netSalary: '52000.00', grossSalary: '57000.00', status: 'Locked' },
        { month: 'July', year: 2026, netSalary: '51000.00', grossSalary: '56000.00', status: 'Locked' },
      ],
      recentAttendance: [],
    } });
    render(<UserDashboard />);
    const row = await screen.findByLabelText('View July 2026 payslip');
    fireEvent.click(row);
    expect(navigateMock).toHaveBeenCalledWith('/employee/payslips/2026/7');
  });
});

// BUG-001 follow-up: every card on the dashboard opens the screen it summarises.
describe('UserDashboard — KPI card navigation', () => {
  const stats = (over = {}) => ({
    employeeName: 'Asha', netSalary: '52000.00',
    recentPayslips: [{ month: 'August', year: 2026, netSalary: '52000.00', grossSalary: '57000.00', status: 'Locked' }],
    netPayPeriod: { estimated: false, month: 'August', year: 2026 },
    kpiAttendance: { presentDays: 23, paidLeaveDays: 0, lopDays: 0, attendancePercentage: 100, month: 'August', year: '2026' },
    recentAttendance: [], ...over,
  });

  it('Net Pay opens the latest payslip, and Enter works from the keyboard', async () => {
    navigateMock.mockClear();
    api.get.mockResolvedValue({ data: stats() });
    render(<UserDashboard />);
    const card = await screen.findByLabelText(/Net Pay: August 2026/);
    fireEvent.click(card);
    expect(navigateMock).toHaveBeenLastCalledWith('/employee/payslips/2026/8');
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(navigateMock).toHaveBeenCalledTimes(2);
  });

  it('Net Pay falls back to the payslip list when the amount is only an estimate', async () => {
    navigateMock.mockClear();
    api.get.mockResolvedValue({ data: stats({ recentPayslips: [], netPayPeriod: { estimated: true } }) });
    render(<UserDashboard />);
    fireEvent.click(await screen.findByLabelText(/Net Pay: estimate/));
    expect(navigateMock).toHaveBeenLastCalledWith('/employee/payslips');
  });

  it('the attendance cards open My Attendance for the month they show', async () => {
    navigateMock.mockClear();
    api.get.mockResolvedValue({ data: stats() });
    render(<UserDashboard />);
    fireEvent.click(await screen.findByLabelText(/Present Days: August 2026/));
    expect(navigateMock).toHaveBeenLastCalledWith('/employee/attendance?month=8&year=2026');
  });
});
