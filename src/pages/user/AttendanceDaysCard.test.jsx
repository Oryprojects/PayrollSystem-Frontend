import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import AttendanceDaysCard from './AttendanceDaysCard';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

// BUG-008 (EMP-HOL-003): the employee can see WHICH days were LOP, and that weekends and holidays were not.

const LABELS = { P: 'Present', A: 'Absent', HL: 'Half day (other half LOP)', HP: 'Half day (other half paid)', LOP: 'Loss of pay', WO: 'Week off', PH: 'Public holiday' };
const LOP_OF = { LOP: 1, HL: 0.5 };

// ISO weekday (1 = Monday) of a yyyy-mm-dd, read in UTC so the test does not depend on the machine's time zone
const isoDow = (iso) => { const [y, m, d] = iso.split('-').map(Number); const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return w === 0 ? 7 : w; };
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

/** The 21 May - 20 Jun 2026 cycle: weekdays P, weekends WO, 27 May PH ("Bakrid"), with overrides by date. */
function june({ overrides = {}, holidays = { '2026-05-27': 'Bakrid' }, joined = null, blanks = [] } = {}) {
  const days = [];
  for (let i = 0; i < 31; i++) {
    const date = addDays('2026-05-21', i);
    const dow = isoDow(date);
    const weekend = dow >= 6;
    const holiday = holidays[date] || null;
    let code = weekend ? 'WO' : holiday ? 'PH' : 'P';
    if (date in overrides) code = overrides[date];
    if (blanks.includes(date)) code = null;
    days.push({
      date, dayOfWeek: dow, code, label: code ? LABELS[code] : null, lop: code ? (LOP_OF[code] || 0) : 0,
      weekend, holiday, working: !weekend && !holiday, employed: !joined || date >= joined,
    });
  }
  return days;
}
function response(days, extra = {}) {
  const sum = (f) => days.reduce((s, d) => s + (d.employed ? f(d.code) : 0), 0);
  const fromDays = {
    present: sum((c) => (c === 'P' ? 1 : c === 'HL' || c === 'HP' ? 0.5 : 0)),
    paidLeave: sum((c) => (c === 'A' ? 1 : c === 'HP' ? 0.5 : 0)),
    lop: sum((c) => LOP_OF[c] || 0),
  };
  const lopOnNonWorkingDay = days.some((d) => d.employed && d.lop > 0 && !d.working);
  return {
    available: true, month: 'June', year: 2026, cycleStart: '2026-05-21', cycleEnd: '2026-06-20', source: 'EXCEL_UPLOAD',
    days, fromDays, recorded: fromDays, matchesTotals: true, adjustedByHr: false, lopOnNonWorkingDay, ...extra,
  };
}
const show = (data) => api.get.mockResolvedValue({ data });
const renderCard = (props = {}) => render(<AttendanceDaysCard month={6} year={2026} {...props} />);
const cell = (date) => document.querySelector(`[data-testid="day-cell"][data-date="${date}"]`);
// let every pending promise and React update finish, so "nothing is shown" means the answer was read and nothing was drawn
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

describe('AttendanceDaysCard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks for the selected month of the signed-in employee', async () => {
    show(response(june()));
    renderCard();
    await screen.findByTestId('attendance-days');
    expect(api.get).toHaveBeenCalledWith('/employee/attendance/days', { params: { month: 6, year: 2026 } });
  });

  it('draws every day of the cycle with its code, in Mon-Sun columns, 21 May (a Thursday) after three blanks', async () => {
    show(response(june({ overrides: { '2026-05-26': 'LOP' } })));
    renderCard();
    await screen.findByTestId('attendance-days');

    expect(screen.getAllByTestId('day-cell')).toHaveLength(31);
    expect(cell('2026-05-21').dataset.code).toBe('P');
    expect(cell('2026-05-23').dataset.code).toBe('WO');           // Saturday
    expect(cell('2026-05-27').dataset.code).toBe('PH');           // the holiday
    expect(cell('2026-05-26').dataset.code).toBe('LOP');
    expect(within(cell('2026-05-27')).getByText('Bakrid')).toBeInTheDocument();
    // the weekday header row and the first cell's column: Mon Tue Wed + Thu(21 May)
    const grid = cell('2026-05-21').parentElement;
    const kids = Array.from(grid.children);
    expect(kids.slice(0, 7).map((k) => k.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(kids.indexOf(cell('2026-05-21')) - 7).toBe(3);            // three blank cells, then Thursday
  });

  it('names the holidays of the cycle in a line of their own, so a phone does not depend on the cell', async () => {
    show(response(june({ holidays: { '2026-05-27': 'Bakrid', '2026-06-10': 'Local Fair' } })));
    renderCard();
    expect(await screen.findByTestId('attendance-days-holidays')).toHaveTextContent('Holidays: Bakrid (Wed 27 May), Local Fair (Wed 10 Jun).');
  });

  it('has no holidays line when the cycle has no holiday', async () => {
    show(response(june({ holidays: {} })));
    renderCard();
    await screen.findByTestId('attendance-days');
    expect(screen.queryByTestId('attendance-days-holidays')).not.toBeInTheDocument();
  });

  it('lists the LOP dates and says they are all on working days', async () => {
    show(response(june({ overrides: { '2026-05-26': 'LOP', '2026-06-02': 'LOP' } })));
    renderCard();
    const lop = await screen.findByTestId('attendance-days-lop');

    expect(lop).toHaveTextContent('Tue 26 May');
    expect(lop).toHaveTextContent('Tue 2 Jun');
    expect(lop).toHaveTextContent('All on working days');
    expect(screen.queryByTestId('attendance-days-warning')).not.toBeInTheDocument();
    expect(screen.getByTestId('attendance-days-totals')).toHaveTextContent('LOP 2');
  });

  it('marks a half-day LOP as a half day', async () => {
    show(response(june({ overrides: { '2026-05-28': 'HL' } })));
    renderCard();
    expect(await screen.findByTestId('attendance-days-lop')).toHaveTextContent('Thu 28 May (half day)');
    expect(screen.getByTestId('attendance-days-totals')).toHaveTextContent('LOP 0.5');
  });

  it('warns, by name, when loss of pay is marked on a weekend', async () => {
    show(response(june({ overrides: { '2026-05-23': 'LOP' } })));
    renderCard();
    const warning = await screen.findByTestId('attendance-days-warning');

    expect(warning).toHaveTextContent('Sat 23 May (weekend)');
    expect(warning).toHaveTextContent('Weekends and public holidays are paid days');
    expect(screen.getByTestId('attendance-days-lop')).not.toHaveTextContent('All on working days');
  });

  it('warns when loss of pay is marked on a holiday, naming the holiday', async () => {
    show(response(june({ overrides: { '2026-05-27': 'LOP' } })));
    renderCard();
    expect(await screen.findByTestId('attendance-days-warning')).toHaveTextContent('Wed 27 May (holiday: Bakrid)');
  });

  it('once HR has adjusted the monthly totals, a weekend LOP mark is listed but raises no alarm and no tick', async () => {
    show(response(june({ overrides: { '2026-05-23': 'LOP' } }), { adjustedByHr: true, matchesTotals: false }));
    renderCard();
    const lop = await screen.findByTestId('attendance-days-lop');

    expect(lop).toHaveTextContent('Sat 23 May');
    expect(lop).not.toHaveTextContent('All on working days');
    expect(screen.queryByTestId('attendance-days-warning')).not.toBeInTheDocument();
    expect(screen.getByTestId('attendance-days-caution')).toHaveTextContent('HR adjusted your monthly totals');
  });

  it('says plainly when there is no LOP at all', async () => {
    show(response(june()));
    renderCard();
    expect(await screen.findByTestId('attendance-days-lop')).toHaveTextContent('No loss-of-pay day in this cycle.');
    expect(screen.queryByTestId('attendance-days-warning')).not.toBeInTheDocument();
    expect(screen.queryByTestId('attendance-days-caution')).not.toBeInTheDocument();
  });

  it('cautions that HR adjusted the monthly totals, and that those totals are what pay uses', async () => {
    show(response(june({ overrides: { '2026-05-26': 'LOP' } }), { adjustedByHr: true, matchesTotals: false }));
    renderCard();
    const caution = await screen.findByTestId('attendance-days-caution');
    expect(caution).toHaveTextContent('HR adjusted your monthly totals');
    expect(caution).toHaveTextContent('monthly figures are the ones used for pay');
  });

  it('cautions when the days do not add up to the monthly figures, even if HR changed nothing', async () => {
    show(response(june(), { matchesTotals: false }));
    renderCard();
    expect(await screen.findByTestId('attendance-days-caution')).toHaveTextContent('different total than the monthly figures');
  });

  it('shows days before joining as muted, with no code', async () => {
    show(response(june({ joined: '2026-06-01' })));
    renderCard();
    await screen.findByTestId('attendance-days');

    expect(cell('2026-05-29').dataset.employed).toBe('false');
    expect(within(cell('2026-05-29')).queryByText('P')).not.toBeInTheDocument();
    expect(cell('2026-06-01').dataset.employed).toBe('true');
    expect(within(cell('2026-06-01')).getByText('P')).toBeInTheDocument();
  });

  it('leaves a day nobody recorded empty rather than inventing a code', async () => {
    show(response(june({ blanks: ['2026-05-25'] })));
    renderCard();
    await screen.findByTestId('attendance-days');
    expect(cell('2026-05-25').dataset.code).toBe('');
    expect(cell('2026-05-25').getAttribute('title')).toContain('nothing recorded');
  });

  it('puts only the codes that appear in the legend', async () => {
    show(response(june({ overrides: { '2026-05-26': 'LOP' } })));
    renderCard();
    const legend = await screen.findByTestId('attendance-days-legend');
    expect(legend).toHaveTextContent('Loss of pay');
    expect(legend).toHaveTextContent('Public holiday');
    expect(legend).not.toHaveTextContent('Half day');
  });

  it('gives each cell a title a screen reader can use: date, what it was, and why it is not a working day', async () => {
    show(response(june({ overrides: { '2026-05-23': 'LOP' } })));
    renderCard();
    await screen.findByTestId('attendance-days');
    expect(cell('2026-05-23').getAttribute('aria-label')).toBe('Sat 23 May – Loss of pay (weekend)');
    expect(cell('2026-05-27').getAttribute('aria-label')).toBe('Wed 27 May – Public holiday (holiday: Bakrid)');
    expect(cell('2026-05-26').getAttribute('aria-label')).toBe('Tue 26 May – Present (working day)');
  });

  it('says a totals-only month has no dates, and that the totals are what pay uses', async () => {
    show({ available: false, reason: 'NOT_RECORDED', month: 'June', year: 2026 });
    renderCard();
    const note = await screen.findByTestId('attendance-days-note');
    expect(note).toHaveTextContent('recorded as monthly totals only');
    expect(note).toHaveTextContent('the month had leave or loss of pay');
    expect(note).toHaveTextContent('ask HR to load the day-wise sheet');
    expect(screen.queryByTestId('day-cell')).not.toBeInTheDocument();
  });

  it('renders nothing for a month still under review (the page already explains it)', async () => {
    show({ available: false, reason: 'UNDER_REVIEW', month: 'June', year: 2026 });
    const { container } = renderCard();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await settle();
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for an answer it does not understand', async () => {
    show({ records: [] });
    const { container } = renderCard();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await settle();
    expect(container).toBeEmptyDOMElement();
  });

  it('says so when the request fails, instead of staying silent', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    renderCard();
    expect(await screen.findByTestId('attendance-days-note')).toHaveTextContent('could not be loaded');
  });

  it('never shows one month\'s days against another: a late answer for the month just left is ignored', async () => {
    let releaseJune;
    const juneLate = new Promise((resolve) => { releaseJune = resolve; });
    api.get.mockImplementation(async (_url, { params }) => {
      if (params.month === 6) { await juneLate; return { data: response(june({ overrides: { '2026-05-26': 'LOP' } })) }; }
      return { data: { available: false, reason: 'NOT_RECORDED', month: 'May', year: 2026 } };
    });

    const { rerender } = render(<AttendanceDaysCard month={6} year={2026} />);
    rerender(<AttendanceDaysCard month={5} year={2026} />);
    expect(await screen.findByTestId('attendance-days-note')).toBeInTheDocument();      // May's answer
    releaseJune();                                                                      // June's arrives afterwards
    await settle();

    expect(screen.queryByTestId('attendance-days')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('day-cell')).toHaveLength(0);
    expect(screen.getByTestId('attendance-days-note')).toBeInTheDocument();             // May's answer is still the one on screen
  });

  it('shows nothing from the previous month while the next one loads', async () => {
    let releaseNext;
    const gate = new Promise((resolve) => { releaseNext = resolve; });
    api.get.mockImplementation(async (_url, { params }) => {
      if (params.month === 6) return { data: response(june()) };
      await gate;
      return { data: { available: false, reason: 'NOT_RECORDED' } };
    });

    const { rerender } = render(<AttendanceDaysCard month={6} year={2026} />);
    await screen.findByTestId('attendance-days');
    rerender(<AttendanceDaysCard month={7} year={2026} />);

    expect(screen.queryByTestId('attendance-days')).not.toBeInTheDocument();
    releaseNext();
    expect(await screen.findByTestId('attendance-days-note')).toBeInTheDocument();
  });

  // A month recorded as totals only, with no leave or LOP, is shown from the calendar - and says that is what it is.
  it('says a reconstructed month was worked out from the monthly totals', async () => {
    show(response(june(), { derived: true, source: 'PAYSLIP',
      note: 'This month was recorded as monthly totals only. It had no loss of pay and every working day counted as paid, so each working day is shown as Present; weekends and holidays are as per the calendar.' }));
    renderCard();

    expect(await screen.findByTestId('attendance-days-derived')).toHaveTextContent('recorded as monthly totals only');
    expect(cell('2026-05-22')).toHaveAttribute('data-code', 'P');
    expect(screen.getByTestId('attendance-days-lop')).toHaveTextContent('No loss-of-pay day in this cycle.');
  });

  it('shows no such note for a month whose days were loaded as they were', async () => {
    show(response(june()));
    renderCard();
    await screen.findByTestId('attendance-days');
    expect(screen.queryByTestId('attendance-days-derived')).not.toBeInTheDocument();
  });
});
