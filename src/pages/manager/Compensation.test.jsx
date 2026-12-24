import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Compensation from './Compensation';
import api from '../../services/api';
import { toast } from 'sonner';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// 18-Oct-2026: AUG and SEP are signed off, OCT is being reviewed, NOV and later have no run. The server lists newest first.
const month = (label, m, y, cycleStart, over = {}) => ({
  label, month: m, year: y, cycleStart, cycleEnd: cycleStart, runStatus: null, current: false, past: false, payable: true, ...over,
});
const MONTHS = [
  month('DEC 2026', 12, 2026, '2026-11-21'),
  month('NOV 2026', 11, 2026, '2026-10-21'),
  month('OCT 2026', 10, 2026, '2026-09-21', { current: true, runStatus: 'MANAGER_REVIEW' }),
  month('SEP 2026', 9, 2026, '2026-08-21', { past: true, payable: false, runStatus: 'PAID' }),
  month('AUG 2026', 8, 2026, '2026-07-21', { past: true, payable: false, runStatus: 'PAID' }),
];

// The company's pay structure as the manager's forms get it: each pay type with its range and times a year already in words.
const payType = (code, kind, label, basis, rangeText, limitText, maxPerYear, over = {}) => ({
  code, kind, label, basis, rangeText, limitText, maxPerYear, manual: true, note: null, ...over,
});
const PAY_TYPES = [
  payType('ANNUAL_INCREMENT', 'INCREMENT', 'Annual increment (appraisal)', 'PERCENT_OF_CTC', '3% to 20% rise', 'once a year', 1,
    { note: 'Once a year at the appraisal.' }),
  payType('PROMOTION_INCREMENT', 'INCREMENT', 'Promotion or role-change increment', 'PERCENT_OF_CTC', '8% to 30% rise', 'once a year', 1),
  payType('PERFORMANCE_BONUS', 'BONUS', 'Annual performance bonus (variable pay)', 'PERCENT_OF_CTC', '5% to 20% of annual CTC', 'once a year', 1),
  payType('FESTIVAL_BONUS', 'BONUS', 'Festival bonus (Diwali)', 'RUPEES', '₹2,000 to ₹25,000', 'once a year', 1),
  payType('SPOT_AWARD', 'BONUS', 'Spot award (recognition)', 'RUPEES', '₹1,000 to ₹10,000', '4 a year', 4),
  payType('QUARTERLY_PERFORMANCE_ALLOWANCE', 'PERFORMANCE_ALLOWANCE', 'Quarterly performance allowance', 'RUPEES', '₹1,500 to ₹15,000', '4 a year', 4),
  payType('ARREARS_SKIPPED_SALARY', 'ARREARS', 'Arrears: salary of a skipped month', 'MONTHS_OF_PAY', '0.25 to 1 month of pay', '12 a year', 12),
];
const STRUCTURE = { types: PAY_TYPES, reviewed: true, maxMonthsAhead: 6, maxMonthsBack: 12, bounds: {} };
/** The structure with one pay type's limit changed, as Admin would. */
const withLimit = (code, maxPerYear) => ({
  ...STRUCTURE,
  types: PAY_TYPES.map((t) => (t.code === code ? { ...t, maxPerYear, limitText: maxPerYear === 0 ? 'no yearly limit' : `${maxPerYear} a year` } : t)),
});

// what the server worked out for a person earning ₹7,20,000 a year
const RANGES_720000 = {
  ANNUAL_INCREMENT: { newCtcLow: '741600.00', newCtcHigh: '864000.00' },
  PROMOTION_INCREMENT: { newCtcLow: '777600.00', newCtcHigh: '936000.00' },
  PERFORMANCE_BONUS: { low: '36000.00', high: '144000.00' },
  FESTIVAL_BONUS: { low: '2000.00', high: '25000.00' },
  SPOT_AWARD: { low: '1000.00', high: '10000.00' },
  QUARTERLY_PERFORMANCE_ALLOWANCE: { low: '1500.00', high: '15000.00' },
};
const PRIYA = {
  employeeId: 'EMP-P', name: 'Priya', department: 'Engineering', designation: 'Engineer', status: 'Active',
  annualCtc: '720000.00', monthlyGross: '60000.00', pendingIncrement: null, lastIncrement: null,
  usageByYear: {}, ranges: RANGES_720000,
};
const ARUN = {
  employeeId: 'EMP-A', name: 'Arun', department: 'Engineering', designation: 'Designer', status: 'Active',
  annualCtc: '600000.00', monthlyGross: '50000.00', lastIncrement: { id: 3, incrementPct: '10.00', payMonth: 'APR 2026' },
  pendingIncrement: { id: 9, status: 'PENDING' }, usageByYear: {}, ranges: {},
};

const raise = (over = {}) => ({
  id: 41, kind: 'INCREMENT', kindLabel: 'Salary increment', employeeId: 'EMP-P', employeeName: 'Priya', department: 'Engineering',
  oldAnnualCtc: '720000.00', newAnnualCtc: '900000.00', incrementPct: '25.00', payMonth: 'NOV 2026', reason: 'Annual appraisal',
  status: 'PENDING', requestedBy: 'manager', createdAt: '2026-10-18T09:30:00Z', canCancel: true, ...over,
});
const payment = (over = {}) => ({
  id: 52, kind: 'BONUS', kindLabel: 'Bonus', employeeId: 'EMP-P', employeeName: 'Priya', department: 'Engineering',
  amount: '10000.00', payMonth: 'OCT 2026', reason: 'Q2 target met', status: 'APPROVED',
  requestedBy: 'manager', createdAt: '2026-10-18T09:30:00Z', canCancel: true, runStatus: 'MANAGER_REVIEW', missed: false, ...over,
});

function serve({ team = [PRIYA, ARUN], requests = [], months = MONTHS, structure = STRUCTURE, skipped = [] } = {}) {
  api.get.mockImplementation((url) => {
    const data = {
      '/manager/compensation/team': team,
      '/manager/compensation/pay-months': months,
      '/manager/compensation/structure': structure,
      '/manager/compensation/requests': requests,
      '/manager/compensation/skipped-months': skipped,
    }[url];
    return data === undefined ? Promise.reject(new Error(`unexpected GET ${url}`)) : Promise.resolve({ data: { data } });
  });
}

const show = async (opts) => {
  serve(opts);
  render(<MemoryRouter><Compensation /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Your team' });
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Compensation — the team', () => {
  it('lists the people who report to the manager with their CTC and where a raise stands', async () => {
    await show();
    const priya = screen.getByRole('row', { name: /Priya/ });
    expect(within(priya).getByText('₹7,20,000')).toBeInTheDocument();
    expect(within(priya).getByText('₹60,000')).toBeInTheDocument();
    expect(within(priya).getByRole('button', { name: 'Propose a raise for Priya' })).toBeEnabled();

    const arun = screen.getByRole('row', { name: /Arun/ });
    expect(within(arun).getByText('+10.00% from APR 2026')).toBeInTheDocument();
    expect(within(arun).getByText('Waiting for HR')).toBeInTheDocument();
    expect(within(arun).queryByRole('button', { name: /Propose a raise/ })).not.toBeInTheDocument();
  });

  const probationer = (eligibility) => ({ ...PRIYA, status: 'Probation', onProbation: true, probationEndDate: '2027-03-01', eligibility });

  it('someone on probation is marked ineligible and no raise can be proposed, with the reason on the button', async () => {
    const reason = 'Priya is currently on probation (until 1 Mar 2027) and is not eligible for an increment until confirmed.';
    await show({ team: [probationer({ state: 'PROBATION', label: 'Ineligible: on probation', reason, raise: false, extraPay: true })] });
    const row = screen.getByRole('row', { name: /Priya/ });
    expect(within(row).getByTestId('on-probation')).toHaveTextContent('a raise can be proposed once they are confirmed');
    expect(within(row).getByTestId('eligibility')).toHaveTextContent('Ineligible: on probation');
    const button = within(row).getByRole('button', { name: 'Propose a raise for Priya' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', reason);
  });

  it('with an HR exception a raise can be proposed, and the dialog says why', async () => {
    await show({ team: [probationer({ state: 'EXCEPTION', label: 'Eligible: probation waived',
      reason: 'HR allowed a raise during probation: retention', raise: true, extraPay: true })] });
    fireEvent.click(screen.getByRole('button', { name: 'Propose a raise for Priya' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('probation-note')).toHaveTextContent('HR allowed a raise during probation: retention');
  });

  it('someone not on probation shows no probation line', async () => {
    await show();
    expect(within(screen.getByRole('row', { name: /Priya/ })).queryByTestId('on-probation')).not.toBeInTheDocument();
  });

  it('says so when no one reports to the manager', async () => {
    await show({ team: [] });
    expect(screen.getByText('No one reports to you yet.')).toBeInTheDocument();
  });

  it('the Admin portal shows the same screen for HR staff, managers and the Admin\'s reports, and says HR decides', async () => {
    serve({ team: [{ ...PRIYA, role: 'HR' }, ARUN] });
    render(<MemoryRouter><Compensation scope="admin" /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'HR staff, managers and your reports' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your team' })).not.toBeInTheDocument();
    expect(screen.getByText(/for HR staff, managers and the people who report to you\. HR decides every request/)).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Priya/ })).getByText('HR')).toBeInTheDocument();
    // same calls and the same row actions as a manager's: only the wording changes
    expect(api.get).toHaveBeenCalledWith('/manager/compensation/team');
    expect(within(screen.getByRole('row', { name: /Priya/ })).getByRole('button', { name: 'Propose a raise for Priya' })).toBeEnabled();
  });

  it('the Admin screen has its own empty message', async () => {
    serve({ team: [] });
    render(<MemoryRouter><Compensation scope="admin" /></MemoryRouter>);
    expect(await screen.findByText('There is nobody for you to propose for yet: no HR staff, managers or reports.')).toBeInTheDocument();
  });

  it('a load failure is shown with a way to try again, not a blank page', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'Server unavailable' } } });
    render(<MemoryRouter><Compensation /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');

    serve();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Your team' })).toBeInTheDocument();
  });
});

describe('Compensation — proposing a raise', () => {
  // Most of these use a 25% raise, which is more than an annual increment can be (3% to 20%) and inside a promotion's (8% to 30%),
  // so the dialog is opened on the promotion increment; what is under test is everything else about proposing a raise.
  const choose = (dialog, code) => fireEvent.change(within(dialog).getByLabelText('Kind of raise'), { target: { value: code } });
  const openOnAnnual = async (opts) => {
    await show(opts);
    fireEvent.click(screen.getByRole('button', { name: 'Propose a raise for Priya' }));
    return screen.findByRole('dialog');
  };
  const open = async (opts) => {
    const dialog = await openOnAnnual(opts);
    choose(dialog, 'PROMOTION_INCREMENT');
    return dialog;
  };

  it('opens on the first month after probation when it ran into this cycle, and will not send an earlier one', async () => {
    const confirmed = { ...PRIYA, raiseFromCycle: '2026-10-21', raiseFromPayMonth: 'NOV 2026' };
    const dialog = await openOnAnnual({ team: [confirmed] });
    const month = within(dialog).getByLabelText('First pay month on the new CTC');
    expect(month).toHaveValue('2026-10-21');
    expect(within(dialog).queryByTestId('too-early')).not.toBeInTheDocument();
    fireEvent.change(month, { target: { value: '2026-09-21' } });
    expect(within(dialog).getByTestId('too-early')).toHaveTextContent('a raise can start from NOV 2026 pay');
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();
  });

  it('opens on the current CTC, the first kind of raise, and the earliest open pay month', async () => {
    const dialog = await openOnAnnual();
    expect(within(dialog).getByText('₹7,20,000', { selector: 'b' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Kind of raise')).toHaveValue('ANNUAL_INCREMENT');
    expect(within(dialog).getByLabelText('First pay month on the new CTC')).toHaveValue('2026-09-21');   // OCT 2026: still open
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();
  });

  it('offers the kinds of raise the pay structure has, and says what the one chosen allows and how often', async () => {
    const dialog = await openOnAnnual();
    expect(within(within(dialog).getByLabelText('Kind of raise')).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Annual increment (appraisal)', 'Promotion or role-change increment']);
    expect(within(dialog).getByTestId('type-help')).toHaveTextContent('3% to 20% rise, once a year. Once a year at the appraisal.');

    choose(dialog, 'PROMOTION_INCREMENT');
    expect(within(dialog).getByTestId('type-help')).toHaveTextContent('8% to 30% rise, once a year.');
  });

  it('puts the least a raise of this kind can reach where an example used to be, and says the range in rupees for this person', async () => {
    const dialog = await openOnAnnual();
    expect(within(dialog).getByLabelText('New annual CTC (₹)')).toHaveAttribute('placeholder', '7,41,600');
    expect(within(dialog).getByTestId('raise-range')).toHaveTextContent('For Priya this kind of raise is between ₹7,41,600 and ₹8,64,000 a year.');

    choose(dialog, 'PROMOTION_INCREMENT');
    expect(within(dialog).getByLabelText('New annual CTC (₹)')).toHaveAttribute('placeholder', '7,77,600');
    expect(within(dialog).getByTestId('raise-range')).toHaveTextContent('between ₹7,77,600 and ₹9,36,000 a year');
  });

  it('a raise below the least or above the most for its kind is refused before sending, naming the kind and the rupees', async () => {
    const dialog = await openOnAnnual();
    const box = within(dialog).getByLabelText('New annual CTC (₹)');
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Appraisal' } });

    fireEvent.change(box, { target: { value: '735000' } });
    expect(within(dialog).getByText(/below the least for Annual increment \(appraisal\): 3% to 20% rise, so at least ₹7,41,600/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();

    fireEvent.change(box, { target: { value: '9,00,000' } });
    expect(within(dialog).getByText(/above the most for Annual increment \(appraisal\): 3% to 20% rise, so at most ₹8,64,000/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();

    fireEvent.change(box, { target: { value: '8,00,000' } });
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();
  });

  it('the same raise can be fine as one kind and too much as another', async () => {
    const dialog = await openOnAnnual();
    fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '9,00,000' } });
    expect(within(dialog).getByText(/above the most for Annual increment/)).toBeInTheDocument();

    choose(dialog, 'PROMOTION_INCREMENT');

    expect(within(dialog).queryByText(/above the most/)).not.toBeInTheDocument();
    expect(within(dialog).getByTestId('raise-preview')).toHaveTextContent('+25.00%');
  });

  it('shows what the raise is worth as you type, in numbers and in words', async () => {
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '9,00,000' } });

    const preview = within(dialog).getByTestId('raise-preview');
    expect(preview).toHaveTextContent('+25.00%');
    // Priya's record is not yet re-worked to the CTC rule (60,000 on 7,20,000), so it keeps its proportion: 75,000, 15,000 more
    expect(preview).toHaveTextContent('adds ₹15,000 a month');
    expect(preview).toHaveTextContent('Nine Lakh Rupees Only');
  });

  it('refuses a figure that is not higher, has paise, or is a likely typo, and keeps Send disabled', async () => {
    const dialog = await open();
    const box = within(dialog).getByLabelText('New annual CTC (₹)');
    const send = within(dialog).getByRole('button', { name: 'Send to HR' });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Appraisal' } });

    fireEvent.change(box, { target: { value: '700000' } });
    expect(within(dialog).getByText(/must be higher than the current one/)).toBeInTheDocument();
    expect(send).toBeDisabled();

    fireEvent.change(box, { target: { value: '900000.5' } });
    expect(within(dialog).getByText(/whole-rupee/)).toBeInTheDocument();

    fireEvent.change(box, { target: { value: '100000001' } });
    expect(within(dialog).getByText(/looks like a typing mistake/)).toBeInTheDocument();
    expect(send).toBeDisabled();

    fireEvent.change(box, { target: { value: '900000' } });
    expect(send).toBeEnabled();
  });

  it('accepts any percentage raise (e.g. 40% or 200%) when the pay type is uncapped', async () => {
    const uncappedStructure = {
      ...STRUCTURE,
      types: STRUCTURE.types.map((t) => (t.kind === 'INCREMENT' ? { ...t, rangeText: 'any percentage rise' } : t)),
    };
    const uncappedPriya = { ...PRIYA, annualCtc: '300000.00', monthlyGross: '25000.00', ranges: {} };
    const dialog = await openOnAnnual({ team: [uncappedPriya], structure: uncappedStructure });
    expect(within(dialog).getByTestId('type-help')).toHaveTextContent('any percentage rise, once a year.');

    const box = within(dialog).getByLabelText('New annual CTC (₹)');
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Strong performance' } });
    fireEvent.change(box, { target: { value: '420000' } });
    expect(within(dialog).getByTestId('raise-preview')).toHaveTextContent('+40.00%');
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();

    fireEvent.change(box, { target: { value: '900000' } });
    expect(within(dialog).getByTestId('raise-preview')).toHaveTextContent('+200.00%');
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();
  });

  it('will not send without a reason, even with a good figure: HR needs to know why', async () => {
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '900000' } });
    const send = within(dialog).getByRole('button', { name: 'Send to HR' });
    expect(send).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: '    ' } });
    expect(send).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Promoted' } });
    expect(send).toBeEnabled();
  });

  it('says that HR decides every raise', async () => {
    const dialog = await open();
    expect(dialog).toHaveTextContent('HR decides every raise. It takes effect only once HR has approved it.');
  });

  it('a month that is already paid says its paid months will become arrears, and when', async () => {
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('First pay month on the new CTC'), { target: { value: '2026-07-21' } });

    expect(within(dialog).getByTestId('arrears-note')).toHaveTextContent('AUG 2026 pay is already closed');
    expect(within(dialog).getByTestId('arrears-note')).toHaveTextContent('paid with OCT 2026 pay');
    expect(within(dialog).getByRole('option', { name: 'AUG 2026 — already paid' })).toBeInTheDocument();
    expect(within(dialog).getByRole('option', { name: 'OCT 2026 (current)' })).toBeInTheDocument();
  });

  it('says why a month is closed, and that a month with no payroll run pays nothing instead of promising arrears for it', async () => {
    const withStates = [
      month('DEC 2026', 12, 2026, '2026-11-21', { state: 'OPEN' }),
      month('NOV 2026', 11, 2026, '2026-10-21', { state: 'OPEN' }),
      month('OCT 2026', 10, 2026, '2026-09-21', { current: true, runStatus: 'MANAGER_REVIEW', state: 'OPEN' }),
      month('SEP 2026', 9, 2026, '2026-08-21', { past: true, payable: false, runStatus: 'APPROVED', state: 'SIGNED_OFF' }),
      month('AUG 2026', 8, 2026, '2026-07-21', { past: true, payable: false, runStatus: 'PAID', state: 'PAID' }),
      month('JUL 2026', 7, 2026, '2026-06-21', { past: true, payable: false, state: 'NO_RUN' }),
    ];
    const dialog = await open({ months: withStates });

    expect(within(dialog).getByRole('option', { name: 'JUL 2026 — no payroll run' })).toBeInTheDocument();
    expect(within(dialog).getByRole('option', { name: 'AUG 2026 — already paid' })).toBeInTheDocument();
    expect(within(dialog).getByRole('option', { name: 'SEP 2026 — signed off' })).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('First pay month on the new CTC'), { target: { value: '2026-06-21' } });
    const note = within(dialog).getByTestId('arrears-note');
    expect(note).toHaveTextContent('No payroll was run in OFPS for JUL 2026, so the raise pays nothing for it.');
    expect(note).toHaveTextContent('AUG 2026 pay is already closed. The difference for the months already paid, from AUG 2026');
  });

  describe('the yearly limit of the kind of raise', () => {
    const MONTHS_FY = [
      month('APR 2027', 4, 2027, '2027-03-21', { financialYear: '2027-28' }),
      month('NOV 2026', 11, 2026, '2026-10-21', { financialYear: '2026-27' }),
      month('OCT 2026', 10, 2026, '2026-09-21', { current: true, financialYear: '2026-27' }),
    ];
    const openFor = async (person, structure = STRUCTURE) => {
      const dialog = await openOnAnnual({ team: [person], months: MONTHS_FY, structure });
      return dialog;
    };
    const fill = (dialog) => {
      fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '8,00,000' } });
      fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Annual review' } });
    };

    it('says how many of this kind of raise the person has in the year of the month chosen', async () => {
      const dialog = await openFor({ ...PRIYA, usageByYear: { ANNUAL_INCREMENT: { '2026-27': 1 } } }, withLimit('ANNUAL_INCREMENT', 2));

      expect(within(dialog).getByTestId('yearly-use')).toHaveTextContent('Annual increment (appraisal) in 2026-27: 1 of 2.');
      expect(within(dialog).queryByTestId('yearly-limit')).not.toBeInTheDocument();
    });

    it('at the limit it says so, names when the next can start, and will not send', async () => {
      const dialog = await openFor({ ...PRIYA, usageByYear: { ANNUAL_INCREMENT: { '2026-27': 1 } } });
      fill(dialog);

      expect(within(dialog).getByTestId('yearly-limit')).toHaveTextContent(
        'Priya already has 1 of the 1 annual increment (appraisal) allowed in 2026-27. Choose APR 2027 pay or a later month.');
      expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();
    });

    it('a month in the next year is a fresh count and can be sent', async () => {
      const dialog = await openFor({ ...PRIYA, usageByYear: { ANNUAL_INCREMENT: { '2026-27': 1 } } });
      fill(dialog);

      fireEvent.change(within(dialog).getByLabelText('First pay month on the new CTC'), { target: { value: '2027-03-21' } });

      expect(within(dialog).getByTestId('yearly-use')).toHaveTextContent('Annual increment (appraisal) in 2027-28: 0 of 1.');
      expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();
    });

    it('each kind of raise counts on its own: an annual increment already in the year does not stop a promotion', async () => {
      const dialog = await openFor({ ...PRIYA, usageByYear: { ANNUAL_INCREMENT: { '2026-27': 1 } } });
      fill(dialog);
      expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();

      choose(dialog, 'PROMOTION_INCREMENT');

      expect(within(dialog).getByTestId('yearly-use')).toHaveTextContent('Promotion or role-change increment in 2026-27: 0 of 1.');
      expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();
    });

    it('with no limit (0) nothing is shown or enforced', async () => {
      const dialog = await openFor({ ...PRIYA, usageByYear: { ANNUAL_INCREMENT: { '2026-27': 5 } } }, withLimit('ANNUAL_INCREMENT', 0));
      fill(dialog);

      expect(within(dialog).queryByTestId('yearly-use')).not.toBeInTheDocument();
      expect(within(dialog).queryByTestId('yearly-limit')).not.toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();
    });
  });

  it('sends the proposal with the pay type, as the server expects it, then closes and reloads', async () => {
    api.post.mockResolvedValue({ data: { message: 'Raise proposed for Priya. HR will review it.' } });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '9,00,000' } });
    fireEvent.change(within(dialog).getByLabelText('First pay month on the new CTC'), { target: { value: '2026-10-21' } });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: '  Promoted to team lead  ' } });
    api.get.mockClear();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to HR' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/manager/compensation/increments', {
      employeeId: 'EMP-P', payType: 'PROMOTION_INCREMENT', newAnnualCtc: 900000, payMonth: 11, payYear: 2026, reason: 'Promoted to team lead',
    }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith('Raise proposed for Priya. HR will review it.');
    expect(api.get).toHaveBeenCalledWith('/manager/compensation/requests');
  });

  it('keeps the dialog and what was typed when the server refuses, and shows why', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'There is already an open raise proposal for Priya.' } } });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '900000' } });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Appraisal' } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to HR' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already an open raise proposal');
    expect(within(dialog).getByLabelText('New annual CTC (₹)')).toHaveValue('900000');
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeEnabled();
  });

  it('closes on Escape and on Cancel without sending anything', async () => {
    const dialog = await open();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(dialog).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('without a structure (it could not be read) no raise can be sent: there is no kind to choose', async () => {
    const dialog = await openOnAnnual({ structure: { types: [], reviewed: false } });
    fireEvent.change(within(dialog).getByLabelText('New annual CTC (₹)'), { target: { value: '900000' } });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Appraisal' } });
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();
  });
});

describe('Compensation — bonus and allowances', () => {
  const openTab = async (opts) => {
    await show(opts);
    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    return screen.findByRole('heading', { name: 'Add a payment' });
  };
  const AMOUNT = 'Amount (₹)';
  const REASON = 'Reason (it goes on the payroll record)';
  const pick = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('says every payment goes to HR whatever its size: there is no amount below which it is approved at once', async () => {
    await openTab();
    expect(screen.getByTestId('hr-note')).toHaveTextContent('Every payment goes to HR for approval, whatever its size.');
    expect(screen.queryByTestId('limit-note')).not.toBeInTheDocument();
    expect(screen.queryByText(/approved at once/)).not.toBeInTheDocument();
  });

  it('offers only the pay months that can still take a payment', async () => {
    await openTab();
    const months = within(screen.getByLabelText('Paid with the salary of')).getAllByRole('option').map((o) => o.textContent);
    expect(months).toEqual(['OCT 2026 (current)', 'NOV 2026', 'DEC 2026']);
    expect(screen.getByLabelText('Paid with the salary of')).toHaveValue('2026-09-21');
  });

  it('offers the pay types of the structure under the three kinds, and the team to choose from', async () => {
    await openTab();
    const what = screen.getByLabelText('What for');
    expect(within(what).getAllByRole('group').map((g) => g.getAttribute('label'))).toEqual(['Bonus', 'Performance allowance', 'Arrears']);
    expect(within(what).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Annual performance bonus (variable pay)', 'Festival bonus (Diwali)', 'Spot award (recognition)',
      'Quarterly performance allowance', 'Arrears: salary of a skipped month']);
    expect(within(screen.getByLabelText('Employee')).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Choose…', 'Priya (EMP-P)', 'Arun (EMP-A)']);
  });

  it('says what the pay type chosen allows and how often, before anyone is chosen', async () => {
    await openTab();
    expect(screen.getByTestId('type-help')).toHaveTextContent('5% to 20% of annual CTC, once a year.');
    expect(screen.getByTestId('amount-range')).toHaveTextContent('5% to 20% of annual CTC.');

    pick('What for', 'SPOT_AWARD');
    expect(screen.getByTestId('type-help')).toHaveTextContent('₹1,000 to ₹10,000, 4 a year.');
  });

  it('once an employee is chosen it says the range in rupees for them, and puts the least where an example used to be', async () => {
    await openTab();
    pick('What for', 'SPOT_AWARD');
    pick('Employee', 'EMP-P');

    expect(screen.getByLabelText(AMOUNT)).toHaveAttribute('placeholder', '1,000');
    expect(screen.getByTestId('amount-range')).toHaveTextContent('For Priya: between ₹1,000 and ₹10,000.');

    pick('What for', 'PERFORMANCE_BONUS');
    expect(screen.getByLabelText(AMOUNT)).toHaveAttribute('placeholder', '36,000');
    expect(screen.getByTestId('amount-range')).toHaveTextContent('For Priya: between ₹36,000 and ₹1,44,000.');
  });

  it('an amount outside the range of its pay type is refused before it is sent, naming the type and the rupees', async () => {
    await openTab();
    pick('What for', 'SPOT_AWARD');
    pick('Employee', 'EMP-P');
    pick(REASON, 'Q2 target met');
    const add = screen.getByRole('button', { name: 'Send to HR' });

    pick(AMOUNT, '999');
    expect(screen.getByText('Below the least for Spot award (recognition): at least ₹1,000.')).toBeInTheDocument();
    expect(add).toBeDisabled();

    pick(AMOUNT, '10,001');
    expect(screen.getByText('Above the most for Spot award (recognition): at most ₹10,000.')).toBeInTheDocument();
    expect(add).toBeDisabled();

    pick(AMOUNT, '10,000');
    expect(add).toBeEnabled();
  });

  it('the same amount is fine for one pay type and too much for another', async () => {
    await openTab();
    pick('Employee', 'EMP-P');
    pick(REASON, 'Diwali');
    pick(AMOUNT, '30,000');

    pick('What for', 'FESTIVAL_BONUS');
    expect(screen.getByText('Above the most for Festival bonus (Diwali): at most ₹25,000.')).toBeInTheDocument();

    pick('What for', 'PERFORMANCE_BONUS');
    expect(screen.getByRole('button', { name: 'Send to HR' })).toBeDisabled();       // 30,000 is below 5% of 7,20,000
    expect(screen.getByText('Below the least for Annual performance bonus (variable pay): at least ₹36,000.')).toBeInTheDocument();
  });

  it('a pay type measured against CTC says so when the person has no CTC on record', async () => {
    await openTab({ team: [{ ...PRIYA, ranges: {} }] });
    pick('Employee', 'EMP-P');
    expect(screen.getByTestId('amount-range')).toHaveTextContent('Priya has no CTC on record, so the range cannot be worked out. Ask the Admin to set it first.');
  });

  it('keeps Send to HR disabled until everything is filled in, and flags a bad amount', async () => {
    await openTab();
    pick('What for', 'SPOT_AWARD');
    const add = screen.getByRole('button', { name: 'Send to HR' });
    expect(add).toBeDisabled();

    pick('Employee', 'EMP-P');
    pick(REASON, 'Q2 target met');
    pick(AMOUNT, '0');
    expect(screen.getByText('Enter an amount greater than zero.')).toBeInTheDocument();
    expect(add).toBeDisabled();

    pick(AMOUNT, '1000.255');
    expect(screen.getByText(/at most two decimal places/)).toBeInTheDocument();
    expect(add).toBeDisabled();

    pick(AMOUNT, '5,000');
    expect(screen.getByText('Five Thousand Rupees Only')).toBeInTheDocument();
    expect(add).toBeEnabled();
  });

  it('puts a whole amount into words, but shows paise as figures (the words would round them)', async () => {
    await openTab();
    pick(AMOUNT, '1,25,000');
    expect(screen.getByTestId('amount-preview')).toHaveTextContent('One Lakh Twenty Five Thousand Rupees Only');

    pick(AMOUNT, '1,25,000.50');
    expect(screen.getByTestId('amount-preview')).toHaveTextContent('₹1,25,000.50');
    expect(screen.getByTestId('amount-preview')).not.toHaveTextContent('Rupees Only');
  });

  it('sends the payment with its pay type, shows the server\'s own message about where it went, and clears the form', async () => {
    api.post.mockResolvedValue({ data: { message: 'Quarterly performance allowance of ₹10,000 for Priya is with HR for approval, for NOV 2026 pay.' } });
    await openTab();
    pick('Employee', 'EMP-P');
    pick('What for', 'QUARTERLY_PERFORMANCE_ALLOWANCE');
    pick(AMOUNT, '10,000');
    pick('Paid with the salary of', '2026-10-21');
    pick(REASON, ' Top performer ');

    fireEvent.click(screen.getByRole('button', { name: 'Send to HR' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/manager/compensation/adjustments', {
      employeeId: 'EMP-P', payType: 'QUARTERLY_PERFORMANCE_ALLOWANCE', amount: 10000, payMonth: 11, payYear: 2026, reason: 'Top performer',
    }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(
      'Quarterly performance allowance of ₹10,000 for Priya is with HR for approval, for NOV 2026 pay.'));
    expect(screen.getByLabelText(AMOUNT)).toHaveValue('');
    expect(screen.getByLabelText(REASON)).toHaveValue('');
  });

  describe('the yearly limit of each pay type', () => {
    const MONTHS_FY = [
      month('APR 2027', 4, 2027, '2027-03-21', { financialYear: '2027-28' }),
      month('NOV 2026', 11, 2026, '2026-10-21', { financialYear: '2026-27' }),
      month('OCT 2026', 10, 2026, '2026-09-21', { current: true, runStatus: 'MANAGER_REVIEW', financialYear: '2026-27' }),
    ];
    const tab = (person, structure = STRUCTURE) => openTab({ team: [person], months: MONTHS_FY, structure });
    const fillIn = (type = 'SPOT_AWARD', amount = '5000') => {
      pick('Employee', 'EMP-P');
      pick('What for', type);
      pick(AMOUNT, amount);
      pick(REASON, 'Recognition');
    };

    it('says how many of the pay type the person has in the year, once an employee is chosen', async () => {
      await tab({ ...PRIYA, usageByYear: { SPOT_AWARD: { '2026-27': 3 } } });
      pick('What for', 'SPOT_AWARD');
      expect(screen.queryByTestId('yearly-use')).not.toBeInTheDocument();

      pick('Employee', 'EMP-P');

      expect(screen.getByTestId('yearly-use')).toHaveTextContent('Spot award (recognition) for Priya in 2026-27: 3 of 4.');
    });

    it('at the limit a payment says why and cannot be sent; the next year opens a fresh count', async () => {
      await tab({ ...PRIYA, usageByYear: { FESTIVAL_BONUS: { '2026-27': 1 } } });
      fillIn('FESTIVAL_BONUS', '20000');

      expect(screen.getByTestId('yearly-limit')).toHaveTextContent(
        'Priya already has 1 of the 1 festival bonus (diwali) allowed in 2026-27. Choose APR 2027 pay or a later month.');
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeDisabled();

      pick('Paid with the salary of', '2027-03-21');

      expect(screen.getByTestId('yearly-use')).toHaveTextContent('Festival bonus (Diwali) for Priya in 2027-28: 0 of 1.');
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeEnabled();
    });

    it('each pay type counts on its own: a full festival bonus does not stop a spot award', async () => {
      await tab({ ...PRIYA, usageByYear: { FESTIVAL_BONUS: { '2026-27': 1 } } });
      fillIn('FESTIVAL_BONUS', '5000');
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeDisabled();

      pick('What for', 'SPOT_AWARD');

      expect(screen.queryByTestId('yearly-limit')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeEnabled();
    });

    it('with no limit (0) nothing is shown or enforced', async () => {
      await tab({ ...PRIYA, usageByYear: { SPOT_AWARD: { '2026-27': 9 } } }, withLimit('SPOT_AWARD', 0));
      fillIn();

      expect(screen.queryByTestId('yearly-limit')).not.toBeInTheDocument();
      expect(screen.queryByTestId('yearly-use')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeEnabled();
    });

    it('reads the limit of THIS pay type from the structure, not a fixed one', async () => {
      await tab({ ...PRIYA, usageByYear: { SPOT_AWARD: { '2026-27': 2 } } }, withLimit('SPOT_AWARD', 2));
      fillIn();

      expect(screen.getByTestId('yearly-limit')).toHaveTextContent('Priya already has 2 of the 2 spot award (recognition) allowed in 2026-27.');
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeDisabled();
    });
  });

  describe('the salary of a month the company skipped', () => {
    const SKIPPED = [
      { cycleStart: '2026-07-21', month: 8, year: 2026, label: 'AUG 2026', financialYear: '2026-27', annualCtc: '720000.00', monthlyPay: '60000.00',
        least: '15000.00', most: '60000.00', requestId: null },
      { cycleStart: '2026-06-21', month: 7, year: 2026, label: 'JUL 2026', financialYear: '2026-27', annualCtc: '720000.00', monthlyPay: '60000.00',
        least: '15000.00', most: '60000.00', requestId: 7 },
    ];
    const start = async () => {
      await openTab({ skipped: SKIPPED });
      pick('What for', 'ARREARS_SKIPPED_SALARY');
    };

    it('asks which month was skipped, listing the months the server offers, and not the one already asked for', async () => {
      await start();
      expect(screen.getByLabelText('Month whose salary was skipped')).toBeDisabled();
      expect(screen.getByText('Choose an employee first')).toBeInTheDocument();

      pick('Employee', 'EMP-P');

      await waitFor(() => expect(screen.getByLabelText('Month whose salary was skipped')).toBeEnabled());
      expect(api.get).toHaveBeenCalledWith('/manager/compensation/skipped-months', { params: { employeeId: 'EMP-P' } });
      const options = within(screen.getByLabelText('Month whose salary was skipped')).getAllByRole('option');
      expect(options.map((o) => o.textContent)).toEqual(['Choose…', 'AUG 2026', 'JUL 2026 — already asked for (request #7)']);
      expect(options[2]).toBeDisabled();
      expect(screen.getByTestId('skipped-help')).toHaveTextContent('Only months OFPS holds no payroll for are listed');
    });

    it('is not shown for any other pay type', async () => {
      await openTab({ skipped: SKIPPED });
      expect(screen.queryByLabelText('Month whose salary was skipped')).not.toBeInTheDocument();
    });

    it('the month chosen gives the range: what that month paid, and the least and most a skipped salary can be for it', async () => {
      await start();
      pick('Employee', 'EMP-P');
      await waitFor(() => expect(screen.getByLabelText('Month whose salary was skipped')).toBeEnabled());
      pick('Month whose salary was skipped', '2026-07-21');

      expect(screen.getByTestId('skipped-range')).toHaveTextContent(
        'AUG 2026 pay was ₹60,000 a month (₹7,20,000 a year), so a skipped salary of that month can be ₹15,000 to ₹60,000.');
      expect(screen.getByLabelText(AMOUNT)).toHaveAttribute('placeholder', '15,000');
      expect(screen.getByTestId('amount-range')).toHaveTextContent('between ₹15,000 and ₹60,000');

      pick(AMOUNT, '70,000');
      expect(screen.getByText('Above the most for Arrears: salary of a skipped month: at most ₹60,000.')).toBeInTheDocument();
    });

    it('cannot be sent until a month is chosen, and sends the month with the payment', async () => {
      api.post.mockResolvedValue({ data: { message: 'Done.' } });
      await start();
      pick('Employee', 'EMP-P');
      await waitFor(() => expect(screen.getByLabelText('Month whose salary was skipped')).toBeEnabled());
      pick(AMOUNT, '60,000');
      pick(REASON, 'The company could not pay August');
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeDisabled();

      pick('Month whose salary was skipped', '2026-07-21');
      expect(screen.getByRole('button', { name: 'Send to HR' })).toBeEnabled();
      fireEvent.click(screen.getByRole('button', { name: 'Send to HR' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledWith('/manager/compensation/adjustments', {
        employeeId: 'EMP-P', payType: 'ARREARS_SKIPPED_SALARY', amount: 60000, payMonth: 10, payYear: 2026,
        reason: 'The company could not pay August', relatesMonth: 8, relatesYear: 2026,
      }));
    });

    it('says so when there is no month to choose, or the months could not be read', async () => {
      serve({ skipped: [] });
      render(<MemoryRouter><Compensation /></MemoryRouter>);
      await screen.findByRole('heading', { name: 'Your team' });
      fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
      pick('What for', 'ARREARS_SKIPPED_SALARY');
      pick('Employee', 'EMP-P');
      expect(await screen.findByText('No month to choose')).toBeInTheDocument();

      api.get.mockImplementation((url) => (url === '/manager/compensation/skipped-months'
        ? Promise.reject({ response: { data: { message: 'You can only add a payment for someone who reports to you.' } } })
        : Promise.resolve({ data: { data: url.endsWith('structure') ? STRUCTURE : [] } })));
      pick('Employee', 'EMP-A');
      expect(await screen.findByText('You can only add a payment for someone who reports to you.')).toBeInTheDocument();
    });
  });

  it('shows the pay structure for payments, folded away, with every pay type and how often', async () => {
    await openTab();
    const panel = screen.getByTestId('pay-structure');
    expect(panel).not.toHaveAttribute('open');
    expect(within(panel).getByTestId('structure-SPOT_AWARD')).toHaveTextContent('Spot award (recognition)₹1,000 to ₹10,000');
    expect(within(panel).getByTestId('structure-SPOT_AWARD')).toHaveTextContent('4 a year');
    expect(within(panel).getByTestId('structure-ARREARS_SKIPPED_SALARY')).toHaveTextContent('0.25 to 1 month of pay');
    expect(within(panel).queryByTestId('structure-ANNUAL_INCREMENT')).not.toBeInTheDocument();       // that is on the Raises tab
    expect(panel).toHaveTextContent('Every request goes to HR for approval, whatever its size.');
  });

  it('says the structure is still the starting one when Admin has not adopted it', async () => {
    await openTab({ structure: { ...STRUCTURE, reviewed: false } });
    expect(screen.getByTestId('pay-structure')).toHaveTextContent('starting figures for an IT company');
  });

  it('shows why when the server refuses, and keeps what was typed', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'OCT 2026 pay is closed: its payroll run is signed off.' } } });
    await openTab();
    pick('What for', 'SPOT_AWARD');
    pick('Employee', 'EMP-P');
    pick(AMOUNT, '5000');
    pick(REASON, 'Spot award');

    fireEvent.click(screen.getByRole('button', { name: 'Send to HR' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('OCT 2026 pay is closed');
    expect(screen.getByLabelText(AMOUNT)).toHaveValue('5000');
  });
});

describe('Compensation — the requests', () => {
  it('raises and payments are listed on their own tabs', async () => {
    await show({ requests: [raise(), payment()] });
    expect(within(screen.getByLabelText('Raise requests')).getAllByTestId('request-card')).toHaveLength(1);
    expect(screen.queryByText(/Q2 target met/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    expect(await screen.findByText(/Q2 target met/)).toBeInTheDocument();
    expect(screen.queryByText(/Annual appraisal/)).not.toBeInTheDocument();
  });

  it('a raise shows both CTCs, the percentage and the month, and where it stands', async () => {
    await show({ requests: [raise()] });
    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Raise · Priya (EMP-P)');
    expect(card).toHaveTextContent('₹7,20,000 → ₹9,00,000 a year (+25.00%) from NOV 2026 pay');
    expect(card).toHaveTextContent('Waiting for HR');
    expect(card).toHaveTextContent('Reason: Annual appraisal');
    expect(card).toHaveTextContent('Requested 18 Oct 2026, 03:00 pm IST by manager');
  });

  it('an approved raise that was back-dated shows the arrears HR queued', async () => {
    await show({ requests: [raise({
      status: 'APPROVED', canCancel: false, reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Matches the appraisal',
      arrears: [{ id: 55, amount: '29032.00', payMonth: 'OCT 2026', status: 'APPROVED' }],
    })] });
    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Approved');
    expect(screen.getByTestId('decision-line')).toHaveTextContent('Approved by hr.priya on 19 Oct 2026, 10:00 am IST — “Matches the appraisal”');
    expect(screen.getByTestId('arrears-line')).toHaveTextContent('Arrears of ₹29,032 for the months already paid, queued for OCT 2026 pay.');
  });

  it('a rejection shows who rejected it and why', async () => {
    await show({ requests: [raise({
      status: 'REJECTED', canCancel: false, reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Not in budget this quarter',
    })] });
    expect(screen.getByTestId('decision-line')).toHaveTextContent('Rejected by hr.priya');
    expect(screen.getByTestId('decision-line')).toHaveTextContent('“Not in budget this quarter”');
    expect(screen.getByTestId('request-card')).toHaveTextContent('Rejected');
  });

  // A raise HR took back, while that could be done (it cannot be now), still has to read as not in effect to the manager who proposed it.
  it('a raise HR approved and then reversed says who took it back and why, and that it is not in effect', async () => {
    await show({ requests: [raise({
      status: 'REVOKED', canCancel: false, reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Matches the appraisal',
      revokedBy: 'hr.sam', revokedAt: '2026-10-20T04:30:00Z', revokeReason: 'Wrong person',
    })] });

    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Reversed');
    expect(screen.getByTestId('decision-line')).toHaveTextContent(
      'Reversed by hr.sam on 20 Oct 2026, 10:00 am IST — “Wrong person”. The raise is not in effect.');
    expect(screen.getByTestId('decision-line')).not.toHaveTextContent('Approved by');
  });

  it('a payment says where it is, and every approved one was approved by HR: there is no approval by a limit', async () => {
    await show({ requests: [
      payment({ id: 1, reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', amount: '40000.00' }),
      payment({ id: 2, status: 'APPLIED', canCancel: false }),
      payment({ id: 3, missed: true, runStatus: 'PAID', canCancel: true }),
    ] });
    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    const cards = await screen.findAllByTestId('request-card');
    expect(cards[0]).toHaveTextContent('HR approved — queued for OCT 2026');
    expect(cards[0]).toHaveTextContent('₹40,000 in OCT 2026 pay');
    expect(cards[0]).toHaveTextContent('Approved by hr.priya');
    expect(cards[0]).not.toHaveTextContent('monthly limit');
    expect(cards[1]).toHaveTextContent('In the OCT 2026 payroll run');
    expect(cards[2]).toHaveTextContent('Missed — OCT 2026 is closed');
  });

  it('a request is named by its pay type, and a raise by the kind of raise it is', async () => {
    await show({ requests: [raise({ payTypeLabel: 'Promotion or role-change increment' }), payment({ payTypeLabel: 'Spot award (recognition)' })] });
    expect(screen.getByTestId('request-card')).toHaveTextContent('Promotion or role-change increment · Priya (EMP-P)');
    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    expect(await screen.findByTestId('request-card')).toHaveTextContent('Spot award (recognition) · Priya (EMP-P)');
  });

  it('the salary of a skipped month says which month it was for', async () => {
    await show({ requests: [payment({
      kind: 'ARREARS', kindLabel: 'Arrears', payTypeLabel: 'Arrears: salary of a skipped month', amount: '60000.00',
      relatesFrom: 'AUG 2026', relatesTo: 'AUG 2026', status: 'PENDING',
    })] });
    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    expect(await screen.findByTestId('request-card')).toHaveTextContent('₹60,000 in OCT 2026 pay, for the salary of AUG 2026 that was skipped');
  });

  it('a payment that closed before it was paid says what happened and, where it can be cancelled, how to free the place', async () => {
    await show({ requests: [
      payment({ id: 5, status: 'PENDING', missed: true, canCancel: true, runStatus: undefined }),
      payment({ id: 6, status: 'APPROVED', missed: true, runStatus: 'PAID', canCancel: true }),
      payment({ id: 7, status: 'PENDING', missed: true, canCancel: false, runStatus: undefined }),
      payment({ id: 8, status: 'PENDING', missed: false, canCancel: true, runStatus: undefined }),
      raise({ id: 9, status: 'PENDING', missed: true }),
    ] });
    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    const cards = await screen.findAllByTestId('request-card');
    const noteOf = (card) => within(card).queryByTestId('closed-month-note');

    expect(cards[0]).toHaveTextContent('Missed — OCT 2026 is closed');
    expect(noteOf(cards[0])).toHaveTextContent('OCT 2026 pay closed before HR decided, so HR can no longer approve it. '
      + 'Cancel it to free its place in the year, then ask again for a later month.');
    expect(noteOf(cards[1])).toHaveTextContent('OCT 2026 pay closed without taking it. Cancel it to free its place in the year');
    expect(noteOf(cards[2])).toHaveTextContent('closed before HR decided, so HR can no longer approve it.');
    expect(noteOf(cards[2])).not.toHaveTextContent('Cancel it');
    expect(cards[3]).toHaveTextContent('Waiting for HR');
    expect(noteOf(cards[3])).toBeNull();
  });

  it('a payment that is already in a run, or was withdrawn or rejected, never gets the closed-month note, whatever its month', async () => {
    await show({ requests: [
      payment({ id: 11, status: 'APPLIED', missed: true, canCancel: false }),
      payment({ id: 12, status: 'CANCELLED', missed: true, canCancel: false }),
      payment({ id: 13, status: 'REJECTED', missed: true, canCancel: false, reviewedBy: 'hr', reviewNote: 'No' }),
    ] });
    fireEvent.click(screen.getByRole('tab', { name: 'Bonus & allowances' }));
    await screen.findAllByTestId('request-card');
    expect(screen.queryByTestId('closed-month-note')).toBeNull();
  });

  it('a raise never gets the closed-month note', async () => {
    await show({ requests: [raise({ id: 9, status: 'PENDING', missed: true, canCancel: true })] });
    expect(screen.queryByTestId('closed-month-note')).toBeNull();
  });

  it('Cancel is offered exactly where the server says it is allowed, and posts the cancellation', async () => {
    api.post.mockResolvedValue({ data: {} });
    await show({ requests: [raise({ id: 41, canCancel: true }), raise({ id: 42, canCancel: false, status: 'APPROVED' })] });
    const buttons = screen.getAllByRole('button', { name: 'Cancel request' });
    expect(buttons).toHaveLength(1);

    api.get.mockClear();
    fireEvent.click(buttons[0]);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/manager/compensation/requests/41/cancel'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Request cancelled.'));
    expect(api.get).toHaveBeenCalledWith('/manager/compensation/requests');
  });

  it('tells you when a cancellation is refused', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'Only a request that is still waiting for HR can be cancelled.' } } });
    await show({ requests: [raise()] });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Only a request that is still waiting for HR can be cancelled.'));
  });

  it('a long unbroken reason wraps inside its card instead of running out of it', async () => {
    await show({ requests: [raise({ reason: 'x'.repeat(400) })] });
    expect(screen.getByText(/^Reason: x+$/)).toHaveStyle({ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' });
  });
});
