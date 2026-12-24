import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerApprovals from './ManagerApprovals';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RUN_ID = 'run-1';
const APPROVE = `/v1/payroll/runs/${RUN_ID}/approvals/approve`;
const REJECT = `/v1/payroll/runs/${RUN_ID}/approvals/reject`;

const row = (employeeId, name, department, net = '55000') => ({
  id: employeeId, employeeId, employeeName: name, department, grossEarnings: '60000', totalDeductions: '5000', netPay: net, lopDays: 0,
});

// manager2 sits in Sales and has three reports: somu and Nitish in Engineering, Priya in Human Resources (live, 2026-12-08)
const M2 = {
  departmentName: 'manager2@oryfolks.com', team: true, mine: true, status: 'PENDING', approverEmail: 'manager2@oryfolks.com',
  approverName: 'Reports of Demo Manager Two', employeeIds: ['EMP-2026-002', 'EMP-2026-004', 'EMP002'],
  departments: ['Engineering', 'Human Resources'],
};
const REGISTER = [
  row('EMP-2026-002', 'somu', 'Engineering', '40000'),
  row('EMP-2026-004', 'Nitish', 'Engineering', '41000'),
  row('EMP002', 'Priya Sharma', 'Human Resources', '42000'),
];

function serve({ approvals = [M2], register = REGISTER, myPay = null } = {}) {
  sessionStorage.setItem('ofps_employee_id', 'EMP-DEMO-MGR2');
  api.get.mockImplementation((url) => {
    const data = {
      '/manager/team': [],
      '/v1/payroll/runs': [{ id: RUN_ID, status: 'MANAGER_REVIEW', periodLabel: 'OCT 2026', cycleStart: '2026-09-21' }],
      [`/v1/payroll/runs/${RUN_ID}/approvals`]: { approvals },
      [`/v1/payroll/runs/${RUN_ID}/payroll-register`]: register,
      [`/v1/payroll/runs/${RUN_ID}/my-pay`]: myPay || { employeeId: 'EMP-DEMO-MGR2', row: null, approval: null },
      [`/v1/payroll/runs/${RUN_ID}/compensation-check`]: [],
      '/v1/payroll/approvals/history': [],
    }[url];
    return data === undefined ? Promise.reject(new Error(`unexpected ${url}`)) : Promise.resolve({ data: { data } });
  });
  api.post.mockResolvedValue({ data: {} });
  render(<MemoryRouter><ManagerApprovals /></MemoryRouter>);
}

// Owner rule, 2026-12-08: "all the employees whoever the reporting manager they only review the salary calculations". The mistake
// it corrects: "a manager belongs to which dept those dept employees only he can perform all those things".
describe('Payroll Approvals — one approval for the people who report to me, whatever their department', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { sessionStorage.clear(); });

  it('shows my reports as one approval: how many, and their departments for information only', async () => {
    serve();

    const mine = await screen.findByRole('region', { name: 'Your reports' });
    expect(within(mine).getByText(/3 people · Engineering, Human Resources/)).toBeInTheDocument();
    expect(within(mine).getByText(/you approve everyone who reports to you, whatever their department/)).toBeInTheDocument();
    expect(within(mine).getByText('Net Pay').previousSibling).toHaveTextContent('1,23,000');
  });

  it('Approve asks for an optional note and sends my approval by its key, once for all three', async () => {
    serve();

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Approval' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(api.post).toHaveBeenCalledWith(APPROVE, { teamKey: 'manager2@oryfolks.com', remarks: undefined });
  });

  it('Reject needs a reason, and sends it by the same key', async () => {
    serve();

    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    const send = screen.getByRole('button', { name: 'Reject & Send Back' });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: "Priya's LOP is wrong" } });
    fireEvent.click(send);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(REJECT,
      { teamKey: 'manager2@oryfolks.com', rejectionReason: "Priya's LOP is wrong" }));
  });

  it('each person\'s calculation is laid open under a waiting approval, department by department with totals', async () => {
    serve();

    expect(await screen.findByText('EMP002')).toBeInTheDocument();   // the department is the heading above, not beside each ID
    expect(screen.getByText('EMP-2026-002')).toBeInTheDocument();
    expect(screen.getAllByTestId('department-heading').map((r) => r.textContent))
      .toEqual(['Engineering · 2 people', 'Human Resources · 1 person']);
    const [engineering, hr] = screen.getAllByTestId('department-total');
    expect(engineering).toHaveTextContent('Engineering total');
    expect(engineering).toHaveTextContent('81,000');
    expect(hr).toHaveTextContent('42,000');
    expect(screen.getByTestId('grand-total')).toHaveTextContent('All departments (3)');
    expect(screen.getByTestId('grand-total')).toHaveTextContent('1,23,000');
    expect(screen.getByRole('button', { name: /Hide each person's calculation/ })).toBeInTheDocument();
  });

  it('asks for the decision under the calculations, once, for every department together', async () => {
    serve();

    const decision = await screen.findByTestId('decision');
    expect(decision).toHaveTextContent('Net pay ₹1,23,000 for 3 people');
    expect(within(decision).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(within(decision).getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(expect.arrayContaining(['Approval request', 'Salary calculations by department', 'Your decision']));
  });

  it('says so when my own pay is on the approval, because I have no manager above me', async () => {
    serve({ approvals: [{ ...M2, employeeIds: [...M2.employeeIds, 'EMP-DEMO-MGR2'] }] });

    const card = await screen.findByRole('region', { name: 'Your reports and you' });
    expect(card).toHaveTextContent('your own pay included: you have no manager above you');
  });

  it('offers Payments on my own line when I approve my own pay', async () => {
    serve({
      approvals: [{ ...M2, employeeIds: ['EMP-DEMO-MGR2'] }],
      register: [{ ...row('EMP-DEMO-MGR2', 'Demo Manager Two', 'Sales', '65000'), bonus: '5000' }],
    });

    expect(await screen.findByRole('button', { name: 'Payments' })).toBeInTheDocument();
  });

  it('names the reports whose leave was counted as LOP, with the rule to approve or reject by', async () => {
    const note = 'No paid leave (in probation until 26 Apr 2027): 05 Oct marked as leave, counted as LOP.';
    serve({ register: [{ ...REGISTER[0], leaveNote: note }, ...REGISTER.slice(1)] });

    const notice = await screen.findByRole('note');
    expect(notice).toHaveTextContent('Probation and intern staff have no paid leave');
    expect(notice).toHaveTextContent(`somu (EMP-2026-002): ${note}`);
    expect(notice).toHaveTextContent('Approve if these days really were leave');
    expect(notice).toHaveTextContent('Reject, saying what is wrong');
  });

  it('once approved there is nothing left to press, and it says so', async () => {
    serve({ approvals: [{ ...M2, status: 'APPROVED', approvedAt: '2026-10-20T11:00:00Z' }] });

    expect(await screen.findByText(/✓ You approved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByText('You have approved')).toBeInTheDocument();
  });

  it('a rejected approval shows the reason and that HR is fixing it', async () => {
    serve({ approvals: [{ ...M2, status: 'REJECTED', rejectionReason: "Priya's LOP is wrong" }] });

    expect(await screen.findByText('❌ Rejected — HR is fixing it')).toBeInTheDocument();
    expect(screen.getByText(/"Priya's LOP is wrong"/)).toBeInTheDocument();
  });
});

// A manager with a manager above them checks their own calculation; that other manager approves it
describe('Payroll Approvals — my own pay, to check, approved by my own Reporting Manager', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { sessionStorage.clear(); });

  const MY_PAY = {
    employeeId: 'EMP-DEMO-MGR',
    row: { ...row('EMP-DEMO-MGR', 'Demo Manager', 'Engineering', '91000'), grossEarnings: '100000', totalDeductions: '9000' },
    approval: { status: 'PENDING', approver: 'Demo Manager Two', approverEmail: 'manager2@oryfolks.com' },
  };

  it('shows my figures and who approves them, with no button to approve them', async () => {
    serve({ approvals: [], register: [], myPay: MY_PAY });

    const panel = await screen.findByRole('region', { name: 'Your own pay' });
    expect(within(panel).getByTestId('my-pay-status')).toHaveTextContent("Waiting for Demo Manager Two's approval");
    expect(panel).toHaveTextContent('Net pay ₹91,000');
    expect(within(panel).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByText('Nobody who reports to you is in this run')).toBeInTheDocument();
  });

  it('the breakdown opens read-only: no payment buttons on my own line', async () => {
    serve({ approvals: [], register: [], myPay: MY_PAY });

    fireEvent.click(await screen.findByRole('button', { name: /Show the breakdown/ }));

    expect(screen.getByText('EMP-DEMO-MGR · Engineering')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Payments' })).not.toBeInTheDocument();
  });

  it('says when my Reporting Manager has approved it', async () => {
    serve({ approvals: [], register: [], myPay: { ...MY_PAY, approval: { ...MY_PAY.approval, status: 'APPROVED' } } });

    expect(await screen.findByTestId('my-pay-status')).toHaveTextContent('Approved by Demo Manager Two');
  });

  it('with no manager above me, it says I approve it myself', async () => {
    serve({ approvals: [], register: [], myPay: { ...MY_PAY, approval: { status: 'PENDING', approver: 'Demo Manager', byYou: true, approverEmail: 'manager@oryfolks.com' } } });

    const panel = await screen.findByRole('region', { name: 'Your own pay' });
    expect(within(panel).getByTestId('my-pay-status')).toHaveTextContent('Waiting for your approval');
    expect(panel).toHaveTextContent('so you approve this yourself');
    expect(panel).not.toHaveTextContent('You do not approve your own pay');
  });

  it('shows nothing when I am not in the run', async () => {
    serve();

    await screen.findByRole('region', { name: 'Your reports' });
    expect(screen.queryByRole('region', { name: 'Your own pay' })).not.toBeInTheDocument();
  });
});
