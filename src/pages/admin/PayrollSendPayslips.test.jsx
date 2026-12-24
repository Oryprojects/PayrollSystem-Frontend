import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Payroll from './Payroll';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const RUN_ID = 'run-aug';
const runWithPayDate = (payDate) => ({
  id: RUN_ID, periodLabel: 'AUG 2026', status: 'PAID', cycleStart: '2026-07-21', cycleEnd: '2026-08-20', payDate,
  month: 'August', year: 2026,
});

function serve(run) {
  api.get.mockImplementation((url) => {
    const data = {
      '/v1/payroll/runs': [run],
      '/v1/payroll/runs/initiate-summary': { periodLabel: 'AUG 2026', cycleStart: run.cycleStart, cycleEnd: run.cycleEnd, payDate: run.payDate, nothingOpenYet: true },
      [`/v1/payroll/runs/${RUN_ID}/payroll-register`]: [],
      [`/v1/payroll/runs/${RUN_ID}/approvals`]: { approvals: [] },
      [`/v1/payroll/runs/${RUN_ID}/attendance`]: [],
      [`/v1/payroll/runs/${RUN_ID}/dispatch-status`]: [],
    }[url];
    return data === undefined ? Promise.reject(new Error(`unexpected GET ${url}`)) : Promise.resolve({ data: { data } });
  });
  api.post.mockResolvedValue({ data: { message: 'Nothing to send.', data: { queued: [] } } });
}

const show = async (payDate) => {
  serve(runWithPayDate(payDate));
  render(<MemoryRouter><Payroll /></MemoryRouter>);
  return screen.findByRole('button', { name: /Send Payslips/ });
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Send Payslips before the pay date', () => {
  it('asks first when it is before the last working day, and sends nothing until told to', async () => {
    const send = await show('2099-08-31');
    fireEvent.click(send);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Payslips are meant to be emailed on the last working day of the month');
    expect(dialog).toHaveTextContent('AUG 2026');
    expect(dialog).toHaveTextContent('31 Aug 2099');
    expect(dialog).toHaveTextContent('Employees can already see their payslips in their own portal');
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Wait until then' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.post).not.toHaveBeenCalled();
  });

  it('sends when the Admin chooses to send anyway', async () => {
    fireEvent.click(await show('2099-08-31'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now anyway' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`/v1/payroll/runs/${RUN_ID}/dispatch`, undefined));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends straight away once the pay date has come', async () => {
    fireEvent.click(await show('2020-08-31'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`/v1/payroll/runs/${RUN_ID}/dispatch`, undefined));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
