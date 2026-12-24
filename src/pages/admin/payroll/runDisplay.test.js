import { describe, it, expect } from 'vitest';
import { payPeriodOf, runStatusLabel, dayAfter, dayLabel, maskId, todayText, isBeforePayDate } from './runDisplay';

describe('payPeriodOf — which month the report and bank-file downloads are for', () => {
  it('uses the pay date, read as text so a zone behind UTC cannot move it to the day before', () => {
    expect(payPeriodOf({ payDate: '2026-08-31', periodLabel: 'AUG 2026' })).toEqual({ month: 'August', year: 2026 });
    expect(payPeriodOf({ payDate: '2026-12-01' })).toEqual({ month: 'December', year: 2026 });
  });

  it('reads an abbreviated label like "AUG 2026" when there is no pay date (the old code could not, and fell back to today)', () => {
    expect(payPeriodOf({ periodLabel: 'AUG 2026' }, new Date(2030, 0, 15))).toEqual({ month: 'August', year: 2026 });
    expect(payPeriodOf({ periodLabel: 'Sep 2026' }, new Date(2030, 0, 15))).toEqual({ month: 'September', year: 2026 });
    expect(payPeriodOf({ periodLabel: 'JANUARY 2027' }, new Date(2030, 5, 15))).toEqual({ month: 'January', year: 2027 });
  });

  it('then the month the cycle ends in, and only then today', () => {
    expect(payPeriodOf({ cycleEnd: '2026-10-20' }, new Date(2030, 0, 15))).toEqual({ month: 'October', year: 2026 });
    expect(payPeriodOf({}, new Date(2030, 2, 9))).toEqual({ month: 'March', year: 2030 });
    expect(payPeriodOf(null, new Date(2030, 2, 9))).toEqual({ month: 'March', year: 2030 });
  });
});

describe('runStatusLabel', () => {
  it('says a status in words, and never shows the raw name', () => {
    expect(runStatusLabel('PAID')).toBe('Paid');
    expect(runStatusLabel('PAYMENT_INITIATED')).toBe('Payment initiated');
    expect(runStatusLabel('MANAGER_REVIEW')).toBe('Manager approval');
    expect(runStatusLabel(undefined)).toBe('—');
    expect(runStatusLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});

describe('dates and ids', () => {
  it('dayAfter gives the day a cycle ends plus one, across a month end', () => {
    expect(dayAfter('2026-08-20')).toBe('21 Aug 2026');
    expect(dayAfter('2026-12-31')).toBe('1 Jan 2027');
    expect(dayAfter('')).toBeNull();
  });
  it('dayLabel writes a date without a zone', () => {
    expect(dayLabel('2026-08-31')).toBe('31 Aug 2026');
    expect(dayLabel(null)).toBe('—');
  });
  it('maskId hides the middle of a PAN and all of a short value', () => {
    expect(maskId('ABCDE1234F')).toBe('ABC••••34F');
    expect(maskId('EMP1')).toBe('••••');
    expect(maskId('')).toBe('');
  });
});

describe("isBeforePayDate — payslips go out on the pay date (the last working day)", () => {
  it("is early before the pay date, and not on it or after it", () => {
    const run = { payDate: "2026-08-31" };
    expect(isBeforePayDate(run, "2026-08-30")).toBe(true);
    expect(isBeforePayDate(run, "2026-08-31")).toBe(false);
    expect(isBeforePayDate(run, "2026-09-01")).toBe(false);
  });
  it("is never early when the run has no usable pay date", () => {
    expect(isBeforePayDate({}, "2026-08-01")).toBe(false);
    expect(isBeforePayDate(null, "2026-08-01")).toBe(false);
    expect(isBeforePayDate({ payDate: "soon" }, "2026-08-01")).toBe(false);
  });
  it("todayText is the local date as year-month-day", () => {
    expect(todayText(new Date(2026, 7, 5))).toBe("2026-08-05");
    expect(todayText(new Date(2026, 11, 31))).toBe("2026-12-31");
  });
});
