import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import PayRunDetails from './PayRunDetails';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'HR' } }) }));

const employees = [
  { employeeId: 'E1', name: 'Asha', department: 'IT', generated: true, inRun: true, grossPay: 50000, netPay: 45000, lopDays: 0, status: 'PAID' },
  { employeeId: 'E2', name: 'Ravi', department: 'HR', generated: true, inRun: true, grossPay: 40000, netPay: 36000, lopDays: 1, status: 'PAID' },
  { employeeId: 'E3', name: 'New Joiner', department: 'IT', generated: false, inRun: false },
];

const mockApi = (status = 'PAID') => {
  api.get.mockImplementation((url) => {
    if (url.includes('run-status')) return Promise.resolve({ data: { exists: true, runId: 'run-1', status, periodLabel: 'July 2026', workingDays: 22, salaryDay: '2026-07-31', attendanceApproved: true, attendanceStatus: 'LOCKED', totalGrossPay: 90000, totalNetPay: 81000 } });
    if (url.includes('payslip-status')) return Promise.resolve({ data: { employees, generated: 2, total: 3 } });
    if (url.includes('dispatch-status')) return Promise.resolve({ data: { data: [{ employeeId: 'E1', status: 'SENT' }] } });
    return Promise.resolve({ data: null });
  });
  api.post.mockResolvedValue({ data: { message: 'ok', data: { queued: ['E2'] } } });
};

// UI-HR-PAY-003: the row checkbox could not be selected - there was none.
describe('PayRunDetails — select employees and email their payslips', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'confirm').mockReturnValue(true); });

  it('lets HR tick a row on a PAID run and send only that employee', async () => {
    mockApi('PAID');
    render(<PayRunDetails />);
    const row = await screen.findByLabelText('Select Ravi');
    expect(row).toBeEnabled();
    fireEvent.click(row);
    expect(row).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /send payslips via email \(1\)/i }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/v1/payroll/runs/run-1/dispatch', { employeeIds: ['E2'] }));
  });

  it('select-all ticks only employees that have a payslip, and the Send button is off until something is ticked', async () => {
    mockApi('PAID');
    render(<PayRunDetails />);
    await screen.findByLabelText('Select Asha');
    expect(screen.getByRole('button', { name: /send payslips via email/i })).toBeDisabled();
    expect(screen.getByLabelText('Select New Joiner')).toBeDisabled();

    fireEvent.click(screen.getByLabelText('Select all employees'));
    expect(screen.getByLabelText('Select Asha')).toBeChecked();
    expect(screen.getByLabelText('Select Ravi')).toBeChecked();
    expect(screen.getByLabelText('Select New Joiner')).not.toBeChecked();
    expect(screen.getByRole('button', { name: /\(2\)/ })).toBeEnabled();
  });

  it('warns that an already-sent employee will get the payslip again', async () => {
    mockApi('PAID');
    render(<PayRunDetails />);
    fireEvent.click(await screen.findByLabelText('Select Asha'));
    await screen.findByText('SENT');
    fireEvent.click(screen.getByRole('button', { name: /send payslips via email/i }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('already received'));
  });

  it('keeps the checkboxes off before payment is initiated', async () => {
    mockApi('APPROVED');
    render(<PayRunDetails />);
    expect(await screen.findByLabelText('Select Asha')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /send payslips via email/i })).not.toBeInTheDocument();
  });

  // Progress: the send is async, so the screen follows the queued employees until each is SENT or FAILED.
  it('shows Sending 0 of 1 -> 1 sent while the mail goes out, and the row ends SENT', async () => {
    mockApi('PAID');
    let polls = 0;
    api.get.mockImplementation((url) => {
      if (url.includes('run-status')) return Promise.resolve({ data: { exists: true, runId: 'run-1', status: 'PAID', periodLabel: 'July 2026', workingDays: 22, salaryDay: '2026-07-31', attendanceApproved: true, attendanceStatus: 'LOCKED', totalGrossPay: 90000, totalNetPay: 81000 } });
      if (url.includes('payslip-status')) return Promise.resolve({ data: { employees, generated: 2, total: 3 } });
      if (url.includes('dispatch-status')) {
        polls += 1;
        // 1st read (page load): nothing sent yet. After the click: PENDING for two reads, then SENT.
        if (!api.post.mock.calls.length) return Promise.resolve({ data: { data: [] } });
        return Promise.resolve({ data: { data: [{ employeeId: 'E2', status: polls < 4 ? 'PENDING' : 'SENT' }] } });
      }
      return Promise.resolve({ data: null });
    });
    render(<PayRunDetails />);
    fireEvent.click(await screen.findByLabelText('Select Ravi'));
    fireEvent.click(screen.getByRole('button', { name: /send payslips via email/i }));

    expect(await screen.findByText(/Sending 0 of 1/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send payslips via email/i })).toBeDisabled();   // no second click mid-send
    expect(await screen.findByText('1 sent', {}, { timeout: 6000 })).toBeInTheDocument();
    expect(screen.getByTestId('send-progress')).toHaveTextContent('1/1');
  }, 10000);

  it('shows when each email went out (IST, zone written out), and why a failed one failed', async () => {
    mockApi('PAID');
    api.get.mockImplementation((url) => {
      if (url.includes('run-status')) return Promise.resolve({ data: { exists: true, runId: 'run-1', status: 'PAID', periodLabel: 'July 2026', workingDays: 22, salaryDay: '2026-07-31', attendanceApproved: true, attendanceStatus: 'LOCKED', totalGrossPay: 90000, totalNetPay: 81000 } });
      if (url.includes('payslip-status')) return Promise.resolve({ data: { employees, generated: 2, total: 3 } });
      if (url.includes('dispatch-status')) return Promise.resolve({ data: { data: [
        { employeeId: 'E1', status: 'SENT', sentAt: '2026-10-14T07:04:05Z' },
        { employeeId: 'E2', status: 'FAILED', failureReason: 'No company email on file for E2' },
      ] } });
      return Promise.resolve({ data: null });
    });
    render(<PayRunDetails />);
    expect(await screen.findByTestId('email-sent-at')).toHaveTextContent('14 Oct 2026, 12:34 pm IST');
    expect(screen.getByText('No company email on file for E2')).toBeInTheDocument();
  });
});
