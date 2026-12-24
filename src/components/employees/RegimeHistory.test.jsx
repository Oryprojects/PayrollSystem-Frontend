import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RegimeHistory from './RegimeHistory';
import { regimeSince, regimeSinceLine, regimeWord } from './regimeHelpers';

// 12:14:09 UTC is 05:44 pm IST. Whatever zone the machine running the test is in, the screen says IST.
const history = [
  { id: 2, fromRegime: 'NEW_REGIME', toRegime: 'OLD_REGIME', changedAt: '2026-10-05T12:14:09Z',
    changedBy: 'hr.priya', source: 'REQUEST_APPROVED', reason: 'My 80C and rent make Old cheaper', note: 'Proofs seen' },
  { id: 1, fromRegime: 'OLD_REGIME', toRegime: 'NEW_REGIME', changedAt: '2026-03-12T04:30:00Z',
    changedBy: 'admin', source: 'HR_OVERRIDE', reason: 'Declared no investments', note: null },
];

describe('RegimeHistory', () => {
  it('lists every switch newest first with the moment it took effect in IST, who made it and why', () => {
    render(<RegimeHistory history={history} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('05 Oct 2026, 05:44 pm IST');
    expect(items[0]).toHaveTextContent('New Regime → Old Regime');
    expect(items[0]).toHaveTextContent('Request approved by HR');
    expect(items[0]).toHaveTextContent('by hr.priya');
    expect(items[0]).toHaveTextContent('Reason: My 80C and rent make Old cheaper');
    expect(items[0]).toHaveTextContent('HR note: Proofs seen');
    expect(items[1]).toHaveTextContent('12 Mar 2026, 10:00 am IST');
    expect(items[1]).toHaveTextContent('Changed directly by HR/Admin');
    expect(items[1]).not.toHaveTextContent('HR note');
  });

  it('is not grouped or filtered by financial year: switches from different years sit in one list', () => {
    render(<RegimeHistory history={history} />);
    expect(screen.queryByText(/FY|financial year/i)).not.toBeInTheDocument();
  });

  it('says so when no switch is on record', () => {
    render(<RegimeHistory history={[]} />);
    expect(screen.getByTestId('regime-history-empty')).toHaveTextContent('No regime switch on record yet');
  });

  it('copes with a missing history (older server, failed load)', () => {
    render(<RegimeHistory history={undefined} />);
    expect(screen.getByTestId('regime-history-empty')).toBeInTheDocument();
  });

  it('regimeSince is the newest switch in IST, or empty', () => {
    expect(regimeSince(history)).toBe('05 Oct 2026, 05:44 pm IST');
    expect(regimeSince([])).toBe('');
    expect(regimeSince(undefined)).toBe('');
  });

  it('regimeSince gives no date when the newest switch is not the regime in effect (the record was changed some other way)', () => {
    expect(regimeSince(history, 'OLD_REGIME')).toBe('05 Oct 2026, 05:44 pm IST');     // newest switch went to Old and Old is in effect
    expect(regimeSince(history, 'NEW_REGIME')).toBe('');                               // the record says New: that switch did not start it
  });

  it('regimeSinceLine: since when, or "no switch on record", or an honest note when the history and the record disagree', () => {
    const none = 'No switch on record';
    expect(regimeSinceLine(history, 'OLD_REGIME', none)).toBe('In effect since 05 Oct 2026, 05:44 pm IST');
    expect(regimeSinceLine([], 'OLD_REGIME', none)).toBe(none);
    expect(regimeSinceLine(undefined, 'NEW_REGIME', none)).toBe(none);
    const drift = regimeSinceLine(history, 'NEW_REGIME', none);
    expect(drift).toContain('latest recorded switch (05 Oct 2026, 05:44 pm IST, to the Old Regime)');
    expect(drift).toContain('not the regime in effect now');
    expect(drift).not.toContain('In effect since');
  });

  it('regimeWord', () => {
    expect(regimeWord('OLD_REGIME')).toBe('Old Regime');
    expect(regimeWord('NEW_REGIME')).toBe('New Regime');
  });
});
