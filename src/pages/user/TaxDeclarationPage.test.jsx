import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import TaxDeclarationPage from './TaxDeclarationPage';
import api from '../../services/api';
import { toast } from 'sonner';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { employeeId: 'EMP-1' } }) }));

const SAVED_AT = '2026-09-24T04:35:00Z';
const savedDeclaration = {
  regime: 'NEW_REGIME', section80c: 50000, updatedAt: SAVED_AT,
};

// BUG-006: "Last saved" must show the real time and must not advance when a save fails.
describe('TaxDeclarationPage — Last saved', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url.startsWith('/tax-declaration/EMP-1') && !url.includes('regime-status')) return Promise.resolve({ data: savedDeclaration });
      return Promise.resolve({ data: null });
    });
    api.post.mockResolvedValue({ data: null });
  });

  const lastSavedText = () => screen.getByText(/Last saved:/).textContent;
  // Always IST, whatever zone the machine running the test is in.
  const ist = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const expectedStamp = () => ist(SAVED_AT);

  it('renders the saved instant in IST', async () => {
    render(<TaxDeclarationPage />);
    await waitFor(() => expect(screen.getByText(/Last saved:/)).toBeInTheDocument());
    expect(lastSavedText()).toBe(`Last saved: ${expectedStamp()}`);
    // 04:35 UTC is 10:05 in IST — the viewer's own device zone must not change that.
    expect(lastSavedText()).toMatch(/10:05/);
  });

  it('offline save: shows the connection error and does NOT advance Last saved', async () => {
    api.put.mockRejectedValue(new Error('Network Error')); // no .response => never reached the server
    render(<TaxDeclarationPage />);
    await waitFor(() => expect(screen.getByText(/Last saved:/)).toBeInTheDocument());
    const before = lastSavedText();

    fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      'Unable to save. Please check your connection and try again.', expect.anything()));
    expect(toast.success).not.toHaveBeenCalled();
    expect(lastSavedText()).toBe(before);
  });

  it('a server-side rejection still shows the server\'s own message', async () => {
    api.put.mockRejectedValue({ response: { data: { message: 'Your tax regime can only be changed by HR.' } } });
    render(<TaxDeclarationPage />);
    await waitFor(() => expect(screen.getByText(/Last saved:/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      'Your tax regime can only be changed by HR.', expect.anything()));
  });

  it('a successful save moves Last saved to the server\'s new stamp', async () => {
    const newer = '2026-09-24T09:00:00Z';
    api.put.mockResolvedValue({ data: { ...savedDeclaration, updatedAt: newer } });
    render(<TaxDeclarationPage />);
    await waitFor(() => expect(screen.getByText(/Last saved:/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));

    await waitFor(() => expect(lastSavedText()).toBe(`Last saved: ${ist(newer)}`));
  });
});

// BUG-007: the Metro switch changes TDS only when the basic-percentage limit is the smallest of the three
// HRA limits. The page now says so, so a user (or tester) who sees no change at a low rent knows why.
describe('TaxDeclarationPage — HRA / Metro explanation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.post.mockResolvedValue({ data: null });
  });

  it('shows the explanation under the Metro toggle for the Old Regime', async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url.startsWith('/tax-declaration/EMP-1') && !url.includes('regime-status')
        ? { regime: 'OLD_REGIME', hraRentPaid: 10000, isMetroCity: false, updatedAt: '2026-09-24T04:35:00Z' } : null }));

    render(<TaxDeclarationPage />);

    const hint = await screen.findByTestId('hra-metro-hint');
    expect(hint.textContent).toMatch(/smallest of/);
    expect(hint.textContent).toMatch(/50% of basic \(metro\) or 40% of basic \(non-metro\)/);
    expect(hint.textContent).toMatch(/Monthly TDS stays the same/);
  });

  it('lists all eight metro cities beside the switch (the four long-standing ones and the four added for FY 2026-27)', async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url.startsWith('/tax-declaration/EMP-1') && !url.includes('regime-status')
        ? { regime: 'OLD_REGIME', hraRentPaid: 10000, isMetroCity: false, updatedAt: '2026-09-24T04:35:00Z' } : null }));

    render(<TaxDeclarationPage />);

    const box = await screen.findByRole('checkbox', { name: /metro city/i });
    const label = box.closest('label').textContent;
    ['Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Bengaluru', 'Hyderabad', 'Pune', 'Ahmedabad']
      .forEach((city) => expect(label).toContain(city));
  });

  it('is not shown for the New Regime, which has no HRA section', async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url.startsWith('/tax-declaration/EMP-1') && !url.includes('regime-status')
        ? { regime: 'NEW_REGIME', updatedAt: '2026-09-24T04:35:00Z' } : null }));

    render(<TaxDeclarationPage />);

    await waitFor(() => expect(screen.getByText(/Last saved:/)).toBeInTheDocument());
    expect(screen.queryByTestId('hra-metro-hint')).not.toBeInTheDocument();
  });
});


// BUG-007 (reopened): at ₹10,000 rent the Metro switch genuinely changes nothing, so the tester saw "the same TDS" and
// reopened it. The page now shows the three HRA limits, which one applies, and from what rent the switch matters - and
// a switch is answered at once, not after the typing pause.
describe('TaxDeclarationPage — HRA working and the Metro switch', () => {
  const working = (over = {}) => ({
    metro: false, hraReceived: '180000.00', rentMinus10PctBasic: '84000.00', pctOfBasic: 40, pctOfBasicLimit: '144000.00',
    exemption: '84000.00', limitingFactor: 'RENT_MINUS_10_PCT_BASIC',
    exemptionIfMetro: '84000.00', exemptionIfNonMetro: '84000.00', metroMattersAboveMonthlyRent: '15000.00', ...over,
  });
  const preview = (workingOver, over = {}) => ({
    regime: 'OLD_REGIME', annualGrossUsed: '900000.00', standardDeduction: '50000.00', hraExemption: '84000.00',
    totalChapter6Deductions: '0.00', annualTaxableIncome: '766000.00', annualTax: '68328.00', monthlyTds: '5694.00',
    effectiveRatePct: 7.6, hraWorking: working(workingOver), ...over,
  });

  const mockOldRegime = (calcImpl) => {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url.startsWith('/tax-declaration/EMP-1') && !url.includes('regime-status')
        ? { regime: 'OLD_REGIME', hraRentPaid: 10000, isMetroCity: false, updatedAt: '2026-09-24T04:35:00Z' } : null }));
    api.post.mockImplementation(calcImpl);
  };
  const metroBox = () => screen.findByRole('checkbox', { name: /metro city/i });

  beforeEach(() => vi.clearAllMocks());

  it('shows the three limits, marks the one that applies, and says the metro setting makes no difference at a low rent', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview() }));

    render(<TaxDeclarationPage />);

    const panel = await screen.findByTestId('hra-working');
    expect(within(panel).getByText('HRA you receive')).toBeInTheDocument();
    expect(within(panel).getByText('Rent paid − 10% of basic')).toBeInTheDocument();
    expect(within(panel).getByText('40% of basic (non-metro)')).toBeInTheDocument();
    expect(within(panel).getByTestId('hra-limit-RENT_MINUS_10_PCT_BASIC')).toHaveAttribute('data-applies', 'true');
    expect(within(panel).getByTestId('hra-limit-HRA_RECEIVED')).toHaveAttribute('data-applies', 'false');
    expect(within(panel).getByTestId('hra-limit-PCT_OF_BASIC')).toHaveAttribute('data-applies', 'false');
    expect(within(panel).getByTestId('hra-limit-RENT_MINUS_10_PCT_BASIC').textContent).toMatch(/₹84,000/);

    const verdict = (await screen.findByTestId('hra-metro-verdict')).textContent;
    expect(verdict).toMatch(/makes no difference/);
    expect(verdict).toMatch(/above ₹15,000/);
  });

  it('says the metro setting matters, with both exemptions, once the percentage-of-basic limit is the smallest', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview({
      rentMinus10PctBasic: '192000.00', exemption: '144000.00', limitingFactor: 'PCT_OF_BASIC',
      exemptionIfMetro: '156000.00', exemptionIfNonMetro: '144000.00' }) }));

    render(<TaxDeclarationPage />);

    const verdict = (await screen.findByTestId('hra-metro-verdict')).textContent;
    expect(verdict).toMatch(/metro setting matters/);
    expect(verdict).toMatch(/₹1,56,000/);
    expect(verdict).toMatch(/₹1,44,000/);
    expect(verdict).not.toMatch(/no difference/);
    expect(within(screen.getByTestId('hra-working')).getByTestId('hra-limit-PCT_OF_BASIC')).toHaveAttribute('data-applies', 'true');
  });

  it('states the real Monthly TDS for both settings when the exemption differs', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview({
      rentMinus10PctBasic: '192000.00', exemption: '144000.00', limitingFactor: 'PCT_OF_BASIC',
      exemptionIfMetro: '156000.00', exemptionIfNonMetro: '144000.00',
      monthlyTdsIfMetro: '5200.00', monthlyTdsIfNonMetro: '5694.00' }) }));
    render(<TaxDeclarationPage />);

    const verdict = (await screen.findByTestId('hra-metro-verdict')).textContent;
    expect(verdict).toMatch(/Monthly TDS: ₹5,200 if metro, ₹5,694 if not/);
  });

  it('does not promise a TDS change when a bigger exemption leaves the tax the same (e.g. a rebate)', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview({
      rentMinus10PctBasic: '192000.00', exemption: '144000.00', limitingFactor: 'PCT_OF_BASIC',
      exemptionIfMetro: '156000.00', exemptionIfNonMetro: '144000.00',
      monthlyTdsIfMetro: '0.00', monthlyTdsIfNonMetro: '0.00' }) }));
    render(<TaxDeclarationPage />);

    const verdict = (await screen.findByTestId('hra-metro-verdict')).textContent;
    expect(verdict).toMatch(/your tax comes out the same either way/);
    expect(verdict).not.toMatch(/Monthly TDS differs/);
  });

  it('relabels the third limit as 50% of basic (metro) when the switch is on', async () => {
    mockOldRegime((_url, body) => Promise.resolve({ data: body.isMetroCity
      ? preview({ metro: true, pctOfBasic: 50, pctOfBasicLimit: '180000.00' }) : preview() }));

    render(<TaxDeclarationPage />);
    await screen.findByText('40% of basic (non-metro)');

    fireEvent.click(await metroBox());

    expect(await screen.findByText('50% of basic (metro)')).toBeInTheDocument();
    expect(screen.queryByText('40% of basic (non-metro)')).not.toBeInTheDocument();
  });

  it('answers a switch at once - it does not wait for the typing pause - and sends the new setting', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview() }));

    render(<TaxDeclarationPage />);
    const box = await metroBox();
    // The checkbox is there before the stored declaration has been applied to the form; a click in that gap goes out with the empty
    // form, and the stored one then overwrites it. Wait for the stored rent to show, as a person looking at the page would.
    await waitFor(() => expect(document.querySelector('input[name="hraRentPaid"]').value).toBe('10000'));
    api.post.mockClear();                       // forget the opening preview

    fireEvent.click(box);

    // At once: no timer has run when this is checked, so the request cannot be the 600 ms typing debounce. (It used to wait for it with a
    // fixed 400 ms window, and to click before the stored declaration was in: either made the job fail once on a loaded CI runner, on a
    // head that passed on the next run.)
    await act(async () => {});
    expect(api.post).toHaveBeenCalledWith('/tax-declaration/calculate',
      expect.objectContaining({ employeeId: 'EMP-1', isMetroCity: true, hraRentPaid: 10000 }));
    // and the pending typing-debounce was cancelled, so the switch costs exactly one request
    await new Promise((r) => setTimeout(r, 800));
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('keeps the previous result on screen (marked updating) while the next one is fetched', async () => {
    let release;
    let calls = 0;
    mockOldRegime(() => {
      calls += 1;
      if (calls === 1) return Promise.resolve({ data: preview() });
      return new Promise((resolve) => { release = () => resolve({ data: preview({}, { monthlyTds: '4446.00' }) }); });
    });

    render(<TaxDeclarationPage />);
    await screen.findByTestId('hra-working');
    expect(screen.getByText('₹5,694')).toBeInTheDocument();

    fireEvent.click(await metroBox());

    await waitFor(() => expect(screen.getByTestId('tax-preview')).toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByText('₹5,694')).toBeInTheDocument();          // still there, not swapped for "Calculating…"
    expect(screen.queryByText('Calculating…')).not.toBeInTheDocument();
    release();
    expect(await screen.findByText('₹4,446')).toBeInTheDocument();
    expect(screen.getByTestId('tax-preview')).toHaveAttribute('aria-busy', 'false');
  });

  it('an older answer that arrives after a newer one never overwrites it', async () => {
    const pending = [];
    mockOldRegime((_url, body) => new Promise((resolve) => { pending.push({ metro: body.isMetroCity, resolve }); }));

    render(<TaxDeclarationPage />);
    await waitFor(() => expect(pending).toHaveLength(1), { timeout: 2000 });   // the opening preview (metro off) is in flight

    fireEvent.click(await metroBox());                                          // metro on: second request
    await waitFor(() => expect(pending).toHaveLength(2));

    pending[1].resolve({ data: preview({ metro: true }, { monthlyTds: '4446.00' }) });   // newest answers first
    expect(await screen.findByText('₹4,446')).toBeInTheDocument();
    pending[0].resolve({ data: preview({}, { monthlyTds: '5694.00' }) });                 // the stale one arrives late
    await new Promise((r) => setTimeout(r, 50));

    expect(screen.getByText('₹4,446')).toBeInTheDocument();
    expect(screen.queryByText('₹5,694')).not.toBeInTheDocument();
  });

  it('does not print an empty deduction row as "₹-0" (amounts arrive as strings, so "0.00" is truthy)', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview(undefined, { hraExemption: '0.00', totalChapter6Deductions: '0.00', hraWorking: null }) }));

    render(<TaxDeclarationPage />);

    const panel = within(await screen.findByTestId('tax-preview'));   // (the form has its own "HRA Exemption" heading)
    expect(panel.queryByText(/₹-0|−\s*₹0/)).not.toBeInTheDocument();
    expect(panel.queryByText('HRA Exemption')).not.toBeInTheDocument();
    expect(panel.queryByText('Chapter VI-A / 80CCD(2)')).not.toBeInTheDocument();
    expect(panel.getByText('Net Taxable Income')).toBeInTheDocument();    // the rows that matter are still there
  });

  it('shows no HRA working when the preview has none (New Regime, or no rent)', async () => {
    mockOldRegime(() => Promise.resolve({ data: preview(undefined, { hraWorking: null }) }));

    render(<TaxDeclarationPage />);

    await screen.findByTestId('tax-preview');
    expect(screen.queryByTestId('hra-working')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hra-metro-verdict')).not.toBeInTheDocument();
  });
});


// Regime switching is year-round and timestamped: the page says since when the current regime is in effect (IST),
// shows every switch, and the request/decision wording carries times - never a financial year.
describe('TaxDeclarationPage — regime switch timestamps (not tied to a financial year)', () => {
  const SWITCHED_AT = '2026-10-05T12:14:09Z';      // 05:44 pm IST
  const status = (over = {}) => ({
    regime: 'OLD_REGIME',
    message: 'Your tax regime is the Old Regime. To switch, send HR a request at any time.',
    history: [
      { id: 2, fromRegime: 'NEW_REGIME', toRegime: 'OLD_REGIME', changedAt: SWITCHED_AT, changedBy: 'hr.priya',
        source: 'REQUEST_APPROVED', reason: 'HRA proof', note: null },
      { id: 1, fromRegime: 'OLD_REGIME', toRegime: 'NEW_REGIME', changedAt: '2026-03-12T04:30:00Z', changedBy: 'admin',
        source: 'HR_OVERRIDE', reason: 'No investments', note: null },
    ],
    pendingRequest: null,
    ...over,
  });

  const arrange = ({ regimeStatus = status(), requests = [] } = {}) => {
    api.get.mockImplementation((url) => {
      if (url.includes('regime-status')) return Promise.resolve({ data: regimeStatus });
      if (url.startsWith('/employee/regime-change-requests')) return Promise.resolve({ data: { data: requests } });
      if (url.startsWith('/tax-declaration/EMP-1')) return Promise.resolve({ data: { regime: 'OLD_REGIME', updatedAt: '2026-09-24T04:35:00Z' } });
      return Promise.resolve({ data: null });
    });
    api.post.mockResolvedValue({ data: null });
  };

  beforeEach(() => { vi.clearAllMocks(); });

  it('says since when the current regime is in effect, in IST', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    expect(await screen.findByTestId('regime-since')).toHaveTextContent('In effect since 05 Oct 2026, 05:44 pm IST');
  });

  it('says so when no switch has ever been recorded', async () => {
    arrange({ regimeStatus: status({ history: [] }) });
    render(<TaxDeclarationPage />);
    expect(await screen.findByTestId('regime-since')).toHaveTextContent('No switch on record');
  });

  it('shows every switch, newest first, once the history is opened', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await screen.findByTestId('regime-since');
    expect(screen.queryByTestId('regime-history')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('regime-history-toggle'));

    const items = within(screen.getByTestId('regime-history')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('05 Oct 2026, 05:44 pm IST');
    expect(items[1]).toHaveTextContent('12 Mar 2026, 10:00 am IST');
  });

  it('a pending request shows when it was sent, and no financial year', async () => {
    arrange({ requests: [{ id: 9, status: 'PENDING', requestedRegime: 'NEW_REGIME', financialYear: '2026-27', createdAt: SWITCHED_AT }] });
    render(<TaxDeclarationPage />);
    const banner = await screen.findByTestId('regime-pending');
    expect(banner).toHaveTextContent('New Regime');
    expect(banner).toHaveTextContent('sent 05 Oct 2026, 05:44 pm IST');
    expect(banner).toHaveTextContent("waiting for HR's decision");
    expect(banner.textContent).not.toMatch(/FY|financial year/i);
  });

  it('the last decision shows who decided and when, and no financial year', async () => {
    arrange({ requests: [{ id: 9, status: 'APPROVED', requestedRegime: 'OLD_REGIME', financialYear: '2026-27',
      createdAt: '2026-10-04T05:00:00Z', reviewedAt: SWITCHED_AT, reviewedBy: 'hr.priya', reviewNote: 'Proofs seen' }] });
    render(<TaxDeclarationPage />);
    const line = await screen.findByTestId('regime-last-request');
    expect(line).toHaveTextContent('Approved on 05 Oct 2026, 05:44 pm IST by hr.priya');
    expect(line).toHaveTextContent('"Proofs seen"');
    expect(line.textContent).not.toMatch(/FY \d{4}/);
  });

  it('the regime section does not talk about a financial year or a lock', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await screen.findByTestId('regime-since');
    expect(screen.queryByText(/for this financial year/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Locked this FY/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/🔒/)).not.toBeInTheDocument();
    expect(screen.getByText('Switch via request')).toBeInTheDocument();   // the card that is not selected says how to get to it
  });

  it('the request form says a request can be sent at any time and applies from the next payroll run', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await screen.findByTestId('regime-since');
    fireEvent.click(screen.getByRole('button', { name: /Request a regime change/ }));
    expect(await screen.findByText(/You can ask at any time of the year/)).toBeInTheDocument();
    expect(screen.getByText(/months already paid are not changed/)).toBeInTheDocument();
  });
});


// The screen must follow the regime the employee is ON (what payroll applies), not the regime a declaration happened to be
// saved under: after HR switched someone, their old declaration still said the previous regime, so the page showed the wrong
// card as selected, offered the wrong target in the request dialog and refused every save with "can only be changed by HR".
describe('TaxDeclarationPage — the regime shown, saved and requested is the one the employee is on', () => {
  const UPDATED = '2026-10-01T04:35:00Z';
  const statusOf = (regime, over = {}) => ({ regime, message: '', history: [], pendingRequest: null, ...over });
  let statusCalls;
  const arrange = ({ declaration, status, requests = [], laterStatus = null }) => {
    statusCalls = 0;
    api.get.mockImplementation((url) => {
      if (url.includes('regime-status')) { statusCalls += 1; return Promise.resolve({ data: statusCalls > 1 && laterStatus ? laterStatus : status }); }
      if (url.startsWith('/employee/regime-change-requests')) return Promise.resolve({ data: { data: requests } });
      if (url.startsWith('/tax-declaration/EMP-1')) return Promise.resolve({ data: declaration });
      return Promise.resolve({ data: null });
    });
    api.post.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: { regime: status.regime, updatedAt: UPDATED } });
  };
  const regimeSection = async () => (await screen.findByText('Your Tax Regime')).closest('section');
  // the card is the button that holds the regime's title (a pending-request banner can mention the same words)
  const cardOf = (section, name) => within(section).getAllByText(name).map((el) => el.closest('button')).find(Boolean);

  beforeEach(() => { vi.clearAllMocks(); });

  it('a declaration saved under the Old Regime does not make it look selected for an employee who is on the New Regime', async () => {
    arrange({ declaration: { regime: 'OLD_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME') });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected').closest('button')).toHaveTextContent('New Regime'));

    expect(cardOf(section, 'Old Regime')).not.toHaveTextContent('✓ Selected');
    expect(cardOf(section, 'Old Regime')).toHaveTextContent('Switch via request');
    expect(screen.queryByText(/I live in a metro city/)).not.toBeInTheDocument();     // the Old Regime's HRA section is not shown
  });

  it('...and the other way round: saved under New, on the Old Regime', async () => {
    arrange({ declaration: { regime: 'NEW_REGIME', updatedAt: UPDATED }, status: statusOf('OLD_REGIME') });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected').closest('button')).toHaveTextContent('Old Regime'));
    expect(await screen.findByText(/I live in a metro city/)).toBeInTheDocument();     // the Old Regime's declarations are shown
  });

  it('the preview is asked for under the regime the employee is on', async () => {
    arrange({ declaration: { regime: 'OLD_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME') });
    render(<TaxDeclarationPage />);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/tax-declaration/calculate', expect.objectContaining({ regime: 'NEW_REGIME' })));
    expect(api.post.mock.calls.some(([, body]) => body && body.regime === 'OLD_REGIME')).toBe(false);
  });

  it('Save goes out under the regime the employee is on, so it is not refused as a regime change', async () => {
    arrange({ declaration: { regime: 'OLD_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME') });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected').closest('button')).toHaveTextContent('New Regime'));

    fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));

    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls[0][0]).toBe('/tax-declaration/EMP-1');
    expect(api.put.mock.calls[0][1].regime).toBe('NEW_REGIME');
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it('on the New Regime the request dialog says so and offers only the Old Regime - even when the declaration says Old', async () => {
    arrange({ declaration: { regime: 'OLD_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME') });
    render(<TaxDeclarationPage />);
    await regimeSection();
    await waitFor(() => expect(screen.queryByText(/I live in a metro city/)).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Request a regime change/ }));

    const current = await screen.findByTestId('regime-request-current');
    expect(current).toHaveTextContent('You are on the New Regime now.');
    const dialog = current.parentElement;
    expect(within(dialog).getByRole('button', { name: 'Old Regime' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'New Regime' })).not.toBeInTheDocument();
  });

  it('New to Old: pressing the Old Regime card opens the request, and submitting asks HR for exactly the Old Regime', async () => {
    arrange({ declaration: { regime: 'NEW_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME') });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected')).toBeInTheDocument());

    fireEvent.click(cardOf(section, 'Old Regime'));
    fireEvent.change(await screen.findByPlaceholderText(/80C\/80D\/HRA deductions/), { target: { value: 'My HRA and 80C make Old cheaper' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/employee/regime-change-requests',
      { requestedRegime: 'OLD_REGIME', reason: 'My HRA and 80C make Old cheaper' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Request submitted — HR will review it.'));
  });

  it('Old to New: the same, the other way, even when the declaration was saved under New', async () => {
    arrange({ declaration: { regime: 'NEW_REGIME', updatedAt: UPDATED }, status: statusOf('OLD_REGIME') });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected').closest('button')).toHaveTextContent('Old Regime'));

    fireEvent.click(cardOf(section, 'New Regime'));
    fireEvent.change(await screen.findByPlaceholderText(/80C\/80D\/HRA deductions/), { target: { value: 'No investments this year' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/employee/regime-change-requests',
      { requestedRegime: 'NEW_REGIME', reason: 'No investments this year' }));
  });

  it('when the newest recorded switch is not the regime in effect, the page says so instead of claiming an "in effect since" date', async () => {
    const history = [{ id: 2, fromRegime: 'NEW_REGIME', toRegime: 'OLD_REGIME', changedAt: '2026-09-27T16:04:00Z', changedBy: 'hr',
      source: 'REQUEST_APPROVED', reason: '80C', note: null }];
    arrange({ declaration: { regime: 'OLD_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME', { history }) });   // the record went back to New unrecorded
    render(<TaxDeclarationPage />);

    const line = await screen.findByTestId('regime-since');
    expect(line).toHaveTextContent(/latest recorded switch \(27 Sept? 2026, 09:34 pm IST, to the Old Regime\)/);   // "Sep" or "Sept", by the browser's ICU data
    expect(line).toHaveTextContent('not the regime in effect now');
    expect(line).not.toHaveTextContent('In effect since');
  });

  it('the regime the employee is on cannot be "switched to": its card does nothing', async () => {
    arrange({ declaration: { regime: 'NEW_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME') });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected')).toBeInTheDocument());

    expect(cardOf(section, 'New Regime')).toBeDisabled();
    fireEvent.click(cardOf(section, 'New Regime'));
    expect(screen.queryByTestId('regime-request-current')).not.toBeInTheDocument();
  });

  it('while a request waits for HR the other card is off, says so, and does not start a second request', async () => {
    arrange({ declaration: { regime: 'NEW_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME'),
      requests: [{ id: 9, status: 'PENDING', requestedRegime: 'OLD_REGIME', createdAt: '2026-10-05T12:14:09Z' }] });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await screen.findByTestId('regime-pending');

    const old = cardOf(section, 'Old Regime');
    expect(old).toBeDisabled();
    expect(old).toHaveTextContent('Request waiting for HR');
    fireEvent.click(old);
    expect(screen.queryByTestId('regime-request-current')).not.toBeInTheDocument();
  });

  it('a save refused because HR changed the regime meanwhile re-reads the regime (not the amounts) and the next save goes out under the new one', async () => {
    arrange({ declaration: { regime: 'NEW_REGIME', updatedAt: UPDATED }, status: statusOf('NEW_REGIME'),
      laterStatus: statusOf('OLD_REGIME') });
    api.put.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Your tax regime is currently the Old Regime, and only HR can change it.' } } });
    render(<TaxDeclarationPage />);
    const section = await regimeSection();
    await waitFor(() => expect(within(section).getByText('✓ Selected').closest('button')).toHaveTextContent('New Regime'));
    const declarationLoads = () => api.get.mock.calls.filter(([url]) => url.startsWith('/tax-declaration/EMP-1') && !url.includes('regime-status')).length;
    const loadsBefore = declarationLoads();

    fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      'Your tax regime is currently the Old Regime, and only HR can change it.', expect.anything()));
    await waitFor(() => expect(within(section).getByText('✓ Selected').closest('button')).toHaveTextContent('Old Regime'));
    expect(declarationLoads()).toBe(loadsBefore);                    // what was typed is not thrown away by a reload

    fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    expect(api.put.mock.calls[1][1].regime).toBe('OLD_REGIME');
  });
});


// An amount above its section's limit - or a negative one - is an ERROR, not something the tax quietly counts only up to the limit: the
// box turns red and says which limit and what was entered, Save sends nothing and says so, and the same is refused by the server.
// The limits are the server's own (the figures its save enforces), not numbers written into the page.
describe('TaxDeclarationPage — an amount above its limit, or negative, is an error and is not saved', () => {
  // as the server answers for an employee on ₹75,000 a month: the tax limits, and for rent, 80E and other deductions (which the law
  // gives no limit) the employee's own monthly / yearly salary
  const LIMITS = { section80c: 150000, section80d: 25000, nps80ccd: 50000, homeLoanInterest24b: 200000, hraRentPaid: 75000,
    section80e: 900000, otherDeductions: 900000, employerNps80ccd2: 36000 };
  const SALARY_BASED = { hraRentPaid: 'MONTHLY', section80e: 'YEARLY', otherDeductions: 'YEARLY' };
  const UPDATED = '2026-10-01T04:35:00Z';
  const arrange = ({ regime = 'OLD_REGIME', limits = LIMITS, salaryBased = SALARY_BASED, declaration = {} } = {}) => {
    api.get.mockImplementation((url) => {
      if (url.includes('regime-status')) return Promise.resolve({ data: { regime, history: [], pendingRequest: null, message: '' } });
      if (url.startsWith('/employee/regime-change-requests')) return Promise.resolve({ data: { data: [] } });
      if (url.endsWith('/limits')) return limits ? Promise.resolve({ data: { limits, salaryBased, employerNpsPctOfBasic: 10 } }) : Promise.reject(new Error('limits unavailable'));
      if (url.startsWith('/tax-declaration/EMP-1')) return Promise.resolve({ data: { regime, updatedAt: UPDATED, ...declaration } });
      return Promise.resolve({ data: null });
    });
    api.post.mockResolvedValue({ data: null });
    api.put.mockResolvedValue({ data: { regime, updatedAt: '2026-10-02T04:35:00Z' } });
  };
  beforeEach(() => { vi.clearAllMocks(); });

  // the page is ready once the boxes are there and the limits have arrived (they show as "Max ₹..." beside the box)
  const ready = async (regime = 'OLD_REGIME') => {
    if (regime === 'OLD_REGIME') { await screen.findByText(/Investment Declarations/); await screen.findByText('Max ₹1,50,000'); }
    else { await screen.findByText('Employer NPS Contribution'); await screen.findByText('Max ₹36,000'); }
  };
  const box = (name) => document.querySelector(`input[name="${name}"]`);
  const type = (name, value) => fireEvent.change(box(name), { target: { name, value: String(value) } });
  const save = () => fireEvent.click(screen.getByRole('button', { name: /Save Declaration/ }));
  const errorsShown = () => screen.queryAllByTestId('field-error').map((e) => e.textContent);

  const CAPPED = [
    ['section80c', 150000, 'Section 80C', '₹1,50,000', '₹1,50,001'],
    ['section80d', 25000, 'Section 80D (health insurance)', '₹25,000', '₹25,001'],
    ['nps80ccd', 50000, 'NPS - Section 80CCD(1B)', '₹50,000', '₹50,001'],
    ['homeLoanInterest24b', 200000, 'Home loan interest - 24(b)', '₹2,00,000', '₹2,00,001'],
  ];

  it.each(CAPPED)('%s: at the limit it saves; one rupee above it is an error and nothing is sent', async (name, cap, label, limitText, enteredText) => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();

    type(name, cap);
    expect(errorsShown()).toEqual([]);
    save();
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][1][name]).toBe(cap);

    api.put.mockClear(); toast.error.mockClear();
    type(name, cap + 1);
    expect(errorsShown()).toEqual([`${label} can be at most ${limitText} - you entered ${enteredText}.`]);
    expect(box(name)).toHaveAttribute('aria-invalid', 'true');
    save();
    expect(api.put).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(`${label} can be at most ${limitText} - you entered ${enteredText}. Nothing was saved.`, expect.anything());
    expect(screen.getByTestId('declaration-blocked')).toBeInTheDocument();
  });

  const NEGATIVE = [
    ['section80c', 'Section 80C'], ['section80d', 'Section 80D (health insurance)'], ['hraRentPaid', 'Monthly rent paid'],
    ['nps80ccd', 'NPS - Section 80CCD(1B)'], ['homeLoanInterest24b', 'Home loan interest - 24(b)'],
    ['section80e', 'Education loan interest - 80E'], ['otherDeductions', 'Other deductions'],
  ];
  it.each(NEGATIVE)('%s: a negative amount is an error and nothing is sent', async (name, label) => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();

    type(name, -5000);

    expect(errorsShown()).toEqual([`${label}: Investment amount cannot be negative - you entered -₹5,000.`]);
    save();
    expect(api.put).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(`${label}: Investment amount cannot be negative - you entered -₹5,000. Nothing was saved.`, expect.anything());
  });

  const SALARY_CEILINGS = [
    ['hraRentPaid', 75000, '₹75,000', '₹75,001',
      "Monthly rent paid cannot be more than your monthly salary of ₹75,000 - you entered ₹75,001. Enter one month's rent."],
    ['section80e', 900000, '₹9,00,000', '₹9,00,001',
      'Education loan interest - 80E cannot be more than your yearly salary of ₹9,00,000 - you entered ₹9,00,001.'],
    ['otherDeductions', 900000, '₹9,00,000', '₹9,00,001',
      'Other deductions cannot be more than your yearly salary of ₹9,00,000 - you entered ₹9,00,001.'],
  ];
  it.each(SALARY_CEILINGS)('%s: the law gives it no limit, so it is held to the employee\'s own salary - at the ceiling it saves, one rupee above is an error and nothing is sent',
    async (name, ceiling, _shown, _entered, message) => {
      arrange();
      render(<TaxDeclarationPage />);
      await ready();

      type(name, ceiling);
      expect(errorsShown()).toEqual([]);
      save();
      await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));

      api.put.mockClear(); toast.error.mockClear();
      type(name, ceiling + 1);
      expect(errorsShown()).toEqual([message]);
      expect(box(name)).toHaveAttribute('aria-invalid', 'true');
      save();
      expect(api.put).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(`${message} Nothing was saved.`, expect.anything());
      expect(screen.getByTestId('declaration-blocked')).toBeInTheDocument();
    });

  it('a year\'s rent typed into the monthly rent box is caught, with what the box wants', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();

    type('hraRentPaid', 180000);                                                  // 15,000 a month x 12

    expect(errorsShown()).toEqual([expect.stringContaining("Enter one month's rent.")]);
  });

  it('with no pay on record there is no ceiling to show or check for rent, 80E and other deductions - only negatives are refused', async () => {
    arrange({ limits: { ...LIMITS, hraRentPaid: null, section80e: null, otherDeductions: null }, salaryBased: {} });
    render(<TaxDeclarationPage />);
    await ready();

    for (const name of ['hraRentPaid', 'section80e', 'otherDeductions']) type(name, 99999999);
    expect(errorsShown()).toEqual([]);
    expect(screen.getByText('No upper limit')).toBeInTheDocument();
    save();
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
  });

  it('every box that is wrong is flagged at once, the toast lists them all, and the first one is focused', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();

    type('section80c', 200000);
    type('section80d', 40000);
    type('otherDeductions', -1);
    save();

    expect(errorsShown()).toEqual([
      'Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.',
      'Section 80D (health insurance) can be at most ₹25,000 - you entered ₹40,000.',
      'Other deductions: Investment amount cannot be negative - you entered -₹1.',
    ]);
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Section 80C.*Section 80D.*Other deductions.*Nothing was saved\.$/), expect.anything());
    expect(document.activeElement).toBe(box('section80c'));
    expect(screen.getByTestId('declaration-blocked')).toHaveTextContent('amounts marked in red');
    expect(api.put).not.toHaveBeenCalled();
  });

  it('putting an amount right clears its error and lets the save through, with the corrected figure', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();
    type('section80c', 200000);
    expect(errorsShown()).toHaveLength(1);

    type('section80c', 150000);

    expect(errorsShown()).toEqual([]);
    expect(screen.queryByTestId('declaration-blocked')).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][1].section80c).toBe(150000);
  });

  it('a declaration already saved above the limit (as the old page allowed) shows the error on load and cannot be saved again as it is', async () => {
    arrange({ declaration: { section80c: '200000.00' } });
    render(<TaxDeclarationPage />);
    await ready();

    expect(errorsShown()).toEqual(['Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.']);
    save();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('the limits are the server\'s: the heading, hints and check all follow a limit that was changed in the tax configuration', async () => {
    arrange({ limits: { ...LIMITS, section80c: 200000, section80d: 50000, section80e: 300000 }, salaryBased: { hraRentPaid: 'MONTHLY', otherDeductions: 'YEARLY' } });
    render(<TaxDeclarationPage />);
    await screen.findByText('Section 80C (Annual, max ₹2,00,000)');

    expect(screen.getByText('Section 80C (Annual, max ₹2,00,000)')).toBeInTheDocument();
    expect(screen.getByText('Annual premium paid, max ₹50,000')).toBeInTheDocument();
    expect(screen.getByText('Annual interest paid on the education loan, max ₹3,00,000')).toBeInTheDocument();
    type('section80c', 200000);
    expect(errorsShown()).toEqual([]);
    type('section80c', 200001);
    expect(errorsShown()).toEqual(['Section 80C can be at most ₹2,00,000 - you entered ₹2,00,001.']);
  });

  it('the headings and hints state each box\'s ceiling, and say when it is the employee\'s salary because the law gives no limit', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();

    expect(screen.getByText('Section 80C (Annual, max ₹1,50,000)')).toBeInTheDocument();
    expect(screen.getByText('Annual premium paid, max ₹25,000')).toBeInTheDocument();
    expect(screen.getByText('Additional NPS contribution, max ₹50,000')).toBeInTheDocument();
    expect(screen.getByText('Annual interest paid on home loan, max ₹2,00,000')).toBeInTheDocument();
    expect(screen.getByText('Actual monthly house rent you pay, up to your monthly salary (₹75,000)')).toBeInTheDocument();
    expect(screen.getByText('No legal limit - up to your yearly salary (₹9,00,000)')).toBeInTheDocument();
    expect(screen.getByText('Up to your yearly salary (₹9,00,000)')).toBeInTheDocument();
    expect(screen.getByText('Max ₹75,000')).toBeInTheDocument();                    // the rent box
  });

  it('an 80E cap set in the tax configuration is shown and worded as a limit, not as the salary', async () => {
    arrange({ limits: { ...LIMITS, section80e: 300000 }, salaryBased: { hraRentPaid: 'MONTHLY', otherDeductions: 'YEARLY' } });
    render(<TaxDeclarationPage />);
    await ready();

    expect(screen.getByText('Annual interest paid on the education loan, max ₹3,00,000')).toBeInTheDocument();
    type('section80e', 300001);
    expect(errorsShown()).toEqual(['Education loan interest - 80E can be at most ₹3,00,000 - you entered ₹3,00,001.']);
  });

  it('New Regime: employer NPS above its limit is an error; at the limit it saves; hidden Old-regime figures do not matter', async () => {
    arrange({ regime: 'NEW_REGIME', declaration: { section80c: '900000.00' } });   // a stale Old-regime figure the page does not show
    render(<TaxDeclarationPage />);
    await ready('NEW_REGIME');
    expect(screen.getByText('Up to 10% of your basic salary - for you, ₹36,000 a year')).toBeInTheDocument();

    type('employerNps80ccd2', 36001);
    expect(errorsShown()).toEqual(['Employer NPS contribution - 80CCD(2) can be at most ₹36,000 - you entered ₹36,001.']);
    save();
    expect(api.put).not.toHaveBeenCalled();

    type('employerNps80ccd2', 36000);
    expect(errorsShown()).toEqual([]);
    save();
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][1].regime).toBe('NEW_REGIME');
  });

  it('when the page cannot read the limits it can still catch a negative, and the server\'s refusal of an amount is shown next to that box', async () => {
    arrange({ limits: null });
    api.put.mockRejectedValue({ response: { status: 400, data: {
      message: 'Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000. Nothing was saved.',
      errors: { section80c: 'Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.' } } } });
    render(<TaxDeclarationPage />);
    await screen.findByText(/Investment Declarations/);
    expect(screen.queryByText(/^Max ₹/)).not.toBeInTheDocument();                  // no limit to show

    type('otherDeductions', -10);
    expect(errorsShown()).toEqual(['Other deductions: Investment amount cannot be negative - you entered -₹10.']);
    type('otherDeductions', 0);

    type('section80c', 200000);
    expect(errorsShown()).toEqual([]);                                               // the page cannot tell, the server will
    save();

    await waitFor(() => expect(errorsShown()).toEqual(['Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.']));
    expect(toast.error).toHaveBeenCalledWith('Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000. Nothing was saved.', expect.anything());
    expect(box('section80c')).toHaveAttribute('aria-invalid', 'true');

    type('section80c', 150000);                                                      // editing the box withdraws the old refusal
    expect(errorsShown()).toEqual([]);
  });

  it('an error from the server for one box is not cleared by editing a different box', async () => {
    arrange({ limits: null });
    api.put.mockRejectedValue({ response: { status: 400, data: { message: 'x', errors: { section80c: 'Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.' } } } });
    render(<TaxDeclarationPage />);
    await screen.findByText(/Investment Declarations/);
    type('section80c', 200000);
    save();
    await waitFor(() => expect(errorsShown()).toHaveLength(1));

    type('section80d', 1000);

    expect(errorsShown()).toHaveLength(1);
  });

  it('once the server accepts a save, the refusal it gave earlier is gone', async () => {
    arrange({ limits: null });
    api.put.mockRejectedValueOnce({ response: { status: 400, data: { message: 'x', errors: { section80c: 'Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.' } } } });
    render(<TaxDeclarationPage />);
    await screen.findByText(/Investment Declarations/);
    type('section80c', 200000);
    save();
    await waitFor(() => expect(errorsShown()).toHaveLength(1));

    save();                                                                          // the server (e.g. a raised limit) takes it this time

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(errorsShown()).toEqual([]);
  });

  it('a successful save leaves no error behind', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();
    type('section80c', 100000);

    save();

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(errorsShown()).toEqual([]);
    expect(screen.queryByTestId('declaration-blocked')).not.toBeInTheDocument();
  });

  // BUG-003 (UI-EMP-TAX-003): the number box took "e" (and "+"), and Firefox lets letters be typed into it.
  it('refuses e / E / + keystrokes in an amount box', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();
    for (const key of ['e', 'E', '+']) {
      expect(fireEvent.keyDown(box('section80c'), { key })).toBe(false);   // false = preventDefault was called
    }
    expect(fireEvent.keyDown(box('section80c'), { key: '5' })).toBe(true);
    expect(fireEvent.keyDown(box('section80c'), { key: '-' })).toBe(true); // still allowed: it gets the negative-amount error
  });

  it('keeps the previous value when "1e5" is pasted', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();
    type('section80c', 5000);
    type('section80c', '1e5');
    expect(box('section80c').value).toBe('5000');
  });

  it('says "Please enter a valid number." and refuses to save when the browser holds text it cannot read as a number', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();
    const input = box('section80c');
    type('section80c', 5000);                                   // so clearing it below is a real change
    Object.defineProperty(input, 'validity', { value: { badInput: true }, configurable: true });
    type('section80c', '');
    expect(screen.getByTestId('field-invalid')).toHaveTextContent('Please enter a valid number.');
    save();
    expect(api.put).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Please enter a valid number.');

    Object.defineProperty(input, 'validity', { value: { badInput: false }, configurable: true });
    type('section80c', 1000);
    expect(screen.queryByTestId('field-invalid')).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
  });

  it('a negative amount never reaches the live preview (it is floored at 0 there)', async () => {
    arrange();
    render(<TaxDeclarationPage />);
    await ready();
    type('section80c', -5000);
    await waitFor(() => {
      const sent = api.post.mock.calls.filter(c => c[0] === '/tax-declaration/calculate').map(c => c[1].section80c);
      expect(sent.length).toBeGreaterThan(0);
      expect(sent.every(v => v >= 0)).toBe(true);
    }, { timeout: 3000 });
  });
});
