import { describe, it, expect } from 'vitest';
import { AMOUNT_BOXES, amountErrors, maxText, rupees } from './declarationLimits';

const LIMITS = { section80c: 150000, section80d: 25000, nps80ccd: 50000, homeLoanInterest24b: 200000, section80e: null, employerNps80ccd2: 36000 };

describe('rupees', () => {
  it.each([
    [0, '₹0'], [999, '₹999'], [1000, '₹1,000'], [150000, '₹1,50,000'], [1234567, '₹12,34,567'], [10000000, '₹1,00,00,000'],
    [-5000, '-₹5,000'], [150000.5, '₹1,50,000.50'], [0.75, '₹0.75'],
  ])('%s is written %s', (n, text) => { expect(rupees(n)).toBe(text); });
});

describe('maxText', () => {
  it('writes the limit after a heading or hint, and nothing when there is none', () => {
    expect(maxText(150000)).toBe(', max ₹1,50,000');
    expect(maxText(null)).toBe('');
    expect(maxText(undefined)).toBe('');
  });
});

describe('amountErrors', () => {
  it('has nothing to say about an empty form, or amounts at their limits', () => {
    expect(amountErrors({}, 'OLD_REGIME', LIMITS)).toEqual({});
    expect(amountErrors({ section80c: '150000', section80d: 25000, nps80ccd: '50000', homeLoanInterest24b: '200000' }, 'OLD_REGIME', LIMITS)).toEqual({});
  });

  it('says which box, the limit and what was entered when an amount is above its limit', () => {
    expect(amountErrors({ section80c: '200000' }, 'OLD_REGIME', LIMITS)).toEqual({
      section80c: 'Section 80C can be at most ₹1,50,000 - you entered ₹2,00,000.',
    });
  });

  it('refuses a negative amount in any Old-regime box, limit or no limit', () => {
    for (const { name, label } of AMOUNT_BOXES.OLD_REGIME) {
      expect(amountErrors({ [name]: '-1' }, 'OLD_REGIME', LIMITS)).toEqual({ [name]: `${label}: Investment amount cannot be negative - you entered -₹1.` });
    }
  });

  it('lets a box with no ceiling take any amount (no pay on record, so nothing to measure against)', () => {
    expect(amountErrors({ section80e: '999999999', otherDeductions: '999999999', hraRentPaid: '999999999' }, 'OLD_REGIME', LIMITS)).toEqual({});
  });

  it('holds rent to one month\'s salary and 80E / other deductions to a year\'s, saying so, and what the rent box wants', () => {
    const limits = { ...LIMITS, hraRentPaid: 75000, section80e: 900000, otherDeductions: 900000 };
    const basis = { hraRentPaid: 'MONTHLY', section80e: 'YEARLY', otherDeductions: 'YEARLY' };

    expect(amountErrors({ hraRentPaid: '75000', section80e: '900000', otherDeductions: '900000' }, 'OLD_REGIME', limits, basis)).toEqual({});
    expect(amountErrors({ hraRentPaid: '180000', section80e: '900001', otherDeductions: '1000000' }, 'OLD_REGIME', limits, basis)).toEqual({
      hraRentPaid: "Monthly rent paid cannot be more than your monthly salary of ₹75,000 - you entered ₹1,80,000. Enter one month's rent.",
      section80e: 'Education loan interest - 80E cannot be more than your yearly salary of ₹9,00,000 - you entered ₹9,00,001.',
      otherDeductions: 'Other deductions cannot be more than your yearly salary of ₹9,00,000 - you entered ₹10,00,000.',
    });
  });

  it('words a ceiling as a limit unless the server says it is the salary (an 80E cap from the tax configuration)', () => {
    const limits = { ...LIMITS, section80e: 300000 };
    expect(amountErrors({ section80e: '300001' }, 'OLD_REGIME', limits, { hraRentPaid: 'MONTHLY' })).toEqual({
      section80e: 'Education loan interest - 80E can be at most ₹3,00,000 - you entered ₹3,00,001.',
    });
    expect(amountErrors({ section80e: '300001' }, 'OLD_REGIME', limits)).toEqual({
      section80e: 'Education loan interest - 80E can be at most ₹3,00,000 - you entered ₹3,00,001.',
    });
  });

  it('does not check the three salary-based boxes under the New regime', () => {
    const limits = { ...LIMITS, hraRentPaid: 75000, section80e: 900000, otherDeductions: 900000 };
    expect(amountErrors({ hraRentPaid: '999999', section80e: '99999999', otherDeductions: '99999999' }, 'NEW_REGIME', limits,
      { hraRentPaid: 'MONTHLY', section80e: 'YEARLY', otherDeductions: 'YEARLY' })).toEqual({});
  });

  it('reports every box that is wrong, in page order', () => {
    const e = amountErrors({ homeLoanInterest24b: '300000', section80c: '150001', nps80ccd: '60000' }, 'OLD_REGIME', LIMITS);
    expect(Object.keys(e)).toEqual(['section80c', 'nps80ccd', 'homeLoanInterest24b']);
  });

  it('checks only the boxes of the regime given', () => {
    expect(amountErrors({ section80c: '900000', employerNps80ccd2: '50000' }, 'NEW_REGIME', LIMITS)).toEqual({
      employerNps80ccd2: 'Employer NPS contribution - 80CCD(2) can be at most ₹36,000 - you entered ₹50,000.',
    });
    expect(amountErrors({ section80c: '900000', employerNps80ccd2: '50000' }, 'OLD_REGIME', LIMITS)).toEqual({
      section80c: 'Section 80C can be at most ₹1,50,000 - you entered ₹9,00,000.',
    });
  });

  it('while the limits are not known it can still tell a negative, and nothing else', () => {
    expect(amountErrors({ section80c: '999999', otherDeductions: '-2' }, 'OLD_REGIME', null)).toEqual({
      otherDeductions: 'Other deductions: Investment amount cannot be negative - you entered -₹2.',
    });
  });

  it('treats a blank, zero or unreadable box as zero', () => {
    expect(amountErrors({ section80c: '', section80d: undefined, nps80ccd: 'abc', homeLoanInterest24b: 0 }, 'OLD_REGIME', LIMITS)).toEqual({});
  });

  it('shows paise as paise', () => {
    expect(amountErrors({ section80d: '25000.5' }, 'OLD_REGIME', LIMITS)).toEqual({
      section80d: 'Section 80D (health insurance) can be at most ₹25,000 - you entered ₹25,000.50.',
    });
  });

  it('knows the boxes of both regimes', () => {
    expect(AMOUNT_BOXES.OLD_REGIME.map((b) => b.name)).toEqual(
      ['section80c', 'section80d', 'hraRentPaid', 'nps80ccd', 'homeLoanInterest24b', 'section80e', 'otherDeductions']);
    expect(AMOUNT_BOXES.NEW_REGIME.map((b) => b.name)).toEqual(['employerNps80ccd2']);
  });
});
