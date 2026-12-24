import { describe, it, expect } from 'vitest';
import {
  INTERNSHIP_MONTHS, PROBATION_MONTHS, DEFAULT_INTERNSHIP_MONTHS, DEFAULT_PROBATION_MONTHS,
  monthsLabel, probationLabel, dayText, endOfPeriod, isIntern, probationLengthOf,
} from './employmentPeriods';

describe('the lengths on offer', () => {
  it('are the ones the server accepts, with 3 and 6 months as the defaults', () => {
    expect(INTERNSHIP_MONTHS).toEqual([1, 2, 3, 6, 9, 12]);
    expect(PROBATION_MONTHS).toEqual([0, 1, 2, 3, 6, 9, 12]);
    expect(DEFAULT_INTERNSHIP_MONTHS).toBe(3);
    expect(DEFAULT_PROBATION_MONTHS).toBe(6);
    expect(INTERNSHIP_MONTHS).toContain(DEFAULT_INTERNSHIP_MONTHS);
    expect(PROBATION_MONTHS).toContain(DEFAULT_PROBATION_MONTHS);
  });
});

describe('words for a length', () => {
  it('writes months, one month and nothing recorded', () => {
    expect(monthsLabel(3)).toBe('3 months');
    expect(monthsLabel(1)).toBe('1 month');
    expect(monthsLabel(null)).toBe('Not recorded');
    expect(monthsLabel(undefined)).toBe('Not recorded');
  });
  it('calls a probation of 0 "Not applicable", and nothing recorded "Not recorded"', () => {
    expect(probationLabel(0)).toBe('Not applicable');
    expect(probationLabel(6)).toBe('6 months');
    expect(probationLabel(null)).toBe('Not recorded');
  });
});

describe('dates', () => {
  it('dayText reads a date as text, and gives nothing for a non-date', () => {
    expect(dayText('2027-02-02')).toBe('2 Feb 2027');
    expect(dayText('2026-12-31T00:00:00')).toBe('31 Dec 2026');
    expect(dayText('')).toBe('');
    expect(dayText(null)).toBe('');
  });
  it('endOfPeriod adds months, across a year end, and falls back to the last day of a short month', () => {
    expect(endOfPeriod('2026-11-02', 3)).toBe('2027-02-02');
    expect(endOfPeriod('2026-08-31', 6)).toBe('2027-02-28');
    expect(endOfPeriod('2027-12-15', 12)).toBe('2028-12-15');
    expect(endOfPeriod('2028-01-31', 1)).toBe('2028-02-29');
    expect(endOfPeriod('', 3)).toBe('');
    expect(endOfPeriod('2026-11-02', null)).toBe('');
  });
});

describe('probationLengthOf reads a stored end date as a length on the list', () => {
  it('is the number of months when the end is exactly that long after joining', () => {
    expect(probationLengthOf('2026-11-02', '2027-05-02')).toBe('6');
    expect(probationLengthOf('2026-11-02', '2026-12-02')).toBe('1');
    expect(probationLengthOf('2026-11-02', '2027-11-02')).toBe('12');
    expect(probationLengthOf('2026-08-31', '2027-02-28')).toBe('6');   // a short month falls back to its last day, as it does on the server
    expect(probationLengthOf('2026-11-02', '2027-05-02T00:00:00')).toBe('6');
  });
  it('is "0", not applicable, when there is no end date', () => {
    expect(probationLengthOf('2026-11-02', null)).toBe('0');
    expect(probationLengthOf('2026-11-02', '')).toBe('0');
    expect(probationLengthOf(undefined, undefined)).toBe('0');
  });
  it('is "custom" for any other day, including a month count the list does not offer', () => {
    expect(probationLengthOf('2026-11-02', '2027-03-15')).toBe('custom');
    expect(probationLengthOf('2026-11-02', '2027-07-02')).toBe('custom');   // 8 months: not a length on the list
    expect(probationLengthOf('2026-11-02', '2027-08-02')).toBe('9');
  });
});

describe('isIntern follows the server rule', () => {
  it('an Intern employment type is an intern; Part-Time, Contract and Consultant are not, whatever the title', () => {
    expect(isIntern('Intern', 'Engineer')).toBe(true);
    expect(isIntern('intern', '')).toBe(true);
    expect(isIntern('Contract', 'Software Intern')).toBe(false);
    expect(isIntern('Part-Time', 'Intern')).toBe(false);
    expect(isIntern('Consultant', 'Intern')).toBe(false);
  });
  it('with Full-Time or no type, a designation that names an intern decides; "Internal Auditor" does not', () => {
    expect(isIntern('Full-Time', 'Software Intern')).toBe(true);
    expect(isIntern('', 'Summer Internship')).toBe(true);
    expect(isIntern(undefined, 'Interns Coordinator')).toBe(true);
    expect(isIntern('Full-Time', 'Internal Auditor')).toBe(false);
    expect(isIntern('Full-Time', 'Engineer')).toBe(false);
  });
});
