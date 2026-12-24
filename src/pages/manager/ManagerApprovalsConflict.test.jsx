import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import ManagerApprovals from './ManagerApprovals';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RUN_ID = 'run-1';
const APPROVE = `/v1/payroll/runs/${RUN_ID}/approvals/approve`;
const APPROVALS = `/v1/payroll/runs/${RUN_ID}/approvals`;

const TEAM = {
  departmentName: 'manager@oryfolks.com', team: true, mine: true, approverEmail: 'manager@oryfolks.com',
  approverName: 'Reports of Demo Manager', employeeIds: ['EMP-1'], departments: ['Engineering'],
};
const row = { id: 'EMP-1', employeeId: 'EMP-1', employeeName: 'Priya', department: 'Engineering', grossEarnings: '60000', totalDeductions: '5000', netPay: '55000', lopDays: 0 };

// The approval is shown PENDING until the page is reloaded; what the server says after that is the test's to choose.
function serve(statusAfterReload) {
  let approvalReads = 0;
  api.get.mockImplementation((url) => {
    if (url === APPROVALS) {
      approvalReads += 1;
      return Promise.resolve({ data: { data: { approvals: [{ ...TEAM, status: approvalReads === 1 ? 'PENDING' : statusAfterReload }] } } });
    }
    const data = {
      '/manager/team': [],
      '/v1/payroll/runs': [{ id: RUN_ID, status: 'MANAGER_REVIEW', periodLabel: 'NOV 2026', cycleStart: '2026-10-21' }],
      [`/v1/payroll/runs/${RUN_ID}/payroll-register`]: [row],
      [`/v1/payroll/runs/${RUN_ID}/my-pay`]: { row: null },
      [`/v1/payroll/runs/${RUN_ID}/compensation-check`]: [],
      '/v1/payroll/approvals/history': [],
    }[url];
    return data === undefined ? Promise.reject(new Error(`unexpected ${url}`)) : Promise.resolve({ data: { data } });
  });
  render(<MemoryRouter><ManagerApprovals /></MemoryRouter>);
  return () => approvalReads;
}

const SENTENCE = 'Reports of Demo Manager is already approved, so it cannot be approved again. Refresh the page to see where it stands.';

// Found 2026-12-09 on the HR Attendance Review page: a decision sent from a page that was out of date came back 409 and the page
// stayed as it was, still offering the button. The same shape exists here, so a 409 reloads what the server now says.
describe('Payroll Approvals — a decision refused because the approval has already moved', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { sessionStorage.clear(); });

  it('shows the server\'s sentence, reloads, and no longer offers the button for what is already approved', async () => {
    const reads = serve('APPROVED');
    api.post.mockRejectedValue({ response: { status: 409, data: { message: SENTENCE } } });

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Approval' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(SENTENCE));
    await waitFor(() => expect(reads()).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument());
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith(APPROVE, { teamKey: 'manager@oryfolks.com', remarks: undefined });
  });

  it('does not reload for a refusal that is not about the approval having moved', async () => {
    const reads = serve('PENDING');
    api.post.mockRejectedValue({ response: { status: 403, data: { message: 'Only their Reporting Manager reviews and approves the pay of these people.' } } });

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Approval' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(reads()).toBe(1);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
  });
});
