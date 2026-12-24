import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StagePayment from './StagePayment';
import api from '../../../services/api';
import { usePayrollRun } from '../../../context/PayrollRunContext';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../../context/PayrollRunContext', () => ({ usePayrollRun: vi.fn() }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ADMIN' } }) }));
vi.mock('../../../hooks/useBreakpoint', () => ({ useBreakpoint: () => ({ isMobile: false }) }));
const navigate = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigate }));

const RUN_ID = 'run-aug';
const APPROVED = { id: RUN_ID, periodLabel: 'AUG 2026', status: 'APPROVED', cycleStart: '2026-07-21', cycleEnd: '2026-08-20', payDate: '2026-08-31' };
const summary = (generated) => ({ computedCount: 13, totalNetPay: '895875', totalPayable: '895875', payslipsGenerated: generated });

let order;
let transition;

function serve({ run = APPROVED, issues = [], generated = 13, transitionImpl } = {}) {
  order = [];
  transition = vi.fn(transitionImpl || (async () => { order.push('transition'); }));
  usePayrollRun.mockReturnValue({ currentRun: run, runId: RUN_ID, refreshRun: vi.fn().mockResolvedValue(), transitionStatus: transition });
  api.get.mockImplementation((url) => {
    if (url.endsWith('/computation-summary')) return Promise.resolve({ data: { data: summary(generated) } });
    if (url.endsWith('/bank-file/validate')) return Promise.resolve({ data: { data: issues } });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

const show = async (opts) => {
  serve(opts);
  render(<MemoryRouter><StagePayment /></MemoryRouter>);
  await screen.findByText('Payout Summary');
};

beforeEach(() => { vi.clearAllMocks(); navigate.mockReset(); });

describe('Payment — initiating', () => {
  it('moves the run first and makes the payslips after, in its own dialog', async () => {
    await show();
    api.post.mockImplementation(async (url) => { order.push(url.split('/').pop()); return { data: { data: { generated: 13 } } }; });
    fireEvent.click(screen.getByRole('button', { name: /Initiate Payment/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('13');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, initiate payment' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin/payroll/run/paid'));
    expect(order).toEqual(['transition', 'generate-payslips']);
  });

  it('makes no payslips when the run cannot move, and shows the reason', async () => {
    await show({ transitionImpl: async () => { throw new Error("Pay months go in order. JUL 2026 is not paid yet (its payroll run is draft), so AUG 2026 can't move forward. Finish JUL 2026 first."); } });
    fireEvent.click(screen.getByRole('button', { name: /Initiate Payment/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, initiate payment' }));
    expect(await screen.findByText(/Pay months go in order/)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the run initiated when only the payslips fail, and offers the retry', async () => {
    await show({ run: { ...APPROVED, status: 'PAYMENT_INITIATED' }, generated: 10 });
    expect(screen.getByTestId('payslip-status')).toHaveTextContent('10 of 13 payslips generated');
    api.post.mockResolvedValue({ data: { data: { generated: 3 } } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate the missing payslips' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/v1/payroll/runs/run-aug/generate-payslips'));
  });
});

describe('Payment — what the payslip card says', () => {
  it('counts the payslips instead of ticking from the status alone', async () => {
    await show({ run: { ...APPROVED, status: 'PAYMENT_INITIATED' }, generated: 13 });
    expect(screen.getByTestId('payslip-status')).toHaveTextContent('✓ 13 of 13 payslips generated');
  });

  it('is pending before payment is initiated', async () => {
    await show();
    expect(screen.getByTestId('payslip-status')).toHaveTextContent('Pending');
  });
});

describe('Payment — bank detail problems', () => {
  it('needs the issues to be acknowledged before payment can be initiated', async () => {
    await show({ issues: ['EMP-9: no bank account on record'] });
    const initiate = screen.getByRole('button', { name: /Initiate Payment/ });
    expect(initiate).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(initiate).toBeEnabled();
  });

  it('asks for nothing when there are no issues', async () => {
    await show();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Initiate Payment/ })).toBeEnabled();
  });
});
