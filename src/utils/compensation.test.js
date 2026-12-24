import { describe, it, expect } from 'vitest';
import {
  parseRupees, percentUp, monthlyChange, raiseProblem, chronological, paymentMonths, firstPayable,
  defaultMonth, raiseMonthNote, requestStatus, requestKindLabel, adjustmentTypeLabel, MAX_ANNUAL_CTC, payMonthOption, joinMonths,
  ordinal, yearlyUse, firstMonthOfNextYear, typesOfKind, typeSummary, raiseRange, paymentRange, paymentRangeProblem, rangeInRupees,
  requestTypeLabel, relatesText, SKIPPED_SALARY, arrearsWithSkipped,
} from './compensation';

// What the server lists for 18-Oct-2026: AUG and SEP are signed off, OCT is being reviewed, NOV has no run yet. Newest first.
const month = (label, cycleStart, over = {}) => ({ label, cycleStart, payable: true, current: false, past: false, ...over });
const MONTHS = [
  month('DEC 2026', '2026-11-21'),
  month('NOV 2026', '2026-10-21'),
  month('OCT 2026', '2026-09-21', { current: true, runStatus: 'MANAGER_REVIEW' }),
  month('SEP 2026', '2026-08-21', { payable: false, past: true, runStatus: 'PAID' }),
  month('AUG 2026', '2026-07-21', { payable: false, past: true, runStatus: 'PAID' }),
];

describe('parseRupees', () => {
  it('reads plain and Indian-grouped numbers, with or without the rupee sign', () => {
    expect(parseRupees('900000')).toBe(900000);
    expect(parseRupees('9,00,000')).toBe(900000);
    expect(parseRupees('₹ 9,00,000')).toBe(900000);
    expect(parseRupees('12.5')).toBe(12.5);
  });

  it('says nothing for an empty box and NaN for text', () => {
    expect(parseRupees('')).toBeNull();
    expect(parseRupees('   ')).toBeNull();
    expect(parseRupees(null)).toBeNull();
    expect(parseRupees('lots')).toBeNaN();
    expect(parseRupees('1e5')).toBeNaN();
    expect(parseRupees('-5')).toBeNaN();
  });
});

describe('percentUp and monthlyChange', () => {
  it('works the raise out the way the server does: the new CTC\'s gross under the rule, less the gross paid now', () => {
    expect(percentUp('720000.00', 900000)).toBe('25.00');
    expect(percentUp(720000, 750000)).toBe('4.17');
    // 9,00,000 is 75,000 a month: 72,200 gross + 1,800 PF + 1,000; 7,20,000 is 57,200 gross
    expect(monthlyChange('720000.00', 900000)).toBe(15000);
    expect(monthlyChange(720000, 750000)).toBe(2500);
    // on the rule: a gross of 57,200 is a CTC of 7,20,000, so the new CTC's gross applies
    expect(monthlyChange(720000, 756000, '57200.00')).toBe(3000);
    // not yet re-worked to the rule (15,000 a month on a CTC of 2,00,000): 10% more CTC is 10% more gross, as the server sets it
    expect(monthlyChange(200000, 220000, '15000.00')).toBe(1500);
  });

  it('with no current CTC the whole new gross is the change', () => {
    expect(percentUp(0, 900000)).toBeNull();
    expect(percentUp('', 900000)).toBeNull();
    expect(monthlyChange(null, 900000)).toBe(72200);
  });
});

describe('raiseProblem', () => {
  const current = '720000.00';

  it('accepts any whole-rupee figure above today\'s, including over 20% and over 100%', () => {
    expect(raiseProblem(current, 900000)).toBe('');
    expect(raiseProblem(current, 720001)).toBe('');
    expect(raiseProblem(current, 1440000)).toBe('');
    expect(raiseProblem(current, 2160000)).toBe('');
    expect(raiseProblem(current, 9000000)).toBe('');
  });

  it('refuses a figure that is not a number, has paise, or is not higher', () => {
    expect(raiseProblem(current, NaN)).toMatch(/number/);
    expect(raiseProblem(current, null)).toMatch(/number/);
    expect(raiseProblem(current, 900000.5)).toMatch(/whole-rupee/);
    expect(raiseProblem(current, 720000)).toMatch(/higher/);
    expect(raiseProblem(current, 600000)).toMatch(/pay cut cannot be recorded/);
  });

  it('refuses an absurd CTC above 10 crore as a typing mistake', () => {
    expect(raiseProblem(current, MAX_ANNUAL_CTC)).toBe('');
    expect(raiseProblem(current, MAX_ANNUAL_CTC + 1)).toMatch(/looks like a typing mistake/);
  });
});

describe('pay months', () => {
  it('lists them oldest first', () => {
    expect(chronological(MONTHS).map((m) => m.label)).toEqual(['AUG 2026', 'SEP 2026', 'OCT 2026', 'NOV 2026', 'DEC 2026']);
    expect(chronological(undefined)).toEqual([]);
  });

  it('a payment can go to a month that is still open, and only those', () => {
    expect(paymentMonths(MONTHS).map((m) => m.label)).toEqual(['OCT 2026', 'NOV 2026', 'DEC 2026']);
  });

  it('the form opens on the earliest open month', () => {
    expect(defaultMonth(MONTHS).label).toBe('OCT 2026');
    expect(defaultMonth([])).toBeNull();
  });

  it('finds the first open month at or after a given cycle', () => {
    expect(firstPayable(MONTHS, '2026-07-21').label).toBe('OCT 2026');
    expect(firstPayable(MONTHS, '2026-10-21').label).toBe('NOV 2026');
    expect(firstPayable(MONTHS, '2027-01-21')).toBeNull();
  });

  it('a raise from a closed month says the paid months will become arrears, and when they are paid', () => {
    const aug = MONTHS.find((m) => m.label === 'AUG 2026');
    expect(raiseMonthNote(MONTHS, aug)).toBe(
      'AUG 2026 pay is already closed. The difference for the months already paid, from AUG 2026, will be worked out as arrears '
      + 'when HR approves the raise, and paid with OCT 2026 pay.');
  });

  it('with no open month to pay them in, the note stops at the approval instead of dangling', () => {
    const aug = MONTHS.find((m) => m.label === 'AUG 2026');
    const noneOpen = MONTHS.map((m) => ({ ...m, payable: false }));
    expect(raiseMonthNote(noneOpen, aug)).toBe(
      'AUG 2026 pay is already closed. The difference for the months already paid, from AUG 2026, will be worked out as arrears '
      + 'when HR approves the raise.');
  });

  it('a raise back to months OFPS never ran says they pay nothing, and still makes up the months that were run', () => {
    const months = [
      month('OCT 2026', '2026-09-21', { current: true, runStatus: 'MANAGER_REVIEW', state: 'OPEN' }),
      month('SEP 2026', '2026-08-21', { payable: false, past: true, runStatus: 'PAID', state: 'PAID' }),
      month('AUG 2026', '2026-07-21', { payable: false, past: true, runStatus: 'PAID', state: 'PAID' }),
      month('JUL 2026', '2026-06-21', { payable: false, past: true, state: 'NO_RUN' }),
      month('JUN 2026', '2026-05-21', { payable: false, past: true, state: 'NO_RUN' }),
    ];
    const jun = months.find((m) => m.label === 'JUN 2026');
    expect(raiseMonthNote(months, jun)).toBe(
      'No payroll was run in OFPS for JUN 2026 and JUL 2026, so the raise pays nothing for them. '
      + 'If they were paid at the old CTC elsewhere, add the difference by hand. '
      + 'AUG 2026 pay is already closed. The difference for the months already paid, from AUG 2026, will be worked out '
      + 'as arrears when HR approves the raise, and paid with OCT 2026 pay.');
  });

  it('one month with no run is "it", and with no run in any month from there on there are no arrears to promise', () => {
    const months = [
      month('OCT 2026', '2026-09-21', { current: true, state: 'OPEN' }),
      month('SEP 2026', '2026-08-21', { payable: false, past: true, state: 'NO_RUN' }),
    ];
    expect(raiseMonthNote(months, months[1])).toBe(
      'No payroll was run in OFPS for SEP 2026, so the raise pays nothing for it. If it was paid at the old CTC elsewhere, add the difference by hand.');
  });

  it('a month signed off but not yet confirmed paid is closed too, and gets arrears like a paid one', () => {
    const months = [
      month('OCT 2026', '2026-09-21', { current: true, state: 'OPEN' }),
      month('SEP 2026', '2026-08-21', { payable: false, past: true, runStatus: 'APPROVED', state: 'SIGNED_OFF' }),
    ];
    expect(raiseMonthNote(months, months[1])).toContain('SEP 2026 pay is already closed. The difference for the months already paid');
  });

  it('a raise from an open month has no note', () => {
    expect(raiseMonthNote(MONTHS, MONTHS[0])).toBe('');
    expect(raiseMonthNote(MONTHS, null)).toBe('');
  });
});

describe('requestStatus', () => {
  const base = { kind: 'BONUS', kindLabel: 'Bonus', payMonth: 'OCT 2026' };

  it('a request waiting for HR says so, whatever it is', () => {
    expect(requestStatus({ ...base, status: 'PENDING' })).toEqual({ label: 'Waiting for HR', tone: 'warning' });
    expect(requestStatus({ kind: 'INCREMENT', status: 'PENDING' })).toEqual({ label: 'Waiting for HR', tone: 'warning' });
  });

  it('an approved raise is simply approved', () => {
    expect(requestStatus({ kind: 'INCREMENT', status: 'APPROVED' })).toEqual({ label: 'Approved', tone: 'success' });
  });

  it('an approved payment says HR approved it and that it is queued: nothing is approved by a limit any more', () => {
    expect(requestStatus({ ...base, status: 'APPROVED' })).toEqual({ label: 'HR approved — queued for OCT 2026', tone: 'info' });
    // an old server's flag changes nothing: there is no approval by a limit to report
    expect(requestStatus({ ...base, status: 'APPROVED', autoApproved: true }).label).toBe('HR approved — queued for OCT 2026');
  });

  it('an approved payment whose month closed without it is flagged, not left looking queued', () => {
    expect(requestStatus({ ...base, status: 'APPROVED', missed: true }))
      .toEqual({ label: 'Missed — OCT 2026 is closed', tone: 'danger' });
  });

  it('a payment nobody decided before its month closed is flagged like a missed one, and a raise never is', () => {
    expect(requestStatus({ ...base, status: 'PENDING', missed: true }))
      .toEqual({ label: 'Missed — OCT 2026 is closed', tone: 'danger' });
    expect(requestStatus({ ...base, status: 'PENDING', missed: false }))
      .toEqual({ label: 'Waiting for HR', tone: 'warning' });
    expect(requestStatus({ ...base, kind: 'INCREMENT', status: 'PENDING', missed: true }))
      .toEqual({ label: 'Waiting for HR', tone: 'warning' });
  });

  it('a payment in a run, and the three endings', () => {
    expect(requestStatus({ ...base, status: 'APPLIED' })).toEqual({ label: 'In the OCT 2026 payroll run', tone: 'success' });
    expect(requestStatus({ ...base, status: 'REJECTED' })).toEqual({ label: 'Rejected', tone: 'danger' });
    expect(requestStatus({ ...base, status: 'CANCELLED' })).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });

  it('shows an unknown status as it came rather than hiding it', () => {
    expect(requestStatus({ status: 'SOMETHING_NEW' })).toEqual({ label: 'SOMETHING_NEW', tone: 'neutral' });
    expect(requestStatus(null)).toEqual({ label: '', tone: 'neutral' });
  });
});

describe('names', () => {
  it('a raise is a raise, anything else uses the server\'s label', () => {
    expect(requestKindLabel({ kind: 'INCREMENT', kindLabel: 'Salary increment' })).toBe('Raise');
    expect(requestKindLabel({ kind: 'PERFORMANCE_ALLOWANCE', kindLabel: 'Performance allowance' })).toBe('Performance allowance');
    expect(requestKindLabel({ kind: 'BONUS' })).toBe('BONUS');
  });

  it('the INCENTIVE line is called what the payslip column is called', () => {
    expect(adjustmentTypeLabel('INCENTIVE')).toBe('Performance allowance');
    expect(adjustmentTypeLabel('BONUS')).toBe('Bonus');
    expect(adjustmentTypeLabel('ARREARS')).toBe('Arrears');
    expect(adjustmentTypeLabel('OTHER')).toBe('OTHER');
  });
});

describe('payMonthOption', () => {
  it('an open month is just its name, with "(current)" on the current one', () => {
    expect(payMonthOption(month('NOV 2026', '2026-10-21'))).toBe('NOV 2026');
    expect(payMonthOption(month('OCT 2026', '2026-09-21', { current: true }))).toBe('OCT 2026 (current)');
  });

  it('says why a month is closed: paid, signed off, or never run', () => {
    expect(payMonthOption(month('AUG 2026', '2026-07-21', { payable: false, state: 'PAID' }))).toBe('AUG 2026 — already paid');
    expect(payMonthOption(month('SEP 2026', '2026-08-21', { payable: false, state: 'SIGNED_OFF' }))).toBe('SEP 2026 — signed off');
    expect(payMonthOption(month('JUN 2026', '2026-05-21', { payable: false, state: 'NO_RUN' }))).toBe('JUN 2026 — no payroll run');
  });

  it('a server that does not say why gets the old wording', () => {
    expect(payMonthOption(month('AUG 2026', '2026-07-21', { payable: false }))).toBe('AUG 2026 — already paid');
  });
});

describe('joinMonths', () => {
  it('reads as a list in a sentence', () => {
    expect(joinMonths(['NOV 2025'])).toBe('NOV 2025');
    expect(joinMonths(['NOV 2025', 'DEC 2025'])).toBe('NOV 2025 and DEC 2025');
    expect(joinMonths(['A 1', 'B 2', 'C 3'])).toBe('A 1, B 2 and C 3');
    expect(joinMonths([])).toBe('');
    expect(joinMonths(undefined)).toBe('');
  });
});

describe('ordinal', () => {
  it('reads 1st, 2nd, 3rd, 4th, and the teens as th', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(
      ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });
});

describe('yearlyUse', () => {
  const FY = month('NOV 2026', '2026-10-21', { financialYear: '2026-27' });

  it('says how many the person has in the year of the month chosen, and whether one more is not allowed', () => {
    expect(yearlyUse({ '2026-27': 1 }, FY, 2)).toEqual({ year: '2026-27', count: 1, max: 2, full: false });
    expect(yearlyUse({ '2026-27': 2 }, FY, 2)).toEqual({ year: '2026-27', count: 2, max: 2, full: true });
    expect(yearlyUse({ '2026-27': 3 }, FY, 2).full).toBe(true);
  });

  it('counts the year of the month, not another year', () => {
    const next = month('APR 2027', '2027-03-21', { financialYear: '2027-28' });
    expect(yearlyUse({ '2026-27': 2 }, next, 2)).toEqual({ year: '2027-28', count: 0, max: 2, full: false });
  });

  it('a limit of 0 or none is never full, and a month or counts the server did not send are treated as none', () => {
    expect(yearlyUse({ '2026-27': 5 }, FY, 0).full).toBe(false);
    expect(yearlyUse({ '2026-27': 5 }, FY, undefined).full).toBe(false);
    expect(yearlyUse(undefined, FY, 2)).toEqual({ year: '2026-27', count: 0, max: 2, full: false });
    expect(yearlyUse({ '2026-27': 2 }, null, 2)).toEqual({ year: '', count: 0, max: 2, full: false });
    expect(yearlyUse({ '2026-27': 2 }, month('X', '2026-10-21'), 2).full).toBe(false);
  });
});

describe('firstMonthOfNextYear', () => {
  it('is when the next one can start: the first listed month of a later financial year', () => {
    const months = [
      month('APR 2027', '2027-03-21', { financialYear: '2027-28' }),
      month('MAR 2027', '2027-02-21', { financialYear: '2026-27' }),
      month('MAY 2027', '2027-04-21', { financialYear: '2027-28' }),
      month('OCT 2026', '2026-09-21', { financialYear: '2026-27' }),
    ];
    expect(firstMonthOfNextYear(months, months[3]).label).toBe('APR 2027');
    expect(firstMonthOfNextYear(months, months[0])).toBeNull();
    expect(firstMonthOfNextYear(months, null)).toBeNull();
    expect(firstMonthOfNextYear(months, month('X', '2026-01-01'))).toBeNull();
  });
});

// ── the pay structure ──────────────────────────────────────────────────────────────────────────────────────────────

const TYPE = (code, kind, label, rangeText, limitText, over = {}) => ({ code, kind, label, rangeText, limitText, manual: true, ...over });
const STRUCTURE = {
  types: [
    TYPE('ANNUAL_INCREMENT', 'INCREMENT', 'Annual increment (appraisal)', '3% to 20% rise', 'once a year'),
    TYPE('SPOT_AWARD', 'BONUS', 'Spot award (recognition)', '₹1,000 to ₹10,000', '4 a year'),
    TYPE('FESTIVAL_BONUS', 'BONUS', 'Festival bonus (Diwali)', '₹2,000 to ₹25,000', 'once a year'),
    TYPE('QUARTERLY_PERFORMANCE_ALLOWANCE', 'PERFORMANCE_ALLOWANCE', 'Quarterly performance allowance', '₹1,500 to ₹15,000', '4 a year'),
    TYPE('ARREARS_SKIPPED_SALARY', 'ARREARS', 'Arrears: salary of a skipped month', '0.25 to 1 month of pay', '12 a year'),
    TYPE('ARREARS_INCREMENT', 'ARREARS', 'Arrears: raise difference for past months', '₹0 to ₹1,00,00,000', 'no yearly limit', { manual: false }),
  ],
};

describe('typesOfKind and typeSummary', () => {
  it('lists the pay types of one kind in the structure\'s order, and never one the system makes itself', () => {
    expect(typesOfKind(STRUCTURE, 'BONUS').map((t) => t.code)).toEqual(['SPOT_AWARD', 'FESTIVAL_BONUS']);
    expect(typesOfKind(STRUCTURE, 'ARREARS').map((t) => t.code)).toEqual(['ARREARS_SKIPPED_SALARY']);
    expect(typesOfKind(STRUCTURE, 'INCREMENT')).toHaveLength(1);
  });

  it('a structure that has not loaded has no types, rather than an error', () => {
    expect(typesOfKind(null, 'BONUS')).toEqual([]);
    expect(typesOfKind({}, 'BONUS')).toEqual([]);
  });

  it('says what a pay type allows in one line', () => {
    expect(typeSummary(STRUCTURE.types[1])).toBe('₹1,000 to ₹10,000, 4 a year');
    expect(typeSummary(undefined)).toBe('');
  });
});

describe('raiseProblem against a pay type', () => {
  const annual = STRUCTURE.types[0];
  const range = { newCtcLow: '741600.00', newCtcHigh: '864000.00' };

  it('accepts a raise inside the range, the least and the most included', () => {
    expect(raiseProblem(720000, 741600, annual, range)).toBe('');
    expect(raiseProblem(720000, 800000, annual, range)).toBe('');
    expect(raiseProblem(720000, 864000, annual, range)).toBe('');
  });

  it('says a raise is below the least or above the most, naming the pay type, its range and the rupees', () => {
    expect(raiseProblem(720000, 735000, annual, range))
      .toBe('A raise of 2.08% is below the least for Annual increment (appraisal): 3% to 20% rise, so at least ₹7,41,600.');
    expect(raiseProblem(720000, 900000, annual, range))
      .toBe('A raise of 25.00% is above the most for Annual increment (appraisal): 3% to 20% rise, so at most ₹8,64,000.');
  });

  it('the older checks come first, supports min-only or max-only bounds, and without a range any higher figure passes', () => {
    expect(raiseProblem(720000, 700000, annual, range)).toContain('must be higher');
    expect(raiseProblem(720000, 100000001, annual, range)).toContain('typing mistake');
    expect(raiseProblem(720000, 800000, annual, { newCtcLow: '741600.00' })).toBe('');
    expect(raiseProblem(720000, 735000, annual, { newCtcLow: '741600.00' })).toContain('below the least');
    expect(raiseProblem(720000, 900000, annual, null)).toBe('');
    expect(raiseProblem(720000, 900000)).toBe('');
  });

  it('finds the range the server worked out for the person and the pay type', () => {
    const person = { ranges: { ANNUAL_INCREMENT: range, SPOT_AWARD: { low: '1000.00', high: '10000.00' } } };
    expect(raiseRange(person, annual)).toEqual(range);
    expect(raiseRange(person, STRUCTURE.types[1])).toBeNull();
    expect(raiseRange({}, annual)).toBeNull();
    expect(raiseRange(person, undefined)).toBeNull();
  });
});

describe('paymentRange and paymentRangeProblem', () => {
  const spot = STRUCTURE.types[1];
  const person = { ranges: { SPOT_AWARD: { low: '1000.00', high: '10000.00' } } };

  it('is the range the server worked out for this person and pay type, in rupees', () => {
    expect(paymentRange(person, spot)).toEqual({ low: 1000, high: 10000 });
    expect(paymentRange(person, STRUCTURE.types[2])).toBeNull();
    expect(paymentRange(person, undefined)).toBeNull();
  });

  it('for the salary of a skipped month it is that month\'s range, and nothing until a month is chosen', () => {
    const skipped = STRUCTURE.types[4];
    expect(skipped.code).toBe(SKIPPED_SALARY);
    expect(paymentRange(person, skipped)).toBeNull();
    expect(paymentRange(person, skipped, { least: '15000.00', most: '60000.00' })).toEqual({ low: 15000, high: 60000 });
  });

  it('says an amount is below the least or above the most, and says nothing inside the range or with nothing to compare', () => {
    const range = { low: 1000, high: 10000 };
    expect(paymentRangeProblem(1000, range, spot)).toBe('');
    expect(paymentRangeProblem(10000, range, spot)).toBe('');
    expect(paymentRangeProblem(999, range, spot)).toBe('Below the least for Spot award (recognition): at least ₹1,000.');
    expect(paymentRangeProblem(10001, range, spot)).toBe('Above the most for Spot award (recognition): at most ₹10,000.');
    expect(paymentRangeProblem(NaN, range, spot)).toBe('');
    expect(paymentRangeProblem(5, null, spot)).toBe('');
  });

  it('writes a range in rupees', () => {
    expect(rangeInRupees({ low: 36000, high: 144000 })).toBe('₹36,000 to ₹1,44,000');
    expect(rangeInRupees(null)).toBe('');
  });
});

describe('yearly use by pay type', () => {
  it('counts what the person has of THAT pay type in the year of the month chosen, against that type\'s own limit', () => {
    const FY = month('NOV 2026', '2026-10-21', { financialYear: '2026-27' });
    const usage = { SPOT_AWARD: { '2026-27': 3 }, FESTIVAL_BONUS: { '2026-27': 1 } };
    expect(yearlyUse(usage.SPOT_AWARD, FY, 4)).toEqual({ year: '2026-27', count: 3, max: 4, full: false });
    expect(yearlyUse(usage.FESTIVAL_BONUS, FY, 1)).toEqual({ year: '2026-27', count: 1, max: 1, full: true });
    expect(yearlyUse(usage.NOTHING, FY, 4)).toEqual({ year: '2026-27', count: 0, max: 4, full: false });
  });
});

describe('naming a request', () => {
  it('is named by its pay type, and by its kind when it has none', () => {
    expect(requestTypeLabel({ kind: 'BONUS', kindLabel: 'Bonus', payTypeLabel: 'Spot award (recognition)' })).toBe('Spot award (recognition)');
    expect(requestTypeLabel({ kind: 'BONUS', kindLabel: 'Bonus' })).toBe('Bonus');
    expect(requestTypeLabel({ kind: 'INCREMENT' })).toBe('Raise');
  });

  it('says which month or months arrears are for', () => {
    expect(relatesText({ relatesFrom: 'AUG 2026', relatesTo: 'AUG 2026' })).toBe('AUG 2026');
    expect(relatesText({ relatesFrom: 'AUG 2026', relatesTo: 'OCT 2026' })).toBe('AUG 2026 to OCT 2026');
    expect(relatesText({ relatesTo: 'AUG 2026' })).toBe('AUG 2026');
    expect(relatesText({})).toBe('');
    expect(relatesText(null)).toBe('');
  });
});

describe('arrearsWithSkipped', () => {
  // two paid months (APR 2026 in 2026-27 and MAR 2026 in 2025-26) worth 15,000 each, paid with OCT 2026 pay; FEB 2026 (2025-26) has no payroll
  const preview = {
    total: '30000.00', payFinancialYear: '2026-27', wholeMonthAmount: '75000.00',
    byFinancialYear: [{ financialYear: '2025-26', amount: '15000.00' }, { financialYear: '2026-27', amount: '15000.00' }],
    noRecordCycles: [{ cycleStart: '2026-01-21', payMonth: 'FEB 2026', financialYear: '2025-26' }],
  };

  it('with nothing chosen it is what the server said', () => {
    expect(arrearsWithSkipped(preview, [])).toEqual({
      total: 30000,
      byYear: [{ financialYear: '2025-26', amount: 15000, earlierYear: true }, { financialYear: '2026-27', amount: 15000, earlierYear: false }],
      earlier: 15000,
    });
  });

  it('each month chosen adds a whole month at the new pay, to the financial year of that month', () => {
    const r = arrearsWithSkipped(preview, ['2026-01-21']);
    expect(r.total).toBe(105000);
    expect(r.byYear).toEqual([
      { financialYear: '2025-26', amount: 90000, earlierYear: true },
      { financialYear: '2026-27', amount: 15000, earlierYear: false },
    ]);
    expect(r.earlier).toBe(90000);
  });

  it('a month that is not one of the choices adds nothing, and a year that had nothing yet appears when a month in it is chosen', () => {
    expect(arrearsWithSkipped(preview, ['2030-01-01']).total).toBe(30000);
    const onlyMissing = { ...preview, total: '0.00', byFinancialYear: [] };
    const r = arrearsWithSkipped(onlyMissing, ['2026-01-21']);
    expect(r.total).toBe(75000);
    expect(r.byYear).toEqual([{ financialYear: '2025-26', amount: 75000, earlierYear: true }]);
  });

  it('copes with a preview that has no years or no choices', () => {
    expect(arrearsWithSkipped(undefined, undefined)).toEqual({ total: 0, byYear: [], earlier: 0 });
    expect(arrearsWithSkipped({ total: '100.00' }, ['x']).total).toBe(100);
  });
});
