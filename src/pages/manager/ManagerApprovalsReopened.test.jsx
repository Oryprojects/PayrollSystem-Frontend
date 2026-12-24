import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerApprovals from './ManagerApprovals';
import { reopenedBecause } from './approvalHistory';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RUN_ID = 'run-1';
const SENTENCE = "After the sign-off, Priya's net pay went from ₹57,000 to ₹59,000: a bonus of ₹2,000 was added.";

const decision = (over = {}) => ({
  runId: RUN_ID, period: 'OCT 2026', department: 'Reports of Demo Manager', team: true, decision: 'Approved', reason: null,
  decidedBy: 'manager', decidedAt: '2026-10-20T11:00:00', ...over,
});
// newest first, as the server sends them
const REOPENED = [
  decision({ decision: 'Reset', reason: SENTENCE, decidedBy: 'hr.priya', decidedAt: '2026-10-20T12:00:00' }),
  decision(),
];

const row = (employeeId, name, department) => ({
  id: employeeId, employeeId, employeeName: name, department, grossEarnings: '60000', totalDeductions: '5000', netPay: '55000', lopDays: 0,
});

function serve({ status = 'PENDING', history = REOPENED } = {}) {
  sessionStorage.setItem('ofps_employee_id', 'EMP-DEMO-MGR');
  api.get.mockImplementation((url) => {
    const data = {
      '/manager/team': [],
      '/v1/payroll/runs': [{ id: RUN_ID, status: 'MANAGER_REVIEW', periodLabel: 'OCT 2026', cycleStart: '2026-09-21' }],
      [`/v1/payroll/runs/${RUN_ID}/approvals`]: { approvals: [{
        departmentName: 'manager@oryfolks.com', team: true, mine: true, status, approverName: 'Reports of Demo Manager',
        employeeIds: ['EMP-P', 'EMP-A'], departments: ['Engineering', 'Finance'] }] },
      [`/v1/payroll/runs/${RUN_ID}/payroll-register`]: [row('EMP-P', 'Priya', 'Engineering'), row('EMP-A', 'Arun', 'Finance')],
      [`/v1/payroll/runs/${RUN_ID}/my-pay`]: { row: null },
      '/v1/payroll/approvals/history': history,
    }[url];
    return data === undefined ? Promise.reject(new Error(`unexpected ${url}`)) : Promise.resolve({ data: { data } });
  });
  render(<MemoryRouter><ManagerApprovals /></MemoryRouter>);
}

const mine = () => screen.findByRole('region', { name: 'Your reports' });

// Found 2026-10-23 on a real stack: a back-dated raise took one person's net from ₹75,333 to ₹1,04,355 after it was signed off,
// and the approval stayed green. The server now puts the Reporting Manager's approval back to waiting and writes why; the page says so.
describe('Payroll Approvals — an approval that was signed off and has been reopened', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { sessionStorage.clear(); });

  it('says it was reopened, what moved, and asks for another look, on the approval it concerns', async () => {
    serve();

    const approval = await mine();
    expect(await within(approval).findByTestId('reopened-note')).toHaveTextContent(`Reopened. ${SENTENCE} Please check it and approve again.`);
    expect(within(approval).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getAllByTestId('reopened-note')).toHaveLength(1);
  });

  it('says nothing for an approval that was never signed off', async () => {
    serve({ history: [] });

    await mine();
    expect(screen.queryByTestId('reopened-note')).not.toBeInTheDocument();
  });

  it('says nothing while the approval is not waiting, even if the list has not caught up with the approval yet', async () => {
    serve({ status: 'APPROVED' });

    await mine();
    expect(screen.queryByTestId('reopened-note')).not.toBeInTheDocument();
  });

  it('says nothing once it has been approved again', async () => {
    serve({ status: 'APPROVED', history: [decision({ decidedAt: '2026-10-21T09:00:00' }), ...REOPENED] });

    await mine();
    expect(screen.queryByTestId('reopened-note')).not.toBeInTheDocument();
  });

  it('the history lists the withdrawal as "Reopened" with what moved, beside the sign-off it withdrew', async () => {
    serve();

    const history = (await screen.findByRole('heading', { name: 'Approval History' })).parentElement;
    const pills = within(history).getAllByText(/^(Approved|Reopened)$/).map((e) => e.textContent);
    expect(pills).toEqual(['Reopened', 'Approved']);
    expect(within(history).getByText(SENTENCE)).toBeInTheDocument();
    expect(within(history).queryByText('Reset')).not.toBeInTheDocument();
    expect(within(history).getAllByText('Reports of Demo Manager').length).toBeGreaterThan(0);
  });
});

describe('reopenedBecause — when a waiting approval deserves an explanation', () => {
  it('is the reason of the newest decision on that approval of that run, when that decision is a reset', () => {
    expect(reopenedBecause(REOPENED, RUN_ID, 'Reports of Demo Manager')).toBe(SENTENCE);
  });

  it('is nothing when the newest decision is a sign-off or a rejection', () => {
    expect(reopenedBecause([decision(), ...REOPENED], RUN_ID, 'Reports of Demo Manager')).toBeNull();
    expect(reopenedBecause([decision({ decision: 'Rejected', reason: 'LOP wrong' }), ...REOPENED], RUN_ID, 'Reports of Demo Manager')).toBeNull();
  });

  it('is nothing for a reset that has no reason, such as HR clearing a rejection without a note', () => {
    expect(reopenedBecause([decision({ decision: 'Reset', reason: null })], RUN_ID, 'Reports of Demo Manager')).toBeNull();
  });

  it('looks only at that run and that approval', () => {
    expect(reopenedBecause(REOPENED, 'run-2', 'Reports of Demo Manager')).toBeNull();
    expect(reopenedBecause(REOPENED, RUN_ID, 'Reports of Rahul Ravula')).toBeNull();
    // another Reporting Manager's newer decision does not hide this one's reset
    expect(reopenedBecause([decision({ department: 'Reports of Rahul Ravula' }), ...REOPENED], RUN_ID, 'Reports of Demo Manager')).toBe(SENTENCE);
  });

  it('copes with no history at all', () => {
    expect(reopenedBecause(undefined, RUN_ID, 'Reports of Demo Manager')).toBeNull();
    expect(reopenedBecause([], RUN_ID, 'Reports of Demo Manager')).toBeNull();
  });
});
