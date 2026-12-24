import { Component } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import CompensationCheck from './CompensationCheck';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

const item = (over = {}) => ({
  requestId: 10, employeeId: 'EMP-P', employeeName: 'Priya', kind: 'BONUS', what: 'Spot award (recognition)', expected: '5000.00', applied: '5000.00',
  result: 'MATCHES', note: 'In the run as approved.', ...over,
});
const check = (items, over = {}) => ({
  runId: 'run-1', period: 'OCT 2026', runStatus: 'MANAGER_REVIEW', items,
  matching: items.filter((i) => i.result === 'MATCHES').length, notYet: items.filter((i) => i.result === 'NOT_YET').length,
  needAttention: items.filter((i) => ['DIFFERENT', 'MISSING', 'EXTRA'].includes(i.result)).length, ...over,
});
const serve = (data) => api.get.mockResolvedValue({ data: { data } });

// what stands between a component that throws while rendering and the whole page: the test needs to SEE whether the component threw
class Boundary extends Component {
  constructor(props) { super(props); this.state = { crashed: false }; }
  static getDerivedStateFromError() { return { crashed: true }; }
  componentDidCatch() { /* the state above is the record of it */ }
  render() { return this.state.crashed ? <div>the page crashed</div> : this.props.children; }
}
const show = async (data, runId = 'run-1') => {
  serve(data);
  const view = render(<CompensationCheck runId={runId} />);
  await waitFor(() => expect(api.get).toHaveBeenCalled());
  return view;
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Compensation check — the manager sees what HR approved against what the run holds', () => {
  it('asks for the check of this run', async () => {
    await show(check([item()]));
    expect(api.get).toHaveBeenCalledWith('/manager/compensation/run-check', { params: { runId: 'run-1' } });
  });

  it('when everything matches it says so, folded away, with how many matched', async () => {
    await show(check([item(), item({ requestId: 11, kind: 'INCREMENT', what: 'Annual increment (appraisal)', expected: '900000.00', applied: '900000.00' })]));
    expect(await screen.findByTestId('comp-check-summary')).toHaveTextContent('Everything HR approved for your team is in the run as approved (2)');
    expect(screen.getByTestId('comp-check')).not.toHaveAttribute('open');
  });

  it('when something needs attention it says how many, and is open so nobody has to look for it', async () => {
    await show(check([
      item({ result: 'DIFFERENT', applied: '4500.00', note: 'HR approved ₹5,000 and the run holds ₹4,500.' }),
      item({ requestId: 11, result: 'MISSING', applied: null, note: 'HR approved it for this pay month, but it is not in this run.' }),
      item({ requestId: 12 }),
    ]));
    expect(await screen.findByTestId('comp-check-summary')).toHaveTextContent('2 of 3 items need attention');
    expect(screen.getByTestId('comp-check')).toHaveAttribute('open');
  });

  it('one item reads in the singular', async () => {
    await show(check([item({ result: 'DIFFERENT' }), item({ requestId: 11 })]));
    expect(await screen.findByTestId('comp-check-summary')).toHaveTextContent('1 of 2 items needs attention');
  });

  it('shows each approved item beside what the run holds, in rupees, with the result and the reason for it', async () => {
    await show(check([
      item({ result: 'DIFFERENT', applied: '4500.00', note: 'HR approved ₹5,000 and the run holds ₹4,500.' }),
      item({ requestId: 11, employeeId: 'EMP-A', employeeName: 'Arun', result: 'MISSING', applied: null, what: 'Festival bonus (Diwali)',
        note: 'HR approved it for this pay month, but it is not in this run.' }),
    ]));
    const rows = await screen.findAllByTestId('comp-check-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Priya');
    expect(rows[0]).toHaveTextContent('EMP-P');
    expect(rows[0]).toHaveTextContent('Spot award (recognition)');
    expect(rows[0]).toHaveTextContent('₹5,000');
    expect(rows[0]).toHaveTextContent('₹4,500');
    expect(rows[0]).toHaveTextContent('Different');
    expect(rows[0]).toHaveTextContent('HR approved ₹5,000 and the run holds ₹4,500.');
    expect(rows[1]).toHaveTextContent('Arun');
    expect(rows[1]).toHaveTextContent('Missing');
    expect(within(rows[1]).getByText('—')).toBeInTheDocument();            // nothing in the run
  });

  it('a raise is shown as the annual CTC it pays on', async () => {
    await show(check([item({ requestId: 20, kind: 'INCREMENT', what: 'Annual increment (appraisal)', expected: '900000.00', applied: '720000.00', result: 'DIFFERENT' })]));
    const row = await screen.findByTestId('comp-check-row');
    expect(row).toHaveTextContent('₹9,00,000 a year');
    expect(row).toHaveTextContent('₹7,20,000 a year');
  });

  it('paise are shown, and a whole amount has none', async () => {
    await show(check([item({ expected: '1000.50', applied: '1000.50' }), item({ requestId: 11, expected: '2000.00', applied: '2000.00' })]));
    const rows = await screen.findAllByTestId('comp-check-row');
    expect(rows[0]).toHaveTextContent('₹1,000.50');
    expect(rows[1]).toHaveTextContent('₹2,000');
    expect(rows[1]).not.toHaveTextContent('₹2,000.00');
  });

  it('names each kind of result in its own words, including what is in the run without an approval and what is not in yet', async () => {
    await show(check([
      item({ requestId: 1, result: 'MATCHES' }),
      item({ requestId: 2, result: 'DIFFERENT' }),
      item({ requestId: 3, result: 'MISSING', applied: null }),
      item({ requestId: 4, result: 'NOT_YET', applied: null, note: 'It joins the run when pay is computed.' }),
      item({ requestId: null, result: 'EXTRA', expected: null, what: 'Bonus line in the run', note: 'In the run, but not from a request HR approved in Compensation.' }),
    ]));
    const rows = await screen.findAllByTestId('comp-check-row');
    const text = rows.map((r) => r.textContent).join(' | ');
    for (const word of ['Matches', 'Different', 'Missing', 'Not in yet', 'Not approved']) expect(text).toContain(word);
    expect(screen.getByText('1 not in the run yet')).toBeInTheDocument();
    expect(await screen.findByTestId('comp-check-summary')).toHaveTextContent('3 of 5 items need attention');
  });

  it('says that nothing here changes the run, and that a difference is for HR to put right', async () => {
    await show(check([item({ result: 'DIFFERENT' })]));
    expect(await screen.findByText(/Nothing here changes the run: if something is wrong, tell HR and they can correct it and recompute\./)).toBeInTheDocument();
  });

  it('with nothing approved for the team it says so and shows no table', async () => {
    await show(check([], { matching: 0 }));
    expect(await screen.findByTestId('comp-check-summary')).toHaveTextContent('HR approved no raise or payment for your team in OCT 2026 pay.');
    expect(screen.queryByTestId('comp-check-row')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('a failed load says so without taking the page down; an answer that is not a check shows nothing', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'Payroll run not found.' } } });
    const { unmount } = render(<CompensationCheck runId="run-9" />);
    expect(await screen.findByTestId('comp-check-error')).toHaveTextContent('Payroll run not found.');
    unmount();

    serve([{ id: 1 }]);
    render(<Boundary><CompensationCheck runId="run-10" /></Boundary>);
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => { setTimeout(resolve, 30); });        // let the answer reach the component and render
    expect(screen.queryByTestId('comp-check')).not.toBeInTheDocument();
    expect(screen.queryByText('the page crashed')).not.toBeInTheDocument();
  });

  it('asks again for another run, and shows nothing of the first while it waits', async () => {
    serve(check([item()]));
    const { rerender } = render(<CompensationCheck runId="run-1" />);
    await screen.findByTestId('comp-check');

    serve(check([item({ result: 'MISSING' })], { period: 'NOV 2026' }));
    rerender(<CompensationCheck runId="run-2" />);

    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/manager/compensation/run-check', { params: { runId: 'run-2' } }));
    expect(await screen.findByTestId('comp-check-summary')).toHaveTextContent('1 of 1 item needs attention');
  });
});
