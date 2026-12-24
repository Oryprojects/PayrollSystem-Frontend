import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Compensation from './Compensation';
import api from '../../services/api';
import { toast } from 'sonner';
import { computeSalaryStructure } from '../../utils/salaryStructure';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// 18-Oct-2026: SEP is signed off, OCT is being reviewed, NOV has no run yet.
const month = (label, m, y, cycleStart, over = {}) => ({
  label, month: m, year: y, cycleStart, cycleEnd: cycleStart, runStatus: null, current: false, past: false, payable: true, ...over,
});
const MONTHS = [
  month('NOV 2026', 11, 2026, '2026-10-21'),
  month('OCT 2026', 10, 2026, '2026-09-21', { current: true, runStatus: 'MANAGER_REVIEW' }),
  month('SEP 2026', 9, 2026, '2026-08-21', { past: true, payable: false, runStatus: 'PAID', state: 'PAID' }),
];
const STRUCTURE = { types: [], reviewed: true, maxMonthsAhead: 6, maxMonthsBack: 12, bounds: {} };

// Manisha is an intern on 15,000 a month (CTC 1,80,000); Priya is Full-Time
const MANISHA = {
  employeeId: 'EMP-M', name: 'Manisha', department: 'Engineering', designation: 'Intern', status: 'Active', intern: true,
  annualCtc: '180000.00', monthlyGross: '15000.00', pendingIncrement: null, lastIncrement: null, usageByYear: {}, ranges: {},
};
const PRIYA = {
  employeeId: 'EMP-P', name: 'Priya', department: 'Engineering', designation: 'Engineer', status: 'Active', intern: false,
  annualCtc: '720000.00', monthlyGross: '60000.00', pendingIncrement: null, lastIncrement: null, usageByYear: {}, ranges: {},
};

function serve({ team = [MANISHA, PRIYA], requests = [] } = {}) {
  api.get.mockImplementation((url) => {
    const data = {
      '/manager/compensation/team': team,
      '/manager/compensation/pay-months': MONTHS,
      '/manager/compensation/structure': STRUCTURE,
      '/manager/compensation/requests': requests,
    }[url];
    return data === undefined ? Promise.reject(new Error(`unexpected GET ${url}`)) : Promise.resolve({ data: { data } });
  });
}

const show = async (opts) => {
  serve(opts);
  render(<MemoryRouter><Compensation /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Your team' });
};

const openDialog = async () => {
  await show();
  fireEvent.click(screen.getByRole('button', { name: 'Move Manisha to Full-Time' }));
  return screen.findByRole('dialog');
};

const type = (dialog, label, value) => fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });

beforeEach(() => { vi.clearAllMocks(); });

describe('Making an intern Full-Time — from the manager\'s employee table', () => {
  it('only an intern has the button, and is marked as one', async () => {
    await show();
    const manisha = screen.getByRole('row', { name: /Manisha/ });
    expect(within(manisha).getByText('Intern', { selector: 'span' })).toBeInTheDocument();
    expect(within(manisha).getByRole('button', { name: 'Move Manisha to Full-Time' })).toBeEnabled();

    const priya = screen.getByRole('row', { name: /Priya/ });
    expect(within(priya).queryByRole('button', { name: /Full-Time/ })).not.toBeInTheDocument();
  });

  it('a person already made Full-Time shows that as the last change, not a huge percentage', async () => {
    await show({ team: [{ ...PRIYA, lastIncrement: { id: 3, conversion: true, incrementPct: '201.56', payMonth: 'SEP 2026' } }] });
    const row = screen.getByRole('row', { name: /Priya/ });
    expect(within(row).getByText('Made Full-Time from SEP 2026')).toBeInTheDocument();
    expect(within(row).queryByText(/201/)).not.toBeInTheDocument();
  });

  it('an intern with a request already waiting for HR has no second one', async () => {
    await show({ team: [{ ...MANISHA, pendingIncrement: { id: 9, status: 'PENDING' } }] });
    const manisha = screen.getByRole('row', { name: /Manisha/ });
    expect(within(manisha).getByText('Waiting for HR')).toBeInTheDocument();
    expect(within(manisha).queryByRole('button', { name: /Full-Time/ })).not.toBeInTheDocument();
  });

  it('shows what the intern earns now, and offers only months that are still open', async () => {
    const dialog = await openDialog();
    expect(dialog).toHaveTextContent('Move Manisha to Full-Time');
    expect(dialog).toHaveTextContent('Now: Intern · monthly gross ₹15,000 · annual CTC ₹1,80,000');
    const months = within(within(dialog).getByLabelText('First pay month on Full-Time')).getAllByRole('option').map((o) => o.textContent);
    expect(months).toEqual(['OCT 2026 (current)', 'NOV 2026']);       // SEP is signed off: not offered
  });

  it('an open month that has a later month signed off is not offered either', async () => {
    serve();
    api.get.mockImplementation((url) => {
      const open = month('AUG 2026', 8, 2026, '2026-07-21', { past: true, runStatus: 'DRAFT', state: 'OPEN' });
      const data = {
        '/manager/compensation/team': [MANISHA], '/manager/compensation/structure': STRUCTURE, '/manager/compensation/requests': [],
        '/manager/compensation/pay-months': [...MONTHS, open],
      }[url];
      return Promise.resolve({ data: { data } });
    });
    render(<MemoryRouter><Compensation /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Your team' });
    fireEvent.click(screen.getByRole('button', { name: 'Move Manisha to Full-Time' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(within(dialog).getByLabelText('First pay month on Full-Time')).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['OCT 2026 (current)', 'NOV 2026']);
  });

  it('fills the annual CTC from the monthly gross, as the Add Employee form does, until it is corrected', async () => {
    const dialog = await openDialog();
    type(dialog, 'New monthly gross (₹)', '40000');
    expect(within(dialog).getByLabelText('New annual CTC (₹)')).toHaveValue(String(computeSalaryStructure(40000).grossCtcAnnual));

    type(dialog, 'New annual CTC (₹)', '600000');
    type(dialog, 'New monthly gross (₹)', '42000');
    expect(within(dialog).getByLabelText('New annual CTC (₹)')).toHaveValue('600000');
  });

  it('refuses a role that is still an intern title, a pay cut and a CTC that does not go with the gross', async () => {
    const dialog = await openDialog();
    type(dialog, 'New role', 'Software Intern');
    expect(within(dialog).getByTestId('convert-problem')).toHaveTextContent('still an intern title');

    type(dialog, 'New role', 'Software Engineer');
    type(dialog, 'New monthly gross (₹)', '14000');
    expect(within(dialog).getByTestId('convert-problem')).toHaveTextContent('lower than the current ₹15,000');

    type(dialog, 'New monthly gross (₹)', '40000');
    type(dialog, 'New annual CTC (₹)', '400000');
    expect(within(dialog).getByTestId('convert-problem')).toHaveTextContent('A Monthly Gross of ₹40,000 is a CTC of ₹5,13,600');
    expect(within(dialog).getByRole('button', { name: 'Send to HR' })).toBeDisabled();
  });

  it('sends the role, pay, CTC and first month to HR, and says the intern stays one until HR approves', async () => {
    api.post.mockResolvedValue({ data: { message: 'Sent to HR: Manisha moves to Full-Time once HR approves it.' } });
    const dialog = await openDialog();
    expect(dialog).toHaveTextContent('Until then Manisha stays an intern');

    type(dialog, 'New role', 'Software Engineer');
    type(dialog, 'New monthly gross (₹)', '40000');
    type(dialog, 'Reason (HR sees this)', 'Delivered the payments module');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to HR' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/manager/compensation/intern-conversions', {
      employeeId: 'EMP-M', newDesignation: 'Software Engineer', newMonthlyGross: 40000,
      newAnnualCtc: computeSalaryStructure(40000).grossCtcAnnual, payMonth: 10, payYear: 2026, probationMonths: 6,
      reason: 'Delivered the payments module',
    }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Sent to HR: Manisha moves to Full-Time once HR approves it.'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the server\'s refusal in the dialog and keeps what was typed', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'Manisha is not an intern.' } } });
    const dialog = await openDialog();
    type(dialog, 'New role', 'Software Engineer');
    type(dialog, 'New monthly gross (₹)', '40000');
    type(dialog, 'Reason (HR sees this)', 'Good work');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to HR' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Manisha is not an intern.');
    expect(within(dialog).getByLabelText('New role')).toHaveValue('Software Engineer');
  });

  it('the request is listed as a move to Full-Time with the role and pay, not as a CTC raise', async () => {
    await show({ requests: [{
      id: 70, kind: 'INCREMENT', conversion: true, payTypeLabel: 'Intern to Full-Time', employeeId: 'EMP-M', employeeName: 'Manisha',
      oldDesignation: 'Intern', newDesignation: 'Software Engineer', oldMonthlyGross: '15000.00', newMonthlyGross: '40000.00',
      oldAnnualCtc: '180000.00', newAnnualCtc: '550000.00', payMonth: 'OCT 2026', reason: 'Delivered the payments module',
      status: 'PENDING', requestedBy: 'manager', createdAt: '2026-10-18T09:30:00Z', canCancel: true,
    }] });
    const card = screen.getByTestId('request-card');
    expect(card).toHaveTextContent('Intern to Full-Time · Manisha');
    expect(card).toHaveTextContent('Intern → Software Engineer');
    expect(card).toHaveTextContent('₹15,000 → ₹40,000 a month');
    expect(card).toHaveTextContent('from OCT 2026 pay');
  });

  // ── 2026-12-02: the probation that starts when the intern is made Full-Time ────────────────────────────────

  it('asks an intern with no probation yet for one: 6 months to begin with, and every length the server accepts, 0 being not applicable', async () => {
    const dialog = await openDialog();
    const select = within(dialog).getByLabelText('Probation from date of joining');
    expect(select).toHaveValue('6');
    expect(within(select).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Not applicable', '1 month', '2 months', '3 months', '6 months', '9 months', '12 months']);
  });

  it('counts that probation from the date of joining, whatever pay month is chosen', async () => {
    const dialog = await openDialog();
    const hint = within(dialog).getByTestId('convert-probation-hint');
    expect(hint).toHaveTextContent('Counted from the date of joining');

    fireEvent.change(within(dialog).getByLabelText('First pay month on Full-Time'), { target: { value: '2026-10-21' } });
    expect(hint).toHaveTextContent('Counted from the date of joining');
  });

  it('not applicable means no probation: Active from the first Full-Time pay month', async () => {
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText('Probation from date of joining'), { target: { value: '0' } });
    expect(within(dialog).getByTestId('convert-probation-hint')).toHaveTextContent('No probation: they are Active from the first Full-Time pay month.');
  });

  it('sends the chosen probation length to HR', async () => {
    api.post.mockResolvedValue({ data: { message: 'Sent to HR.' } });
    const dialog = await openDialog();
    type(dialog, 'New role', 'Software Engineer');
    type(dialog, 'New monthly gross (₹)', '40000');
    type(dialog, 'Reason (HR sees this)', 'Delivered the payments module');
    fireEvent.change(within(dialog).getByLabelText('Probation from date of joining'), { target: { value: '12' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to HR' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/manager/compensation/intern-conversions',
      expect.objectContaining({ probationMonths: 12 })));
  });

  it('the request card names the probation: months, or none', async () => {
    const base = {
      id: 70, kind: 'INCREMENT', conversion: true, payTypeLabel: 'Intern to Full-Time', employeeId: 'EMP-M', employeeName: 'Manisha',
      oldDesignation: 'Intern', newDesignation: 'Software Engineer', oldMonthlyGross: '15000.00', newMonthlyGross: '40000.00',
      oldAnnualCtc: '180000.00', newAnnualCtc: '550000.00', payMonth: 'OCT 2026', reason: 'Good work', status: 'PENDING',
      requestedBy: 'manager', createdAt: '2026-10-18T09:30:00Z', canCancel: true,
    };
    await show({ requests: [{ ...base, probationMonths: 6 }] });
    expect(screen.getByTestId('request-card')).toHaveTextContent('then 6 months on probation');
  });

  it('a request with no probation says so', async () => {
    await show({ requests: [{
      id: 71, kind: 'INCREMENT', conversion: true, payTypeLabel: 'Intern to Full-Time', employeeId: 'EMP-M', employeeName: 'Manisha',
      oldDesignation: 'Intern', newDesignation: 'Software Engineer', oldMonthlyGross: '15000.00', newMonthlyGross: '40000.00',
      oldAnnualCtc: '180000.00', newAnnualCtc: '550000.00', payMonth: 'OCT 2026', reason: 'Good work', status: 'PENDING',
      requestedBy: 'manager', createdAt: '2026-10-18T09:30:00Z', canCancel: true, probationMonths: 0,
    }] });
    expect(screen.getByTestId('request-card')).toHaveTextContent('no probation');
  });

  it('shows when an internship ends, and says so plainly once it has ended', async () => {
    await show({ team: [
      { ...MANISHA, internshipMonths: 3, internshipEndDate: '2099-02-02' },
      { ...MANISHA, employeeId: 'EMP-X', name: 'Xavier', internshipMonths: 3, internshipEndDate: '2020-02-02' },
      { ...MANISHA, employeeId: 'EMP-Y', name: 'Yamini', internshipMonths: null, internshipEndDate: null },
    ] });
    expect(within(screen.getByRole('row', { name: /Manisha/ })).getByTestId('internship-ends')).toHaveTextContent('Internship ends 2 Feb 2099');
    expect(within(screen.getByRole('row', { name: /Xavier/ })).getByTestId('internship-ended'))
      .toHaveTextContent('Internship ended 2 Feb 2020: decide on Full-Time');
    const yamini = screen.getByRole('row', { name: /Yamini/ });
    expect(within(yamini).queryByTestId('internship-ends')).not.toBeInTheDocument();
    expect(within(yamini).queryByTestId('internship-ended')).not.toBeInTheDocument();
  });
});
