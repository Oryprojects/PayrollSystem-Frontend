import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StagePaid from './StagePaid';
import api from '../../../services/api';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../../context/PayrollRunContext', () => ({ usePayrollRun: vi.fn() }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ADMIN' } }) }));
vi.mock('../../../hooks/useBreakpoint', () => ({ useBreakpoint: () => ({ isMobile: false }) }));

const RUN_ID = 'run-aug';
const PAID_RUN = {
  id: RUN_ID, periodLabel: 'AUG 2026', status: 'PAID', cycleStart: '2026-07-21', cycleEnd: '2026-08-20', payDate: '2026-08-31',
  paymentDate: '2026-08-31', paymentReference: 'UTR-2026/0831',
};
const INITIATED_RUN = { ...PAID_RUN, status: 'PAYMENT_INITIATED', paymentDate: null, paymentReference: null };

const REGISTER = [
  { employeeId: 'E1', employeeName: 'Asha', department: 'Engineering', lopDays: 0, grossEarnings: '95000', totalDeductions: '2000', netPay: '93000', pf: '1800', salaryRevised: null },
  { employeeId: 'E2', employeeName: 'Ravi', department: 'Engineering', lopDays: 2, grossEarnings: '60000', totalDeductions: '5871', netPay: '54129', pf: '1800', salaryRevised: null },
  { employeeId: 'E3', employeeName: 'Manisha', department: 'Sales', lopDays: 0, grossEarnings: '9677', totalDeductions: '0', netPay: '9677', pf: '0', salaryRevised: null },
];
const SUMMARY = {
  computedCount: 3, totalNetPay: '156806', totalPayable: '156806', totalGrossEarnings: '164677', totalDeductions: '7871',
  totalEmployerPf: '3600', totalEmployerEsi: '0', payslipsGenerated: 3,
};
const AUDIT = [
  { id: 1, performedAt: '2026-08-30T10:00:00', performedBy: 'admin', fromStatus: 'APPROVED', toStatus: 'PAYMENT_INITIATED', notes: null },
  { id: 2, performedAt: '2026-08-31T11:00:00', performedBy: 'admin', fromStatus: 'PAYMENT_INITIATED', toStatus: 'PAID', notes: 'paid on 2026-08-31, reference UTR-2026/0831' },
];

function serve({ run = PAID_RUN, initiate = { periodLabel: 'OCT 2026', cycleStart: '2026-09-21', cycleEnd: '2026-10-20', nothingOpenYet: false } } = {}) {
  usePayrollRun.mockReturnValue({ currentRun: run, runId: RUN_ID, refreshRun: vi.fn().mockResolvedValue(), clearRun: vi.fn() });
  api.get.mockImplementation((url) => {
    const table = {
      [`/v1/payroll/runs/${RUN_ID}/computation-summary`]: SUMMARY,
      [`/v1/payroll/runs/${RUN_ID}/audit`]: AUDIT,
      [`/v1/payroll/runs/${RUN_ID}/payroll-register`]: REGISTER,
      '/v1/payroll/runs/initiate-summary': initiate,
      [`/v1/payroll/runs/${RUN_ID}/payslip-passwords`]: [
        { employeeId: 'E1', name: 'Asha', password: 'ABCDE1234F', scheme: 'PAN' },
        { employeeId: 'E2', name: 'Ravi', password: 'PQRST5678K', scheme: 'PAN' },
      ],
    };
    return table[url] !== undefined ? Promise.resolve({ data: { data: table[url] } }) : Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

const show = async (opts) => {
  serve(opts);
  render(<MemoryRouter><StagePaid /></MemoryRouter>);
  await screen.findByText('Run Summary');
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Finalize — a paid run', () => {
  it('says when and by what reference it was paid, and where the payslips are emailed from, on which day, with no send button here', async () => {
    await show();
    expect(screen.getByTestId('payment-details')).toHaveTextContent('Paid on 31 Aug 2026 · Bank reference UTR-2026/0831');
    expect(screen.getByText(/Payroll Management → Send Payslips/)).toBeInTheDocument();
    expect(screen.getByText(/last working day of the month/)).toHaveTextContent('31 Aug 2026');
    expect(screen.queryByRole('button', { name: /send payslips/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Payroll Records/)).not.toBeInTheDocument();
  });

  it('names the status in words, not as a raw status', async () => {
    await show();
    const status = screen.getByText('Status').parentElement;
    expect(within(status).getByText('Paid')).toBeInTheDocument();
    expect(within(status).queryByText('PAID')).not.toBeInTheDocument();
  });

  it('shows what the run cost, the LOP, the payslips made and a department split', async () => {
    await show();
    expect(screen.getByText('Cost to Company').nextSibling).toHaveTextContent('₹1,68,277');   // 1,64,677 gross + 3,600 employer PF
    expect(screen.getByText('Employer PF + ESI').nextSibling).toHaveTextContent('₹3,600');
    expect(screen.getByText('Total LOP Days').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Payslips Generated').nextSibling).toHaveTextContent('3 of 3');
    const eng = within(screen.getByRole('table', { name: /By department/ })).getByRole('row', { name: /Engineering/ });
    expect(eng).toHaveTextContent('2');            // two people
    expect(eng).toHaveTextContent('₹1,55,000');    // 95,000 + 60,000
  });

  it('says who is not in the PF report', async () => {
    await show();
    expect(await screen.findByTestId('pf-note')).toHaveTextContent('Manisha');
  });

  it('offers the next month that is due, never one beyond it', async () => {
    await show();
    expect(await screen.findByRole('button', { name: 'Continue to OCT 2026 →' })).toBeInTheDocument();
    expect(screen.getByText(/nothing after it can be started before it is paid/)).toBeInTheDocument();
  });

  it('when nothing is open yet, says when the next payroll opens instead of offering a button', async () => {
    await show({ initiate: { periodLabel: 'AUG 2026', cycleStart: '2026-07-21', cycleEnd: '2026-08-20', nothingOpenYet: true } });
    expect(await screen.findByText(/The next payroll opens on/)).toHaveTextContent('21 Aug 2026');
    expect(screen.queryByRole('button', { name: /^Continue to/ })).not.toBeInTheDocument();
  });

  it('has no Confirm Payment card and no way back to Payment on a paid run', async () => {
    await show();
    expect(screen.queryByText('Confirm Payment & Close Run')).not.toBeInTheDocument();
  });

  it('downloads each report for THIS run, not for whichever run shares the month', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    api.get.mockClear();
    await show();
    api.get.mockImplementation(() => Promise.resolve({ data: new Blob(['x']) }));
    fireEvent.click(screen.getByRole('button', { name: /TDS Report/ }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(
      `/admin/reports/tds-report?month=August&year=2026&runId=${RUN_ID}`, { responseType: 'blob' }));
  });

  it('shows the passwords hidden, reveals one at a time, and copies without showing', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } });
    await show();
    fireEvent.click(screen.getByRole('button', { name: /Payslip PDF passwords/ }));
    expect(await screen.findByText('ABC••••34F')).toBeInTheDocument();
    expect(screen.queryByText('ABCDE1234F')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show the password for Asha' }));
    expect(screen.getByText('ABCDE1234F')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show the password for Ravi' }));
    expect(screen.queryByText('ABCDE1234F')).not.toBeInTheDocument();   // only one is ever on screen
    expect(screen.getByText('PQRST5678K')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy the password for Asha' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('ABCDE1234F'));
  });

  it('searches and sorts the payslip preview, and shows LOP and gross', async () => {
    await show();
    expect(screen.getByRole('row', { name: /Ravi/ })).toHaveTextContent('₹54,129');   // net pay
    expect(screen.getByRole('row', { name: /Ravi/ })).toHaveTextContent('₹60,000');   // gross
    fireEvent.change(screen.getByLabelText('Search employees'), { target: { value: 'sales' } });
    expect(screen.getByRole('row', { name: /Manisha/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Asha/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search employees'), { target: { value: 'zzz' } });
    expect(screen.getByText('No one matches that search.')).toBeInTheDocument();
  });

  it('lists the audit trail on request, oldest first, with the transition in words', async () => {
    await show();
    fireEvent.click(await screen.findByRole('button', { name: /Audit trail \(2\)/ }));
    expect(screen.getByText('Approved → Payment initiated')).toBeInTheDocument();
    expect(screen.getByText('Payment initiated → Paid')).toBeInTheDocument();
  });
});

describe('Finalize — confirming the payment', () => {
  const fill = (ref = 'UTR-2026/0831', date = '2026-08-31') => {
    fireEvent.change(screen.getByLabelText('Payment date'), { target: { value: date } });
    fireEvent.change(screen.getByLabelText(/Bank reference/), { target: { value: ref } });
  };

  it('cannot mark paid without a bank reference, and says so', async () => {
    await show({ run: INITIATED_RUN });
    fireEvent.change(screen.getByLabelText('Payment date'), { target: { value: '2026-08-31' } });
    expect(screen.getByRole('button', { name: /Confirm Payment — Mark PAID/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Bank reference/), { target: { value: '<script>' } });
    expect(screen.getByTestId('pay-problem')).toHaveTextContent('Use letters, numbers');
  });

  it('refuses a payment date before the cycle ended', async () => {
    await show({ run: INITIATED_RUN });
    fill('UTR1', '2026-08-10');
    expect(screen.getByTestId('pay-problem')).toHaveTextContent('before the pay cycle ended (2026-08-20)');
    expect(screen.getByRole('button', { name: /Confirm Payment — Mark PAID/ })).toBeDisabled();
  });

  it('asks in its own dialog, then sends the date and the reference', async () => {
    api.post.mockResolvedValue({ data: { success: true } });
    await show({ run: INITIATED_RUN });
    fill();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Payment — Mark PAID/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Paid on 31 Aug 2026, bank reference UTR-2026/0831');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, mark PAID' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`/v1/payroll/runs/${RUN_ID}/mark-paid`,
      { paymentDate: '2026-08-31', paymentReference: 'UTR-2026/0831' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("shows the server's own reason when it refuses, not a generic status code", async () => {
    api.post.mockRejectedValue({ message: 'Request failed with status code 409',
      response: { data: { message: 'Pay months go in order. JUL 2026 is not paid yet (its payroll run is draft), so AUG 2026 can\'t move forward. Finish JUL 2026 first.' } } });
    await show({ run: INITIATED_RUN });
    fill();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Payment — Mark PAID/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, mark PAID' }));
    expect(await screen.findByText(/Pay months go in order/)).toBeInTheDocument();
    expect(screen.queryByText(/status code 409/)).not.toBeInTheDocument();
  });

  // Found 2026-12-09: Mark as paid sent twice at once ran the paid cascade twice. The server now refuses the second with a 409;
  // this page, which still showed the run as waiting for payment, must then show where the run is, not offer the button again.
  it('after a 409 (the run moved on, a second click or another tab) loads the run again so the page shows where it is now', async () => {
    api.post.mockRejectedValue({ response: { status: 409, data: { message: 'Invalid status transition: PAID → PAID. The run is PAID now - most likely someone else already moved it.' } } });
    await show({ run: INITIATED_RUN });
    const loadedBefore = usePayrollRun().refreshRun.mock.calls.length;   // the page may load the run itself when it opens
    fill();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Payment — Mark PAID/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, mark PAID' }));

    expect(await screen.findByText(/most likely someone else already moved it/)).toBeInTheDocument();
    await waitFor(() => expect(usePayrollRun().refreshRun.mock.calls.length).toBe(loadedBefore + 1));
    expect(usePayrollRun().refreshRun).toHaveBeenLastCalledWith(RUN_ID);
  });

  it('does not reload the run for a refusal that is not a 409', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'The payment date cannot be in the future.' } } });
    await show({ run: INITIATED_RUN });
    const loadedBefore = usePayrollRun().refreshRun.mock.calls.length;   // the page may load the run itself when it opens
    fill();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Payment — Mark PAID/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, mark PAID' }));

    expect(await screen.findByText(/cannot be in the future/)).toBeInTheDocument();
    expect(usePayrollRun().refreshRun.mock.calls.length).toBe(loadedBefore);
  });
});
