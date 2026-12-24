import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CompensationRequestQueue from './CompensationRequestQueue';
import api from '../../services/api';
import { toast } from 'sonner';
import { COMPENSATION_QUEUE_CHANGED } from '../../utils/compensation';
import { formatDateTimeIST } from '../../utils/dateTime';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const raise = (over = {}) => ({
  id: 41, kind: 'INCREMENT', kindLabel: 'Salary increment', employeeId: 'EMP-P', employeeName: 'Priya', department: 'Engineering',
  oldAnnualCtc: '720000.00', newAnnualCtc: '900000.00', incrementPct: '25.00', monthlyIncrease: '15000.00', payMonth: 'NOV 2026',
  reason: 'Annual appraisal', status: 'PENDING', requestedBy: 'manager1', createdAt: '2026-10-18T09:30:00Z',
  currentAnnualCtc: '720000.00', stale: false, ...over,
});
const payment = (over = {}) => ({
  id: 52, kind: 'PERFORMANCE_ALLOWANCE', kindLabel: 'Performance allowance', employeeId: 'EMP-P', employeeName: 'Priya', department: 'Engineering',
  amount: '40000.00', payMonth: 'OCT 2026', reason: 'Top performer', status: 'PENDING', requestedBy: 'manager1',
  createdAt: '2026-10-18T09:30:00Z', monthTotal: '60000.00', ...over,
});

// The company's pay structure as the server reports it to HR: Admin has adopted it, unless a test says otherwise.
const pt = (code, kind, label, rangeText, limitText, over = {}) => ({ code, kind, label, rangeText, limitText, manual: true, ...over });
const STRUCTURE = {
  types: [
    pt('ANNUAL_INCREMENT', 'INCREMENT', 'Annual increment (appraisal)', '3% to 20% rise', 'once a year'),
    pt('SPOT_AWARD', 'BONUS', 'Spot award (recognition)', '₹1,000 to ₹10,000', '4 a year'),
    pt('QUARTERLY_PERFORMANCE_ALLOWANCE', 'PERFORMANCE_ALLOWANCE', 'Quarterly performance allowance', '₹1,500 to ₹15,000', '4 a year'),
    pt('ARREARS_INCREMENT', 'ARREARS', 'Arrears: raise difference for past months', '₹0 to ₹1,00,00,000', 'no yearly limit', { manual: false }),
  ],
  reviewed: true, lastChange: null,
};
const CHANGED = { by: 'admin', at: '2026-11-08T10:30:00', reason: 'Board decision, 3 Nov' };

// The queue asks for its rows and, once, for the pay structure it works under.
const serve = (rows, structure = STRUCTURE) => api.get.mockImplementation((url) => (url === '/settings/compensation-structure'
  ? (structure instanceof Error ? Promise.reject(structure) : Promise.resolve({ data: { data: structure } }))
  : Promise.resolve({ data: { data: rows } })));

const show = async (rows = [raise()], structure = STRUCTURE) => {
  serve(rows, structure);
  render(<MemoryRouter><CompensationRequestQueue /></MemoryRouter>);
  await screen.findAllByTestId('request-card').catch(() => {});
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Compensation queue — loading and filters', () => {
  it('opens on the requests waiting for a decision', async () => {
    await show();
    expect(api.get).toHaveBeenCalledWith('/hr/compensation-requests', { params: { status: 'PENDING' } });
    expect(screen.getByRole('tab', { name: 'Waiting' })).toHaveAttribute('aria-selected', 'true');
  });

  it('each tab asks for its own status, and All asks for none (the server rejects an unknown status)', async () => {
    await show();
    for (const [name, status] of [['Approved', 'APPROVED'], ['In a run', 'APPLIED'], ['Rejected', 'REJECTED'], ['Cancelled', 'CANCELLED']]) {
      api.get.mockClear();
      fireEvent.click(screen.getByRole('tab', { name }));
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/hr/compensation-requests', { params: { status } }));
    }
    api.get.mockClear();
    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/hr/compensation-requests', { params: {} }));
  });

  it('the kind filter narrows the same request', async () => {
    await show();
    api.get.mockClear();
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'PERFORMANCE_ALLOWANCE' } });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/hr/compensation-requests', { params: { status: 'PENDING', kind: 'PERFORMANCE_ALLOWANCE' } }));
  });

  it('says so when nothing is waiting, and when a load fails', async () => {
    await show([]);
    expect(await screen.findByText('No request is waiting for a decision.')).toBeInTheDocument();

    api.get.mockRejectedValue({ response: { data: { message: 'Server unavailable' } } });
    fireEvent.click(screen.getByRole('tab', { name: 'Approved' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');
  });
});

describe('Compensation queue — the pay structure it works under', () => {
  it('says every request comes here whatever its size, and that a manager can only ask for what the pay structure allows', async () => {
    await show();
    const line = await screen.findByTestId('structure-line');
    expect(line).toHaveTextContent('Every request a manager makes comes to you, whatever its size.');
    expect(line).toHaveTextContent('can only ask for what the pay structure allows');
    expect(api.get).toHaveBeenCalledWith('/settings/compensation-structure');
    expect(screen.queryByTestId('structure-starting-note')).not.toBeInTheDocument();
    expect(screen.queryByText(/approved on its own/)).not.toBeInTheDocument();
  });

  it('the structure is there to open, every pay type with its range and times a year; what the system makes is said so', async () => {
    await show();
    const details = await screen.findByTestId('structure-details');
    expect(details).not.toHaveAttribute('open');
    expect(details).toHaveTextContent('Spot award (recognition)₹1,000 to ₹10,0004 a year');
    expect(details).toHaveTextContent('Annual increment (appraisal)3% to 20% riseonce a year');
    expect(details).toHaveTextContent('Arrears: raise difference for past monthsworked out by the systemno yearly limit');
  });

  it('says so when it is still the starting structure, because nobody at the company chose it', async () => {
    await show([raise()], { ...STRUCTURE, reviewed: false });
    expect(await screen.findByTestId('structure-starting-note')).toHaveTextContent(
      "starting structure for an IT company; Admin has not adopted it as the company's own yet (Settings › Payroll)");
  });

  it('says who last changed it, when, and why, so HR reads a change as well as being told of it', async () => {
    await show([raise()], { ...STRUCTURE, lastChange: CHANGED });
    const last = await screen.findByTestId('structure-last-change');
    expect(last).toHaveTextContent(`Last changed ${formatDateTimeIST('2026-11-08T10:30:00')} by admin: “Board decision, 3 Nov”`);
    expect(screen.getByTestId('structure-line')).toContainElement(last);
  });

  it('says nothing of a last change when it has never been changed, and a last change with no reason has no empty quote', async () => {
    await show();
    await screen.findByTestId('structure-line');
    expect(screen.queryByTestId('structure-last-change')).not.toBeInTheDocument();
  });

  it('a last change with no reason on record is shown without an empty quote', async () => {
    await show([raise()], { ...STRUCTURE, lastChange: { ...CHANGED, reason: null } });
    const last = await screen.findByTestId('structure-last-change');
    expect(last).toHaveTextContent('by admin.');
    expect(last).not.toHaveTextContent('“');
  });

  it('the starting-structure note and the last change can both be on the line', async () => {
    await show([raise()], { ...STRUCTURE, reviewed: false, lastChange: CHANGED });
    expect(await screen.findByTestId('structure-starting-note')).toBeInTheDocument();
    expect(screen.getByTestId('structure-last-change')).toBeInTheDocument();
  });

  it('if the structure cannot be read the line is left out and the queue still works', async () => {
    await show([raise()], new Error('nope'));
    expect(screen.queryByTestId('structure-line')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('request-card')).toHaveLength(1);
  });

  it('an answer without the structure is not shown as an empty line', async () => {
    await show([raise()], {});
    expect(screen.queryByTestId('structure-line')).not.toBeInTheDocument();
  });
});

describe('Compensation queue — what the reviewer sees', () => {
  it('a raise shows both CTCs, the percentage, the monthly increase and the month', async () => {
    await show();
    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Raise · Priya (EMP-P)');
    expect(card).toHaveTextContent('₹7,20,000 → ₹9,00,000 a year (+25.00%, ₹15,000 a month) from NOV 2026 pay');
    expect(card).toHaveTextContent('Requested 18 Oct 2026, 03:00 pm IST by manager1');
    expect(card).toHaveTextContent('Waiting for HR');
  });

  it('an intern moved to Full-Time shows the new role and pay, and no percentage range, yearly count or arrears', async () => {
    await show([raise({
      id: 70, conversion: true, payTypeLabel: 'Intern to Full-Time', employeeId: 'EMP-M', employeeName: 'Manisha',
      oldDesignation: 'Intern', newDesignation: 'Software Engineer', oldMonthlyGross: '15000.00', newMonthlyGross: '40000.00',
      monthlyIncrease: '25000.00', oldAnnualCtc: '180000.00', newAnnualCtc: '550000.00', payMonth: 'OCT 2026', reason: 'Delivered the payments module',
    })]);
    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Intern to Full-Time · Manisha (EMP-M)');
    expect(card).toHaveTextContent('Intern → Software Engineer · ₹15,000 → ₹40,000 a month (+₹25,000), CTC ₹1,80,000 → ₹5,50,000 a year, from OCT 2026 pay');
    expect(card).toHaveTextContent('Waiting for HR');
    expect(screen.queryByTestId('yearly-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('arrears-preview')).not.toBeInTheDocument();
    expect(card).not.toHaveTextContent('% rise');
  });

  it('a raise whose CTC moved since it was proposed says approving will be refused', async () => {
    await show([raise({ stale: true, currentAnnualCtc: '800000.00' })]);
    const note = screen.getByTestId('stale-note');
    expect(note).toHaveTextContent('CTC is now ₹8,00,000, not the ₹7,20,000 this raise was worked out from');
    expect(note).toHaveTextContent('Approving it will be refused');
  });

  it('a back-dated raise shows the arrears approving it would queue, month by month, and when they are paid', async () => {
    await show([raise({
      arrearsPreview: { total: '29032', payMonth: 'OCT 2026', cycles: [
        { payMonth: 'AUG 2026', earned: '60000', arrears: '15000', skipped: null },
        { payMonth: 'SEP 2026', earned: '56129', arrears: '14032', skipped: null },
      ] },
    })]);
    const note = screen.getByTestId('arrears-preview');
    expect(note).toHaveTextContent('already paid. Approving it queues arrears of ₹29,032, to be paid with OCT 2026 pay');
    expect(note).toHaveTextContent('AUG 2026 ₹15,000 on ₹60,000 earned; SEP 2026 ₹14,032 on ₹56,129 earned');
  });

  it('says how the arrears are taxed: in the month they are received, as that month\'s pay, and to check a large amount with the CA', async () => {
    await show([raise({
      arrearsPreview: { total: '29032', payMonth: 'OCT 2026', payFinancialYear: '2026-27', cycles: [
        { payMonth: 'AUG 2026', earned: '60000', arrears: '15000', skipped: null },
        { payMonth: 'SEP 2026', earned: '56129', arrears: '14032', skipped: null },
      ], byFinancialYear: [{ financialYear: '2026-27', amount: '29032', earlierYear: false }], earlierYearAmount: '0' },
    })]);
    const tax = screen.getByTestId('arrears-tax-note');
    expect(tax).toHaveTextContent('TDS is worked out in OCT 2026 pay (2026-27) by adding them to a year of that month\'s pay, and is deducted in that month');
    expect(tax).toHaveTextContent('tax follows the year the money is received, not the year it is for');
    expect(tax).toHaveTextContent('Check a large amount with the CA first');
    expect(tax).not.toHaveTextContent('Section 89(1)');          // nothing here is for an earlier year
  });

  it('splits the arrears by the financial year of the month each part is for, and says how much is for an earlier year than the pay month\'s, which may qualify for relief', async () => {
    await show([raise({
      arrearsPreview: { total: '30000', payMonth: 'OCT 2026', payFinancialYear: '2026-27', cycles: [
        { payMonth: 'MAR 2026', earned: '60000', arrears: '15000', skipped: null },
        { payMonth: 'APR 2026', earned: '60000', arrears: '15000', skipped: null },
      ], byFinancialYear: [{ financialYear: '2025-26', amount: '15000', earlierYear: true }, { financialYear: '2026-27', amount: '15000', earlierYear: false }],
      earlierYearAmount: '15000' },
    })]);
    expect(screen.getByTestId('arrears-by-year')).toHaveTextContent(
      'By financial year: 2025-26 ₹15,000 (an earlier year); 2026-27 ₹15,000. They are paid with OCT 2026 pay (2026-27).');
    const tax = screen.getByTestId('arrears-tax-note');
    expect(tax).toHaveTextContent('₹15,000 of this is for an earlier financial year');
    expect(tax).toHaveTextContent('Section 89(1) (Form 10E)');
    expect(tax).toHaveTextContent('OFPS does not work that out');
  });

  it('no tax note where no arrears are queued (no months, or every month skipped), and none on a payment', async () => {
    await show([
      raise({ id: 1, arrearsPreview: { total: '0', payMonth: 'OCT 2026', noRecordMonths: ['SEP 2026'], cycles: [] } }),
      raise({ id: 2, arrearsPreview: { total: '0', payMonth: 'OCT 2026', cycles: [
        { payMonth: 'AUG 2026', earned: '0', arrears: '0', skipped: 'paid on a one-run CTC override; add any arrears for it by hand' },
      ] } }),
      payment(),
    ]);
    expect(screen.getAllByTestId('request-card')).toHaveLength(3);
    expect(screen.getByTestId('arrears-preview')).toHaveTextContent('paid on a one-run CTC override');
    expect(screen.queryByTestId('arrears-tax-note')).not.toBeInTheDocument();
  });

  it('a month an earlier raise already made up part of says what it was paid at, so the figure can be checked', async () => {
    await show([raise({
      oldAnnualCtc: '960000', newAnnualCtc: '1080000',
      arrearsPreview: { total: '20000', payMonth: 'OCT 2026', cycles: [
        { payMonth: 'AUG 2026', earned: '70000', arrears: '10000', skipped: null, paidAt: '840000.00' },
        { payMonth: 'SEP 2026', earned: '80000', arrears: '10000', skipped: null, paidAt: null },
      ] },
    })]);
    const note = screen.getByTestId('arrears-preview');
    expect(note).toHaveTextContent('AUG 2026 ₹10,000 on ₹70,000 earned (paid at ₹8,40,000 a year); SEP 2026 ₹10,000 on ₹80,000 earned.');
  });

  it('months OFPS has no payroll for are named, so nobody thinks they were made up', async () => {
    await show([raise({
      arrearsPreview: { total: '30000', payMonth: 'OCT 2026', noRecordMonths: ['NOV 2025', 'DEC 2025'], cycles: [
        { payMonth: 'AUG 2026', earned: '60000', arrears: '15000', skipped: null },
        { payMonth: 'SEP 2026', earned: '60000', arrears: '15000', skipped: null },
      ] },
    })]);
    expect(screen.getByTestId('arrears-preview')).toHaveTextContent('queues arrears of ₹30,000');
    expect(screen.getByTestId('no-record-note')).toHaveTextContent(
      'There is no payroll record in OFPS for NOV 2025 and DEC 2025, so nothing is queued for them unless you mark them as skipped when you approve. '
      + 'If they were paid at the old CTC elsewhere, add the difference by hand.');
  });

  it('a raise that reaches only months with no payroll shows that, and no arrears it will not queue', async () => {
    await show([raise({
      arrearsPreview: { total: '0', payMonth: 'OCT 2026', noRecordMonths: ['SEP 2026'], cycles: [] },
    })]);
    expect(screen.queryByTestId('arrears-preview')).not.toBeInTheDocument();
    expect(screen.getByTestId('no-record-note')).toHaveTextContent('no payroll record in OFPS for SEP 2026, so nothing is queued for it unless you mark it as skipped when you approve. If it was paid');
  });

  it('a request says which one of the year it would be, so the reviewer does not have to count', async () => {
    await show([
      raise({ id: 1, payTypeLabel: 'Promotion or role-change increment', financialYear: '2026-27', yearlyLimit: 2, yearlyPosition: 2 }),
      payment({ id: 2, status: 'PENDING', payTypeLabel: 'Spot award (recognition)', financialYear: '2026-27', yearlyLimit: 4, yearlyPosition: 1, monthTotal: '40000' }),
    ]);
    const notes = screen.getAllByTestId('yearly-note');
    expect(notes[0]).toHaveTextContent("This would be Priya's 2nd promotion or role-change increment in 2026-27 (the pay structure allows 2 a year).");
    expect(notes[1]).toHaveTextContent("This would be Priya's 1st spot award (recognition) in 2026-27 (the pay structure allows 4 a year).");
  });

  it('a request that would be over the limit says it cannot be approved', async () => {
    await show([raise({ payTypeLabel: 'Annual increment (appraisal)', financialYear: '2026-27', yearlyLimit: 2, yearlyPosition: 3 })]);
    expect(screen.getByTestId('yearly-note')).toHaveTextContent("3rd annual increment (appraisal) in 2026-27 (the pay structure allows 2 a year, so it cannot be approved).");
  });

  it('with no limit, or a request already decided, nothing about the year is said', async () => {
    await show([raise({ id: 1 }), raise({ id: 2, status: 'APPROVED', yearlyLimit: 2, yearlyPosition: 2, financialYear: '2026-27' })]);
    expect(screen.queryByTestId('yearly-note')).not.toBeInTheDocument();
  });

  it('a month that could not be worked out is named, not silently left out', async () => {
    await show([raise({
      arrearsPreview: { total: '15000', payMonth: 'OCT 2026', cycles: [
        { payMonth: 'AUG 2026', earned: '60000', arrears: '15000', skipped: null },
        { payMonth: 'SEP 2026', earned: '0', arrears: '0', skipped: 'paid on a one-run CTC override; add any arrears for it by hand' },
      ] },
    })]);
    expect(screen.getByTestId('arrears-preview')).toHaveTextContent('SEP 2026 paid on a one-run CTC override; add any arrears for it by hand');
  });

  it('a payment shows what the person has coming that month in all, and no approval amount: every payment is HR\'s to decide', async () => {
    await show([payment()]);
    const note = screen.getByTestId('month-total-note');
    expect(note).toHaveTextContent('With this, Priya has ₹60,000 coming for OCT 2026 pay from managers\' requests.');
    expect(note).not.toHaveTextContent('needs no approval');
    expect(screen.queryByTestId('limit-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('request-card')).toHaveTextContent('₹40,000 in OCT 2026 pay');
  });

  it('a request is named by its pay type, and the salary of a skipped month says which month it is for', async () => {
    await show([
      payment({ id: 1, kind: 'BONUS', kindLabel: 'Bonus', payTypeLabel: 'Spot award (recognition)', amount: '5000.00' }),
      payment({ id: 2, kind: 'ARREARS', kindLabel: 'Arrears', payTypeLabel: 'Arrears: salary of a skipped month', amount: '60000.00',
        relatesFrom: 'AUG 2026', relatesTo: 'AUG 2026' }),
      raise({ id: 3, payTypeLabel: 'Promotion or role-change increment' }),
    ]);
    const cards = screen.getAllByTestId('request-card');
    expect(cards[0]).toHaveTextContent('Spot award (recognition) · Priya (EMP-P)');
    expect(cards[1]).toHaveTextContent('Arrears: salary of a skipped month · Priya');
    expect(cards[1]).toHaveTextContent('₹60,000 in OCT 2026 pay, for the salary of AUG 2026 that was skipped');
    expect(cards[2]).toHaveTextContent('Promotion or role-change increment · Priya');
  });

  it('a decided request shows who decided it and when, in IST; an approved payment whose month closed is flagged', async () => {
    await show([
      raise({ id: 1, status: 'REJECTED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Not now' }),
      payment({ id: 2, status: 'APPROVED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', missed: true }),
    ]);
    const lines = screen.getAllByTestId('decision-line');
    expect(lines[0]).toHaveTextContent('Rejected by hr.priya on 19 Oct 2026, 10:00 am IST');
    const cards = screen.getAllByTestId('request-card');
    expect(cards[1]).toHaveTextContent('Missed — OCT 2026 is closed');
  });
});

describe('Compensation queue — a payment whose month closed while it waited', () => {
  it('the card says it can no longer be approved, and the dialog does not offer Approve but still lets HR reject it', async () => {
    api.post.mockResolvedValue({ data: { message: 'Rejected.' } });
    await show([payment({ id: 52, missed: true })]);
    expect(screen.getByTestId('month-closed-note')).toHaveTextContent(
      'OCT 2026 pay is already closed, so this can no longer be approved. Reject it, and the manager can ask again for a later month.');

    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    const dialog = await screen.findByRole('dialog');
    const approve = within(dialog).getByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    expect(approve).toHaveAttribute('title', 'OCT 2026 pay is closed, so this can no longer be approved');

    expect(within(dialog).getByTestId('month-closed-note')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /note or rejection reason/i }), { target: { value: 'Too late' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/52/reject', { reason: 'Too late' }));
  });

  it('a payment in a month that is still open has no such note and can be approved; the monthly-total note still shows beside it', async () => {
    await show([payment({ id: 52, missed: false })]);
    expect(screen.queryByTestId('month-closed-note')).toBeNull();
    expect(screen.getByTestId('month-total-note')).toBeInTheDocument();
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    expect(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('both notes show together when the month closed and there is a monthly total to show', async () => {
    await show([payment({ id: 52, missed: true })]);
    expect(screen.getByTestId('month-closed-note')).toBeInTheDocument();
    expect(screen.getByTestId('month-total-note')).toBeInTheDocument();
  });

  it('a raise is never held back for this: HR can still approve one back-dated into a closed month', async () => {
    await show([raise({ id: 41, missed: true })]);
    expect(screen.queryByTestId('month-closed-note')).toBeNull();
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    expect(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' })).toBeEnabled();
  });
});

describe('Compensation queue — deciding', () => {
  const open = async (rows) => {
    await show(rows);
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    return screen.findByRole('dialog');
  };

  it('opening a request shows it in full, with the reason the manager gave', async () => {
    const dialog = await open();
    expect(within(dialog).getByRole('heading', { name: 'Raise for Priya (EMP-P)' })).toBeInTheDocument();
    expect(within(dialog).getByText(/Annual appraisal/)).toBeInTheDocument();
  });

  it('approving sends the note, shows the server\'s message, closes and reloads', async () => {
    api.post.mockResolvedValue({ data: { message: 'Approved.' } });
    const dialog = await open();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /note or rejection reason/i }), { target: { value: '  Matches the appraisal ' } });
    api.get.mockClear();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/41/approve', { note: 'Matches the appraisal' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Approved.'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
  });

  // Found on a real stack: after four decisions the sidebar still said 7 waiting, until its once-a-minute re-read.
  it('announces the change after a decision, so the sidebar badge moves at once, and not after a refusal', async () => {
    const announced = vi.fn();
    window.addEventListener(COMPENSATION_QUEUE_CHANGED, announced);
    try {
      api.post.mockRejectedValueOnce({ response: { data: { message: 'refused' } } }).mockResolvedValueOnce({ data: { message: 'Approved.' } });
      const dialog = await open();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('refused'));
      expect(announced).not.toHaveBeenCalled();

      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }));
      await waitFor(() => expect(announced).toHaveBeenCalledTimes(1));
    } finally {
      window.removeEventListener(COMPENSATION_QUEUE_CHANGED, announced);
    }
  });

  it('approving with no note sends none', async () => {
    api.post.mockResolvedValue({ data: {} });
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/41/approve', { note: undefined }));
  });

  it('rejecting needs a reason: the button stays disabled until there is one, then sends it', async () => {
    api.post.mockResolvedValue({ data: { message: 'Rejected.' } });
    const dialog = await open();
    const reject = within(dialog).getByRole('button', { name: 'Reject' });
    expect(reject).toBeDisabled();

    fireEvent.change(within(dialog).getByRole('textbox', { name: /note or rejection reason/i }), { target: { value: 'Not in budget' } });
    expect(reject).toBeEnabled();
    fireEvent.click(reject);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/41/reject', { reason: 'Not in budget' }));
  });

  it('a raise whose CTC moved cannot be approved from here, only rejected', async () => {
    const dialog = await open([raise({ stale: true, currentAnnualCtc: '800000.00' })]);
    expect(within(dialog).getByRole('button', { name: 'Approve' })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /note or rejection reason/i }), { target: { value: 'Ask for a new one' } });
    expect(within(dialog).getByRole('button', { name: 'Reject' })).toBeEnabled();
  });

  it('keeps the dialog open and shows why when the server refuses (for example, the month closed)', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'OCT 2026 pay is now closed, so this can no longer be paid in it.' } } });
    const dialog = await open([payment()]);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('OCT 2026 pay is now closed, so this can no longer be paid in it.'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' })).toBeEnabled();
  });

  it('a decided request opens read-only, with its outcome and the note', async () => {
    const dialog = await open([raise({ status: 'REJECTED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Not in budget' })]);
    expect(within(dialog).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Rejected by hr.priya on 19 Oct 2026, 10:00 am IST/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Not in budget/)).toBeInTheDocument();
  });

  it('closes on Escape without sending anything', async () => {
    await open();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.post).not.toHaveBeenCalled();
  });

  it('stops the note at 500 characters', async () => {
    const dialog = await open();
    expect(within(dialog).getByRole('textbox', { name: /note or rejection reason/i })).toHaveAttribute('maxlength', '500');
  });
});

describe('Compensation queue — marking months as skipped when approving a back-dated raise', () => {
  // FEB 2026 pay (2025-26) has no payroll in OFPS; MAR 2026 (2025-26) and APR 2026 (2026-27) were paid; the pay month is OCT 2026
  const preview = (over = {}) => ({
    total: '30000.00', payMonth: 'OCT 2026', payFinancialYear: '2026-27', wholeMonthAmount: '75000.00', noRecordMonths: ['FEB 2026'],
    noRecordCycles: [{ cycleStart: '2026-01-21', payMonth: 'FEB 2026', financialYear: '2025-26' }],
    cycles: [
      { payMonth: 'MAR 2026', financialYear: '2025-26', earned: '60000', arrears: '15000', skipped: null },
      { payMonth: 'APR 2026', financialYear: '2026-27', earned: '60000', arrears: '15000', skipped: null },
    ],
    byFinancialYear: [{ financialYear: '2025-26', amount: '15000.00', earlierYear: true }, { financialYear: '2026-27', amount: '15000.00', earlierYear: false }],
    earlierYearAmount: '15000.00', ...over,
  });
  const open = async () => {
    await show([raise({ arrearsPreview: preview() })]);
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    return screen.findByRole('dialog');
  };

  it('the card only names the months with no payroll; ticking is done in the dialog, where HR decides', async () => {
    await show([raise({ arrearsPreview: preview() })]);
    expect(screen.getByTestId('no-record-note')).toHaveTextContent('no payroll record in OFPS for FEB 2026');
    expect(screen.queryByTestId('skipped-choices')).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('skipped-choices')).toBeInTheDocument();
  });

  it('offers each month with no payroll as a choice, unticked, worth a whole month at the new pay, and says when to leave it', async () => {
    const dialog = await open();
    const box = within(dialog).getByRole('checkbox', { name: /FEB 2026 salary was skipped/ });
    expect(box).not.toBeChecked();
    expect(within(dialog).getByTestId('skipped-choices')).toHaveTextContent('pay a whole month, ₹75,000');
    expect(within(dialog).getByTestId('skipped-choices')).toHaveTextContent('Leave it unticked if it was paid some other way at the old CTC; nothing is owed for it here.');
    expect(within(dialog).getByTestId('arrears-preview')).toHaveTextContent('queues arrears of ₹30,000');
  });

  it('ticking a month adds a whole month to the arrears, in the year of that month, and the tax note follows', async () => {
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /FEB 2026 salary was skipped/ }));

    expect(within(dialog).getByTestId('arrears-preview')).toHaveTextContent('queues arrears of ₹1,05,000');
    expect(within(dialog).getByTestId('arrears-preview')).toHaveTextContent('FEB 2026 whole month ₹75,000 (salary skipped)');
    expect(within(dialog).getByTestId('arrears-by-year')).toHaveTextContent('2025-26 ₹90,000 (an earlier year); 2026-27 ₹15,000');
    expect(within(dialog).getByTestId('arrears-tax-note')).toHaveTextContent('₹90,000 of this is for an earlier financial year');
    expect(within(dialog).queryByTestId('no-record-note')).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('checkbox', { name: /FEB 2026 salary was skipped/ }));
    expect(within(dialog).getByTestId('arrears-preview')).toHaveTextContent('queues arrears of ₹30,000');
  });

  it('approving sends the months that were ticked with the note; with none ticked it sends none', async () => {
    api.post.mockResolvedValue({ data: { message: 'Approved.' } });
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /FEB 2026 salary was skipped/ }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /note or rejection reason/i }), { target: { value: ' Salary for February was never paid ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/41/approve', {
      note: 'Salary for February was never paid', fullMonths: ['2026-01-21'],
    }));

    vi.clearAllMocks();
    api.post.mockResolvedValue({ data: { message: 'Approved.' } });
    const again = await open();
    fireEvent.click(within(again).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/41/approve', { note: undefined }));
  });

  it('rejecting never sends the months', async () => {
    api.post.mockResolvedValue({ data: { message: 'Rejected.' } });
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /FEB 2026 salary was skipped/ }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /note or rejection reason/i }), { target: { value: 'Not now' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/compensation-requests/41/reject', { reason: 'Not now' }));
  });

  it('there is nothing to tick when every month had payroll, and a payment never has the choice', async () => {
    await show([raise({ arrearsPreview: preview({ noRecordMonths: [], noRecordCycles: [] }) })]);
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    expect(within(await screen.findByRole('dialog')).queryByTestId('skipped-choices')).not.toBeInTheDocument();
  });

  it('a decided raise is not asked about months any more', async () => {
    await show([raise({ status: 'APPROVED', arrearsPreview: preview() })]);
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    expect(within(await screen.findByRole('dialog')).queryByTestId('skipped-choices')).not.toBeInTheDocument();
  });
});

// A raise cannot be taken back any more. One that was, while that could be done, still reads as reversed.
describe('Compensation queue — no way to reverse a raise, and one reversed earlier still reads right', () => {
  const approved = (over = {}) => raise({
    status: 'APPROVED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Matches the appraisal', ...over,
  });
  const open = async (rows = [approved()]) => {
    await show(rows);
    fireEvent.click(screen.getAllByTestId('request-card')[0]);
    return screen.findByRole('dialog');
  };

  it('an approved raise has no Reverse button, whatever an old server says about it', async () => {
    const dialog = await open([approved({ canRevoke: true })]);

    expect(within(dialog).queryByRole('button', { name: /Reverse/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId('reverse-form')).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId('revoke-blocked')).not.toBeInTheDocument();
  });

  it('there is no Reversed tab', async () => {
    await show();
    expect(screen.queryByRole('tab', { name: 'Reversed' })).not.toBeInTheDocument();
  });

  it('a reversed raise opens read-only: when it was approved, who reversed it, when, and why', async () => {
    const dialog = await open([raise({
      status: 'REVOKED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', reviewNote: 'Matches the appraisal',
      revokedBy: 'hr.sam', revokedAt: '2026-10-20T04:30:00Z', revokeReason: 'Wrong person',
    })]);

    expect(within(dialog).getByText('Reversed')).toBeInTheDocument();
    expect(within(dialog).getByText('Approved by hr.priya on 19 Oct 2026, 10:00 am IST.')).toBeInTheDocument();
    expect(within(dialog).getByTestId('dialog-decision-line')).toHaveTextContent('Reversed by hr.sam on 20 Oct 2026, 10:00 am IST.');
    expect(within(dialog).getByText('“Wrong person”')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Matches the appraisal/)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Approve|Reject|Reverse/ })).not.toBeInTheDocument();
  });

  it('in the list a reversed raise reads Reversed and says who took it back', async () => {
    await show([raise({ status: 'REVOKED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-19T04:30:00Z', revokedBy: 'hr.sam', revokedAt: '2026-10-20T04:30:00Z', revokeReason: 'Wrong person' })]);

    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Reversed');
    expect(screen.getByTestId('decision-line')).toHaveTextContent('Reversed by hr.sam on 20 Oct 2026, 10:00 am IST');
    expect(screen.getByTestId('decision-line')).not.toHaveTextContent('Approved by');
  });
});
