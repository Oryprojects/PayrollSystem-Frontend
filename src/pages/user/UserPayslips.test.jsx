import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UserPayslips from './UserPayslips';
import { canonMonth } from '../../utils/monthName';
import api from '../../services/api';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

// BUG-004: payslips whose month was stored as "JANUARY" / "Feb" / "3" (historical import kept the
// spreadsheet's spelling) were fetched but rendered as "N/A" and could not be selected.
describe('canonMonth', () => {
  it('maps every spelling to the canonical month name', () => {
    expect(canonMonth('January')).toBe('January');
    expect(canonMonth('JANUARY')).toBe('January');
    expect(canonMonth('jan')).toBe('January');
    expect(canonMonth('Sept')).toBe('September');
    expect(canonMonth('3')).toBe('March');
    expect(canonMonth(' apr ')).toBe('April');
  });
  it('returns null for things that are not a month', () => {
    expect(canonMonth('')).toBeNull();
    expect(canonMonth(null)).toBeNull();
    expect(canonMonth('Ju')).toBeNull();
    expect(canonMonth('13')).toBeNull();
    expect(canonMonth('Smarch')).toBeNull();
  });
});

describe('UserPayslips — month step', () => {
  beforeEach(() => vi.clearAllMocks());

  const slip = (month, year) => ({
    id: `${month}${year}`, employeeId: 'EMP-1', month, year,
    netSalary: '50000.00', grossSalary: '60000.00', totalDeductions: '10000.00', status: 'Locked',
  });

  it('shows Jan–Mar 2026 under FY 2025-26 and Apr–May 2026 under FY 2026-27, whatever the stored spelling', async () => {
    api.get.mockResolvedValue({ data: [
      slip('JANUARY', 2026), slip('Feb', 2026), slip('3', 2026), // FY 2025-26, odd spellings
      slip('April', 2026), slip('may', 2026),                     // FY 2026-27
    ] });

    render(<MemoryRouter><UserPayslips /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Select Financial Year')).toBeInTheDocument());

    // FY 2025-26: Jan, Feb, Mar available, the rest N/A
    fireEvent.click(screen.getByText('FY 2025-26'));
    fireEvent.click(screen.getByText(/Continue/));
    await waitFor(() => expect(screen.getByText('Select Month')).toBeInTheDocument());
    expect(screen.getAllByText('N/A')).toHaveLength(9);
    expect(screen.getAllByText(/₹/)).toHaveLength(3);

    // Back, then FY 2026-27: Apr, May available
    fireEvent.click(screen.getByText('Back'));
    fireEvent.click(await screen.findByText('FY 2026-27'));
    fireEvent.click(screen.getByText(/Continue/));
    await waitFor(() => expect(screen.getByText('Select Month')).toBeInTheDocument());
    expect(screen.getAllByText('N/A')).toHaveLength(10);
    expect(screen.getAllByText(/₹/)).toHaveLength(2);
  });
});


// BUG-003 (reopened): the time on the "request details" after sending must be the very same time My Download History shows -
// the same instant, written the same way (IST, to the second, zone named), so the two can be compared character for character.
describe('UserPayslips — the request time is identical on the success screen and in My Downloads', () => {
  const SENT_AT = '2026-10-08T11:23:56.499280Z';          // 04:53:56 pm IST
  const SENT_TEXT = '08 Oct 2026, 04:53:56 pm IST';

  const slip = { id: 's9', employeeId: 'EMP-1', month: 'September', year: 2026,
    netSalary: '73000.00', grossSalary: '75000.00', totalDeductions: '2000.00', status: 'Locked' };

  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/employee/payslips') return Promise.resolve({ data: [slip] });
      if (url === '/employee/payslip-downloads') {
        return Promise.resolve({ data: { downloads: [
          { id: 8, downloadedMonth: 'September', downloadedYear: 2026, downloadedAt: SENT_AT, purpose: 'bank_loan', emailCopySent: true },
        ] } });
      }
      return Promise.resolve({ data: null });
    });
    api.post.mockResolvedValue({ data: { success: true, sentTo: 'asha@oryfolks.com', sentAt: SENT_AT } });
  });

  async function sendOnePayslip() {
    render(<MemoryRouter><UserPayslips /></MemoryRouter>);
    await screen.findByText('Select Financial Year');
    fireEvent.click(screen.getByText('FY 2026-27'));
    fireEvent.click(screen.getByText(/Continue/));
    await screen.findByText('Select Month');
    fireEvent.click(screen.getByText('Sep'));
    fireEvent.click(screen.getByText(/Continue/));
    fireEvent.click(await screen.findByText('Bank / Loan'));
    fireEvent.click(screen.getByText(/Continue/));
    fireEvent.click(await screen.findByRole('button', { name: /Send Payslip to My Email/ }));
    await screen.findByText('Payslip Sent!');
  }

  it('the success screen shows the request details with the time to the second in IST', async () => {
    await sendOnePayslip();

    expect(screen.getByText('Request details')).toBeInTheDocument();
    const details = within(screen.getByTestId('request-details'));
    expect(details.getByText('September 2026')).toBeInTheDocument();
    expect(details.getByText('Bank / Loan')).toBeInTheDocument();
    expect(details.getByText(SENT_TEXT)).toBeInTheDocument();
  });

  it('My Downloads shows that same request with exactly the same time string', async () => {
    await sendOnePayslip();
    const onTheSuccessScreen = within(screen.getByTestId('request-details')).getByText(SENT_TEXT).textContent;

    fireEvent.click(screen.getByText('Download Another Payslip'));
    fireEvent.click(await screen.findByRole('button', { name: /My Downloads/ }));
    const inTheHistory = (await screen.findByTestId('history-time')).textContent;

    expect(inTheHistory).toBe(onTheSuccessScreen);
    expect(inTheHistory).toBe(SENT_TEXT);
    expect(screen.getByText('Email Sent')).toBeInTheDocument();
    expect(screen.getByText('Bank / Loan', { selector: 'span' })).toBeInTheDocument();
  });

  it('the four steps can only be reached in order: Continue stays disabled until the current step is answered', async () => {
    render(<MemoryRouter><UserPayslips /></MemoryRouter>);
    await screen.findByText('Select Financial Year');
    const cont = () => screen.getByRole('button', { name: /Continue/ });

    // The progress dots are a display, not links - nothing lets the employee jump ahead
    ['Month', 'Purpose', 'Confirm'].forEach((label) =>
      expect(screen.queryByRole('button', { name: new RegExp(`^${label}$`) })).toBeNull());

    expect(cont()).toBeDisabled();                           // step 1 needs a financial year
    fireEvent.click(screen.getByText('FY 2026-27'));
    expect(cont()).toBeEnabled();
    fireEvent.click(cont());

    await screen.findByText('Select Month');
    expect(cont()).toBeDisabled();                           // step 2 needs a month
    fireEvent.click(screen.getByText('Sep'));
    fireEvent.click(cont());

    await screen.findByText('Purpose of Request');
    expect(cont()).toBeDisabled();                           // step 3 needs a purpose
    expect(screen.queryByRole('button', { name: /Send Payslip to My Email/ })).toBeNull();
    fireEvent.click(screen.getByText('Bank / Loan'));
    fireEvent.click(cont());

    await screen.findByText('Review & Confirm');             // only now can the payslip be sent
    expect(screen.getByRole('button', { name: /Send Payslip to My Email/ })).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('tells the employee where to look when the mail is not in the inbox', async () => {
    await sendOnePayslip();
    expect(screen.getByText(/Check your Junk \/ Spam folder/)).toBeInTheDocument();
  });
});

// The Confirm step used to print the placeholder "Recorded when you send" where a time belongs.
describe('UserPayslips — Confirm step shows a real time', () => {
  // Real timers: the wizard's step animation needs a running clock, so the time is checked by its shape and against "now".
  beforeEach(() => { vi.clearAllMocks(); });

  it('shows the current IST time (to the second) instead of the placeholder, and says when the real time is recorded', async () => {
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employee/payslips'
      ? [{ id: 1, employeeId: 'EMP-1', month: 'July', year: 2026, status: 'Locked', grossSalary: 50000, netSalary: 45000, payDate: '2026-07-31' }] : [] }));
    render(<MemoryRouter><UserPayslips /></MemoryRouter>);
    await screen.findByText('Select Financial Year');
    fireEvent.click(screen.getByText('FY 2026-27'));
    fireEvent.click(screen.getByText(/Continue/));
    await screen.findByText('Select Month');
    fireEvent.click(screen.getByText('Jul'));
    fireEvent.click(screen.getByText(/Continue/));
    fireEvent.click(await screen.findByText('Bank / Loan'));
    fireEvent.click(screen.getByText(/Continue/));

    const shown = (await screen.findByTestId('confirm-time-now')).textContent;
    expect(shown).toMatch(/^\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}:\d{2} (am|pm) IST$/);          // to the second, zone named
    const [h, m] = shown.split(', ')[1].split(' ')[0].split(':').map(Number);
    const istNow = new Date(Date.now() + 5.5 * 3600e3);                                                 // IST wall clock of "now"
    const istMinutes = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
    const shownMinutes = ((h % 12) + (/pm/.test(shown) ? 12 : 0)) * 60 + m;
    expect(Math.abs(istMinutes - shownMinutes) % 1440).toBeLessThanOrEqual(1);
    expect(screen.queryByText('Recorded when you send')).not.toBeInTheDocument();
    expect(screen.getByText(/exact send time is recorded when you press Send/i)).toBeInTheDocument();
    expect(screen.getByText('31 Jul 2026')).toBeInTheDocument();        // the pay date, as written
  });
});
