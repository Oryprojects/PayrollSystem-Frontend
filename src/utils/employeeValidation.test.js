import { describe, it, expect } from 'vitest';
import {
  validateName, validateEmail, validatePhone, validatePincode, validatePan, validateAadhaar,
  validateBankAccount, validateIfsc, validateUan, validateEsi, validatePfNumber,
  validateDateOfBirth, validateJoinDate, validateCtcAgainstGross, validateNotOwnReportingManager,
  sanitizeName, sanitizePhone, sanitizePan, sanitizeIfsc, sanitizeAadhaar,
  NAME_ERROR, EMAIL_ERROR, PHONE_ERROR, PAN_ERROR, AADHAAR_ERROR, BANK_ACCOUNT_ERROR, IFSC_ERROR,
  DOB_FUTURE_ERROR, MIN_AGE_ERROR,
} from './employeeValidation';

/** yyyy-mm-dd for "today minus N years, M months, D days" — used to pin the
 *  calendar-aware age boundary (a birthday that hasn't happened yet this year).
 *
 *  Formatted from the LOCAL date parts, not toISOString(): that converts to UTC first, so in the
 *  hours after local midnight (e.g. 00:00–09:00 in a UTC+9 zone, or 00:00–05:30 in India) the UTC
 *  date is still "yesterday" and the helper came out a day early — "one day short of 18" then
 *  became "exactly 18 today" and the test failed until the UTC date caught up. */
const isoYearsAgo = (years, months = 0, days = 0) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setMonth(d.getMonth() - months);
  d.setDate(d.getDate() - days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

describe('validateName', () => {
  it('accepts plain letters and spaces', () => {
    expect(validateName('Siva Kumar')).toBe('');
  });
  it('accepts hyphens and apostrophes', () => {
    expect(validateName("Mary-Jane D'Souza")).toBe('');
  });
  it('accepts exactly 35 characters', () => {
    expect(validateName('A'.repeat(35))).toBe('');
  });
  it('rejects 36 characters', () => {
    expect(validateName('A'.repeat(36))).toBe(NAME_ERROR);
  });
  it('rejects digits', () => {
    expect(validateName('Siva123')).toBe(NAME_ERROR);
  });
  it('rejects symbols', () => {
    expect(validateName('Siva@Kumar')).toBe(NAME_ERROR);
  });
  it('requires a value by default', () => {
    expect(validateName('')).toBe('Name is required');
  });
});

describe('sanitizeName (live keystroke/paste restriction)', () => {
  it('strips digits and symbols', () => {
    expect(sanitizeName('Siva123@Kumar')).toBe('SivaKumar');
  });
  it('truncates to 35 characters', () => {
    expect(sanitizeName('A'.repeat(50))).toHaveLength(35);
  });
});

describe('validateEmail', () => {
  it('accepts a lowercase @oryfolks.com address', () => {
    expect(validateEmail('siva.kumar@oryfolks.com')).toBe('');
  });
  it('rejects a non-oryfolks domain', () => {
    expect(validateEmail('siva@gmail.com')).toBe(EMAIL_ERROR);
  });
  it('rejects uppercase characters (case-sensitive domain match)', () => {
    expect(validateEmail('Siva@oryfolks.com')).toBe(EMAIL_ERROR);
  });
  it('accepts a single interior dot, underscore or plus tag', () => {
    expect(validateEmail('valid.name@oryfolks.com')).toBe('');
    expect(validateEmail('valid_name@oryfolks.com')).toBe('');
    expect(validateEmail('plus+tag@oryfolks.com')).toBe('');
  });

  // QA sweep, 2026-08-13: found via manual testing that `[a-z0-9._%+-]+` alone
  // never rejects a leading dot, a trailing dot, or consecutive dots — a value
  // like "..........hd.g@oryfolks.com" passed with no error shown.
  it('rejects a leading dot in the local part', () => {
    expect(validateEmail('.leading@oryfolks.com')).toBe(EMAIL_ERROR);
    expect(validateEmail('..........hd.g@oryfolks.com')).toBe(EMAIL_ERROR);
  });
  it('rejects a trailing dot in the local part', () => {
    expect(validateEmail('trailing.@oryfolks.com')).toBe(EMAIL_ERROR);
  });
  it('rejects consecutive dots in the local part', () => {
    expect(validateEmail('double..dot@oryfolks.com')).toBe(EMAIL_ERROR);
  });
});

describe('validatePhone', () => {
  it('accepts a 10-digit number starting with 6-9', () => {
    expect(validatePhone('9876543210')).toBe('');
    expect(validatePhone('6123456789')).toBe('');
  });
  it('rejects a number starting with 5', () => {
    expect(validatePhone('5123456789')).toBe(PHONE_ERROR);
  });
  it('rejects non-digit characters', () => {
    expect(validatePhone('98765ABCDE')).toBe(PHONE_ERROR);
  });
});

describe('sanitizePhone', () => {
  it('strips letters and caps at 10 digits', () => {
    expect(sanitizePhone('98765abc3210999')).toBe('9876532109');
  });

  // QA sweep, 2026-08-13: pasting a country-code-prefixed number with no separator
  // (a common copy-paste-from-contacts format) used to silently keep the WRONG
  // leading 10 digits — still 10 digits, still starting 6-9, so it looked valid.
  it('strips a leading +91/91 country code, keeping the real 10-digit number', () => {
    expect(sanitizePhone('+919876543210')).toBe('9876543210');
    expect(sanitizePhone('919876543210')).toBe('9876543210');
  });
  it('strips a leading trunk-prefix 0', () => {
    expect(sanitizePhone('09876543210')).toBe('9876543210');
  });
  it('falls back to keeping the first 10 digits for anything else (unchanged typing behavior)', () => {
    expect(sanitizePhone('123456789012')).toBe('1234567890');
  });
});

describe('validatePincode', () => {
  it('accepts exactly 6 digits', () => {
    expect(validatePincode('524001')).toBe('');
  });
  it('rejects a letter in the pincode', () => {
    expect(validatePincode('52400A')).not.toBe('');
  });
  it('rejects a hyphenated pincode', () => {
    expect(validatePincode('524-001')).not.toBe('');
  });
});

describe('validatePan', () => {
  it('accepts a valid PAN', () => {
    expect(validatePan('ABCDE1234F')).toBe('');
  });
  it('accepts and normalizes a lowercase PAN', () => {
    expect(validatePan('abcde1234f')).toBe('');
  });
  it('rejects a malformed PAN', () => {
    expect(validatePan('ABC1234DEF')).toBe(PAN_ERROR);
    expect(validatePan('ABCDE12345')).toBe(PAN_ERROR);
  });
});

describe('sanitizePan / sanitizeIfsc', () => {
  it('uppercase and strip non-alphanumerics live', () => {
    expect(sanitizePan('abcde1234f')).toBe('ABCDE1234F');
    expect(sanitizeIfsc('hdfc0001234')).toBe('HDFC0001234');
  });
});

describe('validateAadhaar', () => {
  it('is valid when blank by default (required=false)', () => {
    expect(validateAadhaar('')).toBe('');
  });
  it('rejects when blank if required: true', () => {
    expect(validateAadhaar('', { required: true })).toBe('Aadhaar number is required');
  });
  it('accepts exactly 12 digits', () => {
    // Not a repeated/sequential run: those are rejected as placeholders (see below).
    expect(validateAadhaar('492836175028')).toBe('');
  });
  it('rejects a repeated or sequential placeholder even though it is 12 digits', () => {
    expect(validateAadhaar('234567890123')).not.toBe('');
    expect(validateAadhaar('222222222222')).not.toBe('');
  });
  it('rejects a non-digit character', () => {
    expect(validateAadhaar('2345A7890123')).toBe(AADHAAR_ERROR);
  });
  it('rejects spaces', () => {
    expect(validateAadhaar('2345 6789 0123')).toBe(AADHAAR_ERROR);
  });
});

describe('sanitizeAadhaar', () => {
  it('strips spaces and non-digits live', () => {
    expect(sanitizeAadhaar('2345 6789 0123')).toBe('234567890123');
  });
});

describe('validateBankAccount', () => {
  it('accepts 9 to 18 digits', () => {
    expect(validateBankAccount('482915736')).toBe('');
    expect(validateBankAccount('482915736024')).toBe('');
  });
  it('rejects a repeated or sequential placeholder even though the length is valid', () => {
    expect(validateBankAccount('123456789')).not.toBe('');
    expect(validateBankAccount('000000000000')).not.toBe('');
  });
  it('rejects hyphens', () => {
    expect(validateBankAccount('1234-567890')).toBe(BANK_ACCOUNT_ERROR);
  });
  it('rejects letters', () => {
    expect(validateBankAccount('12345ABC678')).toBe(BANK_ACCOUNT_ERROR);
  });
});

describe('validateIfsc', () => {
  it('accepts a valid IFSC', () => {
    expect(validateIfsc('HDFC0001234')).toBe('');
    expect(validateIfsc('SBIN0001234')).toBe('');
  });
  it('normalizes lowercase input', () => {
    expect(validateIfsc('hdfc0001234')).toBe('');
  });
  it('rejects a non-zero 5th character', () => {
    expect(validateIfsc('HDFC1231234')).toBe(IFSC_ERROR);
  });
});

describe('validateUan / validateEsi (optional, exact digit count)', () => {
  it('UAN accepts exactly 12 digits', () => {
    expect(validateUan('100123456789')).toBe('');
  });
  it('UAN rejects a short value', () => {
    expect(validateUan('12345')).not.toBe('');
  });
  it('ESI accepts exactly 10 digits', () => {
    expect(validateEsi('1234567890')).toBe('');
  });
});

describe('validatePfNumber (deliberately lenient)', () => {
  it('accepts letters, digits, / and -', () => {
    expect(validatePfNumber('DL/CPM/1234567/000/0001234')).toBe('');
  });
  it('rejects characters outside that set', () => {
    expect(validatePfNumber('PF#12345')).not.toBe('');
  });
});

describe('validateDateOfBirth', () => {
  it('rejects a future date', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    expect(validateDateOfBirth(future.toISOString().split('T')[0])).not.toBe('');
  });
  it('accepts a past date', () => {
    expect(validateDateOfBirth('1995-05-15')).toBe('');
  });

  // QA sweep, 2026-08-13: a native <input type="date">'s year segment isn't capped
  // at 4 digits in every browser — a fast/odd keystroke sequence can leave a value
  // like "275760-06-05" in the field (coincidentally, JS's own Date max year). That
  // specific direction was already caught by the existing future-date check below
  // (275760 is obviously "in the future") — the real gap this closes is the
  // OTHER direction, an absurdly small/old year, which "not in the future" alone
  // never rejects.
  it('rejects an absurdly large year via the existing future-date check', () => {
    expect(validateDateOfBirth('275760-06-05')).toBe(DOB_FUTURE_ERROR);
  });
  it('rejects an absurdly small/old year', () => {
    expect(validateDateOfBirth('0027-06-05')).toBe('Enter a valid date of birth.');
  });

  // Bug report, 2026-08-14: a below-18 date of birth was accepted with no error on
  // both Add and Edit — validateDateOfBirth only checked "not absurdly old" and "not
  // in the future", never a minimum age. These pin the fix and its boundary.
  it('rejects a date of birth just under 18 years ago', () => {
    expect(validateDateOfBirth(isoYearsAgo(17))).toBe(MIN_AGE_ERROR);
  });
  it('rejects a date of birth from a few years ago (well under 18)', () => {
    expect(validateDateOfBirth(isoYearsAgo(10))).toBe(MIN_AGE_ERROR);
  });
  it('accepts a date of birth exactly 18 years ago today', () => {
    expect(validateDateOfBirth(isoYearsAgo(18))).toBe('');
  });
  it('rejects a date of birth one day short of 18 years (birthday is tomorrow)', () => {
    expect(validateDateOfBirth(isoYearsAgo(18, 0, -1))).toBe(MIN_AGE_ERROR);
  });
});

describe('validateJoinDate', () => {
  it('rejects a join date before the date of birth', () => {
    expect(validateJoinDate('1990-01-01', '1995-05-15')).not.toBe('');
  });
  it('rejects a join date more than 12 months ahead', () => {
    expect(validateJoinDate('2099-01-01', '1995-05-15')).not.toBe('');
  });
  it('accepts a sensible join date after DOB', () => {
    expect(validateJoinDate('2022-04-11', '1995-05-15')).toBe('');
  });
  it('rejects an absurdly small/old year (native date-picker glitch)', () => {
    expect(validateJoinDate('0027-06-05', '1995-05-15')).toBe('Enter a valid join date.');
  });
});

describe('validateCtcAgainstGross (CTC = (gross + employer PF + ₹1,000) × 12)', () => {
  it('a gross and the CTC it gives agree: ₹97,200 + ₹1,800 PF + ₹1,000 = ₹1,00,000 a month', () => {
    expect(validateCtcAgainstGross(1200000, 97200)).toBe('');
  });
  it('a round CTC and the whole-rupee gross it gives agree, though that gross gives a few rupees less', () => {
    expect(validateCtcAgainstGross(500000, 38866)).toBe('');
  });
  it('CTC = gross × 12 no longer agrees, and the message says what each figure gives', () => {
    const msg = validateCtcAgainstGross(720000, 60000);
    expect(msg).toContain('do not go together');
    expect(msg).toContain('a Monthly Gross of ₹60,000 is a CTC of ₹7,53,600');
    expect(msg).toContain('a CTC of ₹7,20,000 is a Monthly Gross of ₹57,200');
  });
  it('an intern (no PF) has no health insurance either: CTC is 12 x gross', () => {
    expect(validateCtcAgainstGross(96000, 8000, { pfApplies: false })).toBe('');
    expect(validateCtcAgainstGross(108000, 8000, { pfApplies: false })).toContain('Monthly Gross × 12 for an intern');
  });
});

describe('validateNotOwnReportingManager', () => {
  it('rejects naming yourself by email', () => {
    expect(validateNotOwnReportingManager('me@oryfolks.com', 'me@oryfolks.com', 'EMP-2026-001'))
      .not.toBe('');
  });
  it('rejects naming yourself by employee code', () => {
    expect(validateNotOwnReportingManager('EMP-2026-001', 'me@oryfolks.com', 'EMP-2026-001'))
      .not.toBe('');
  });
  it('allows naming someone else', () => {
    expect(validateNotOwnReportingManager('boss@oryfolks.com', 'me@oryfolks.com', 'EMP-2026-001'))
      .toBe('');
  });
});
