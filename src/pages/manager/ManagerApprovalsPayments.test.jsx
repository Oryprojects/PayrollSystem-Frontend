import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DeptEmployeeTable } from './ManagerApprovals';
import api from '../../services/api';
import { toast } from 'sonner';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RUN_ID = 'run-1';
const row = (over = {}) => ({
  id: 1, employeeId: 'EMP-P', employeeName: 'Priya', basic: '24000', hra: '12000', conveyance: '0', medical: '0', specialAllowance: '24000',
  bonus: '0', performanceAllowance: '0', arrears: '0', grossEarnings: '60000', pf: '1800', professionalTax: '200', esi: '0', tds: '1000',
  lopAmount: '0', totalDeductions: '3000', netPay: '57000', ...over,
});
// Priya has a performance allowance in the run: the register column shows it and the line is the one below
const PAID = row({ performanceAllowance: '2000', grossEarnings: '62000', netPay: '59000' });
const line = (over = {}) => ({ id: 7, employeeId: 'EMP-P', type: 'INCENTIVE', amount: '2000', reason: 'Top performer', createdBy: 'manager', ...over });

function show({ rows = [PAID], lines = [line()], inReview = true, mine = ['EMP-P'] } = {}) {
  api.get.mockResolvedValue({ data: { data: lines } });
  const onChanged = vi.fn().mockResolvedValue(undefined);
  render(
    <MemoryRouter>
      <DeptEmployeeTable rows={rows} runId={RUN_ID} inReview={inReview} myReportIds={new Set(mine)} onChanged={onChanged} />
    </MemoryRouter>,
  );
  return { onChanged };
}

const openPayments = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Payments' }));
};

// The one place a manager adds a bonus, performance allowance or arrears is Compensation, where it is limited per month and per
// year, approved by HR above a threshold and kept as a request. A second way in, in the run itself, skipped all of that.
describe('Payroll Approvals — nothing is added here; payments come from Compensation', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('there is no "+ Adjust" and no form to type a payment into the run', async () => {
    show({ rows: [row({ id: 3, employeeId: 'EMP-R', employeeName: 'Riya' }), PAID] });
    await openPayments();

    expect(screen.queryByRole('button', { name: '+ Adjust' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Amount ₹')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('says where to add one, once, and links to Compensation', async () => {
    show({ rows: [row({ id: 3, employeeId: 'EMP-R', employeeName: 'Riya' }), PAID] });

    const hint = await screen.findByTestId('add-in-compensation');
    expect(hint).toHaveTextContent('To add a bonus, performance allowance or arrears, use Compensation → Bonus & allowances.');
    expect(hint).toHaveTextContent('Once it is approved it joins this run, and you will see it here.');
    expect(within(hint).getByRole('link')).toHaveAttribute('href', '/manager/compensation');
    expect(screen.getAllByTestId('add-in-compensation')).toHaveLength(1);
  });

  it('once the run is no longer in review there is no hint, no button and the lines are not even fetched', async () => {
    show({ inReview: false });

    expect(await screen.findByText('Priya')).toBeInTheDocument();
    expect(screen.queryByTestId('add-in-compensation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Payments' })).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe('Payroll Approvals — what the run holds for a person', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('a direct report with a payment in the run has a Payments button; one with nothing in the run does not', async () => {
    show({ rows: [PAID, row({ id: 2, employeeId: 'EMP-Q', employeeName: 'Quinn' })], mine: ['EMP-P', 'EMP-Q'] });

    expect(await screen.findAllByRole('button', { name: 'Payments' })).toHaveLength(1);
  });

  it('opens the lines under the row: what it is, how much, why and who asked, and closes again', async () => {
    show();
    await openPayments();

    const panel = await screen.findByTestId('payments-panel');
    expect(within(panel).getByText('In this run for Priya')).toBeInTheDocument();
    expect(within(panel).getByText('Performance allowance')).toBeInTheDocument();
    expect(within(panel).getByText('₹2,000.00')).toBeInTheDocument();
    expect(within(panel).getByText('Top performer')).toBeInTheDocument();
    expect(within(panel).getByText('· by manager')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('payments-panel')).not.toBeInTheDocument();
  });

  it('only one person\'s lines are open at a time, and only that person\'s lines are listed', async () => {
    const quinn = row({ id: 2, employeeId: 'EMP-Q', employeeName: 'Quinn', bonus: '5000' });
    show({ rows: [PAID, quinn], lines: [line(), line({ id: 8, employeeId: 'EMP-Q', type: 'BONUS', amount: '5000', reason: 'Festival' })],
      mine: ['EMP-P', 'EMP-Q'] });
    const [priyaButton, quinnButton] = await screen.findAllByRole('button', { name: 'Payments' });

    fireEvent.click(priyaButton);
    expect(within(await screen.findByTestId('payments-panel')).queryByText('Festival')).not.toBeInTheDocument();

    fireEvent.click(quinnButton);
    const panel = await screen.findByTestId('payments-panel');
    expect(screen.getAllByTestId('payments-panel')).toHaveLength(1);
    expect(within(panel).getByText('In this run for Quinn')).toBeInTheDocument();
    expect(within(panel).getByText('Festival')).toBeInTheDocument();
    expect(within(panel).queryByText('Top performer')).not.toBeInTheDocument();
  });

  it('someone who is not a direct report (or is the manager) shows a dash with the reason, not a button', async () => {
    show({ mine: [] });

    const dash = await screen.findByText('—');
    expect(dash).toHaveAttribute('title', 'Payments can only be changed for the people whose pay you approve.');
    expect(screen.queryByRole('button', { name: 'Payments' })).not.toBeInTheDocument();
  });

  it('removing one asks first, then removes it, tells the manager and reloads the run', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.delete.mockResolvedValue({ data: {} });
    const { onChanged } = show();
    await openPayments();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Remove this Performance allowance of ₹2,000.00 for EMP-P?'));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith(`/v1/payroll/runs/${RUN_ID}/adjustments/7`));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith('Performance allowance removed for EMP-P.');
    confirm.mockRestore();
  });

  it('saying no at the question removes nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    show();
    await openPayments();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    expect(api.delete).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('when the server refuses, it says why and the line stays', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.delete.mockRejectedValue({ response: { data: { message: 'Adjustments can only be removed in MANAGER_REVIEW. Current: APPROVED' } } });
    const { onChanged } = show();
    await openPayments();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Adjustments can only be removed in MANAGER_REVIEW. Current: APPROVED'));
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByText('Top performer')).toBeInTheDocument();
    confirm.mockRestore();
  });
});

// The performance allowance is the INCENTIVE type on the server and in the performance_allowance column; the screen used to call it
// "Incentive", so nobody looking for a performance allowance would find it.
describe('Payroll Approvals — the performance allowance is called that', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('the register column is "Perf. allowance", not "Incentive"', async () => {
    show();
    expect(await screen.findByRole('columnheader', { name: 'Perf. allowance' })).toBeInTheDocument();
    expect(screen.queryByText('Incentive')).not.toBeInTheDocument();
  });

  it('an INCENTIVE line is listed as a performance allowance', async () => {
    show();
    await openPayments();
    expect(await screen.findByText('Performance allowance', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByText('Incentive')).not.toBeInTheDocument();
  });
});

// Found on a real stack: a manager was offered Remove on the arrears a raise produced, confirmed it, and only then was refused.
describe('Payroll Approvals — Remove is offered only where the server will accept it', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('a line the server marks canRemove:false has no Remove button, and says why', async () => {
    show({ lines: [line({ id: 8, type: 'ARREARS', amount: '19355', reason: 'Arrears for the raise from AUG 2026 pay', canRemove: false })] });
    await openPayments();

    expect(await screen.findByTestId('not-removable')).toHaveTextContent('From a raise HR approved. Ask HR to change it.');
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
  });

  it('every other line keeps its Remove button, whether the server says canRemove:true or says nothing', async () => {
    show({ lines: [line({ id: 7, canRemove: true }), line({ id: 9, reason: 'Older API, no flag' })] });
    await openPayments();

    expect(await screen.findAllByRole('button', { name: 'Remove' })).toHaveLength(2);
    expect(screen.queryByTestId('not-removable')).not.toBeInTheDocument();
  });

  it('only the locked line loses its button when lines are mixed', async () => {
    show({ lines: [line({ id: 8, type: 'ARREARS', canRemove: false }), line({ id: 7, canRemove: true })] });
    await openPayments();

    expect(await screen.findAllByRole('button', { name: 'Remove' })).toHaveLength(1);
    expect(screen.getAllByTestId('not-removable')).toHaveLength(1);
  });
});

// Found on a real stack: the table is wider than the card, and the panel under a line was as wide as the table, so what was in it ran
// off the visible edge.
describe('Payroll Approvals — the payments panel stays in view', () => {
  const realObserver = globalThis.ResizeObserver;
  afterEach(() => { globalThis.ResizeObserver = realObserver; vi.clearAllMocks(); });

  // A stand-in for the browser's observer: reports `px` when watching starts, and again whenever the test resizes.
  const withVisibleWidth = (px) => {
    let el;
    let notify;
    globalThis.ResizeObserver = class {
      constructor(cb) { notify = cb; }
      observe(target) { el = target; Object.defineProperty(el, 'clientWidth', { configurable: true, value: px }); notify([]); }
      disconnect() {}
    };
    return (next) => act(() => { Object.defineProperty(el, 'clientWidth', { configurable: true, value: next }); notify([]); });
  };

  it('is held to the visible width (less its padding) and sticks to the left edge while the table scrolls', async () => {
    withVisibleWidth(900);
    show();
    await openPayments();

    const panel = await screen.findByTestId('payments-panel');
    expect(panel).toHaveStyle({ position: 'sticky', left: '14px', width: '872px' });
  });

  it('follows the visible width when it changes (a narrower window)', async () => {
    const resize = withVisibleWidth(900);
    show();
    await openPayments();
    expect(await screen.findByTestId('payments-panel')).toHaveStyle({ width: '872px' });

    resize(390);

    expect(screen.getByTestId('payments-panel')).toHaveStyle({ width: '362px' });
  });

  it('the table scrolls inside its own wrapper, which does not widen the table cell around it (the panel sticks to this wrapper, so it has to be the one that scrolls)', async () => {
    show();
    await waitFor(() => expect(api.get).toHaveBeenCalled());   // the run's existing lines, read once the table is on screen

    const scroller = screen.getByRole('table').parentElement;
    expect(scroller).toHaveStyle({ overflowX: 'auto', width: '0px', minWidth: '100%' });
  });

  it('starts measuring when the rows arrive after the table was first shown empty', async () => {
    withVisibleWidth(700);
    api.get.mockResolvedValue({ data: { data: [line()] } });
    const props = { runId: RUN_ID, inReview: true, myReportIds: new Set(['EMP-P']), onChanged: vi.fn() };
    const { rerender } = render(<MemoryRouter><DeptEmployeeTable rows={[]} {...props} /></MemoryRouter>);
    expect(screen.getByText('Nobody to show.')).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));   // the run's existing lines, read once the table is on screen

    rerender(<MemoryRouter><DeptEmployeeTable rows={[PAID]} {...props} /></MemoryRouter>);
    await openPayments();

    expect(await screen.findByTestId('payments-panel')).toHaveStyle({ width: '672px' });
  });

  it('where the width cannot be measured it leaves the panel to size itself', async () => {
    globalThis.ResizeObserver = undefined;
    show();
    await openPayments();

    expect((await screen.findByTestId('payments-panel')).style.width).toBe('');
  });
});
