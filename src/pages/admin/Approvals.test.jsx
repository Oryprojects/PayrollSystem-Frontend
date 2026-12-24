import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Approvals from './Approvals';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const row = (id, fieldName, fieldDisplayName, currentValue, requestedValue, extra = {}) => ({
  id, employeeId: 'EMP-1', employeeName: 'Asha Kumar', fieldName, fieldDisplayName, currentValue, requestedValue,
  status: 'Pending', requestedAt: '2026-12-14T05:00:00', ...extra,
});

const serve = (rows) => api.get.mockImplementation((url) =>
  Promise.resolve({ data: url.includes('/profile-updates') ? rows : url.includes('/count') ? { total: 1 } : [] }));

const BANK = [
  row(13, 'ifscCode', 'IFSC Code', 'HDFC0001234', 'ICIC0006023'),
  row(12, 'bankAccountNumber', 'Bank Account Number', '50100999999999', '602301500123'),
  row(11, 'bankName', 'Bank Name', 'HDFC Bank', 'ICICI Bank'),
];

beforeEach(() => vi.clearAllMocks());

describe('Admin approvals: a bank change', () => {
  it('is one card with every field, decided with one click', async () => {
    serve(BANK);
    api.put.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    render(<Approvals />);

    expect(await screen.findByRole('heading', { name: 'Bank Details Change' })).toBeInTheDocument();
    ['50100999999999', '602301500123', 'ICIC0006023', 'ICICI Bank'].forEach(v => expect(screen.getByText(v)).toBeInTheDocument());
    expect(screen.getAllByRole('button', { name: /^approve$/i })).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^approve$/i }));
    expect(screen.getByText(/bank details change for Asha Kumar \(Bank Name, Bank Account Number, IFSC Code\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /confirm approve/i }));

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][0]).toMatch(/\/admin\/approvals\/profile-updates\/\d+\/approve$/);
  });

  it('warns, on the card and again before approving, when the account is on another record', async () => {
    serve([row(12, 'bankAccountNumber', 'Bank Account Number', '50100999999999', '602301500123',
      { sharedWith: [{ employeeId: 'EMP-2', name: 'Ravi Teja' }] })]);
    const user = userEvent.setup();
    render(<Approvals />);

    expect(await screen.findByRole('alert')).toHaveTextContent('already on the record of Ravi Teja (EMP-2)');
    // Warned, not stopped: a joint account can be genuine.
    await user.click(screen.getByRole('button', { name: /^approve$/i }));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /confirm approve/i })).toBeEnabled();
  });

  it('closes the dialog and reloads when the employee has asked again in the meantime', async () => {
    serve(BANK);
    api.put.mockRejectedValue({ response: { status: 409, data: { error: 'The employee has sent a newer request.' } } });
    const user = userEvent.setup();
    render(<Approvals />);

    await user.click(await screen.findByRole('button', { name: /^approve$/i }));
    api.get.mockClear();
    await user.click(screen.getByRole('button', { name: /confirm approve/i }));

    await waitFor(() => expect(screen.queryByRole('button', { name: /confirm approve/i })).not.toBeInTheDocument());
    expect(api.get).toHaveBeenCalledWith('/admin/approvals/profile-updates?status=all');
  });

  it('shows a request a newer one took the place of as replaced, not as reviewed', async () => {
    serve([row(9, 'phone', 'Phone', '9876500001', '9123456780', { status: 'Replaced' })]);
    const user = userEvent.setup();
    render(<Approvals />);

    await user.click(await screen.findByRole('button', { name: /reviewed/i }));
    const note = await screen.findByText('Replaced by a newer request');
    expect(within(note.parentElement).queryByText(/reviewed by/i)).not.toBeInTheDocument();
  });
});
