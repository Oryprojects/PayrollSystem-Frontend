import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TaxRegimeChangeQueue from './TaxRegimeChangeQueue';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const req = (over = {}) => ({
  id: 1, employeeId: 'EMP-1', employeeName: 'Asha Rao', department: 'Eng', financialYear: '2026-27',
  currentRegime: 'NEW_REGIME', requestedRegime: 'OLD_REGIME', status: 'PENDING',
  createdAt: '2026-10-05T12:14:09.908Z', ...over,
});

// HR-TAX-001/002/003: the card time must be the real submission moment in IST, with the zone written out, on every tab.
describe('TaxRegimeChangeQueue — card timestamp and status tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: [req()] } });
  });

  it('shows the submission time in IST with the zone', async () => {
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);
    // 12:14 UTC = 05:44 pm IST
    await waitFor(() => expect(screen.getByText(/05 Oct 2026, 05:44 pm IST/)).toBeInTheDocument());
  });

  it('loads each status tab with its own filter and keeps the same time format', async () => {
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/05:44 pm IST/)).toBeInTheDocument());

    for (const [label, status] of [['Approved', 'APPROVED'], ['Rejected', 'REJECTED'], ['All', 'all'], ['Pending', 'PENDING']]) {
      api.get.mockClear();
      api.get.mockResolvedValue({ data: { data: [req({ status: status === 'all' ? 'APPROVED' : status })] } });
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}$`, 'i') }));
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/hr/regime-change-requests', { params: { status } }));
      await waitFor(() => expect(screen.getByText(/05 Oct 2026, 05:44 pm IST/)).toBeInTheDocument());
    }
  });
});


// The queue is not about a financial year: the card says when the request was made and, once decided, who decided it and when.
describe('TaxRegimeChangeQueue — request and decision times, no financial year', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('does not mention a financial year on the page or the card', async () => {
    api.get.mockResolvedValue({ data: { data: [req()] } });
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/Requested 05 Oct 2026, 05:44 pm IST/)).toBeInTheDocument());
    expect(screen.queryByText(/financial year/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FY 20/)).not.toBeInTheDocument();
  });

  it('a decided card shows who decided it and when, in IST', async () => {
    api.get.mockResolvedValue({ data: { data: [req({
      status: 'REJECTED', reviewedBy: 'hr.priya', reviewedAt: '2026-10-06T04:30:00Z', reviewNote: 'Proof missing',
    })] } });
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);

    const line = await screen.findByTestId('decision-line');
    expect(line).toHaveTextContent('Rejected by hr.priya on 06 Oct 2026, 10:00 am IST');
  });

  it('a pending card has no decision line', async () => {
    api.get.mockResolvedValue({ data: { data: [req()] } });
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/Requested 05 Oct 2026/)).toBeInTheDocument());
    expect(screen.queryByTestId('decision-line')).not.toBeInTheDocument();
  });

  it('a cancelled request shows when the employee cancelled it', async () => {
    api.get.mockResolvedValue({ data: { data: [req({ status: 'CANCELLED', updatedAt: '2026-10-07T06:00:00Z' })] } });
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);
    expect(await screen.findByTestId('decision-line')).toHaveTextContent('Cancelled by the employee on 07 Oct 2026, 11:30 am IST');
  });
});

// HR rejection reason: it had no length limit, and a long unbroken string ran out of the dialog as one straight line.
describe('TaxRegimeChangeQueue — reject dialog text limit and wrapping', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  const openFirst = async (over = {}) => {
    api.get.mockResolvedValue({ data: { data: [req(over)] } });
    render(<MemoryRouter><TaxRegimeChangeQueue /></MemoryRouter>);
    fireEvent.click(await screen.findByText(/Asha Rao/));
  };

  it('stops the note at 500 characters and counts them', async () => {
    await openFirst();
    const box = await screen.findByRole('textbox', { name: /note or rejection reason/i });
    expect(box).toHaveAttribute('maxlength', '500');
    expect(screen.getByTestId('note-counter')).toHaveTextContent('0 / 500');

    fireEvent.change(box, { target: { value: 'a'.repeat(120) } });
    expect(screen.getByTestId('note-counter')).toHaveTextContent('120 / 500');
    fireEvent.change(box, { target: { value: 'a'.repeat(500) } });
    expect(screen.getByTestId('note-counter')).toHaveTextContent('500 / 500 - limit reached');
  });

  it('shows a long unbroken employee reason inside the box, wrapped, with line breaks kept', async () => {
    const long = 'x'.repeat(400);
    await openFirst({ reason: `${long}\nsecond paragraph` });
    const holder = (await screen.findByText(/Employee's reason:/)).parentElement;
    expect(holder).toHaveStyle({ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' });
  });

  it('sends the reason the HR user typed when rejecting', async () => {
    api.post.mockResolvedValue({ data: { data: {} } });
    await openFirst();
    fireEvent.change(await screen.findByRole('textbox', { name: /note or rejection reason/i }), { target: { value: 'Proof missing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/hr/regime-change-requests/1/reject', { reason: 'Proof missing' }));
  });
});
