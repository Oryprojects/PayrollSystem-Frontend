/**
 * Centralized Employee field validation — the single source of truth shared by
 * AddEmployeeWizard.jsx and EditEmployeeModal.jsx (see CLAUDE.md §11). Mirrors the
 * backend checks in EmployeeService.java field-for-field so a value that passes here
 * also passes there — the backend remains the final authority; this module exists
 * for fast, consistent UX, not as a substitute for server-side validation.
 *
 * Two kinds of helper live here:
 *   - sanitize*(value)   — strips disallowed characters live, on every keystroke AND
 *                          on paste (a paste fires the same change event as typing,
 *                          so one handler covers both — see the field-by-field spec).
 *   - validate*(value)   — returns an error string, or '' when the value is valid.
 */
import { ifscBankProblem } from './bankIfsc';
import { annualCtcFor, monthlyGrossForCtc } from './salaryStructure';

// ── Limits ───────────────────────────────────────────────────────────────────
export const NAME_MAX = 35;
export const EMAIL_MAX = 100;
export const ADDRESS_MAX = 250;
export const CITY_MAX = 50;
export const DESIGNATION_MAX = 100;
export const BANK_NAME_MAX = 100;
export const PF_MAX = 30;

// ── Regexes (kept in sync with EmployeeService.java) ───────────────────────────
export const NAME_REGEX = /^[A-Za-z]+(?:[ '-]+[A-Za-z]+)*$/;
// Local part must start and end with an alphanumeric, and a separator character
// (. _ % + -) may only ever appear singly between two alphanumeric runs — this
// rejects a leading dot, a trailing dot, and runs of consecutive dots/separators
// (e.g. "..........hd.g@oryfolks.com"), which `[a-z0-9._%+-]+` alone does not.
export const EMAIL_DOMAIN_REGEX = /^[a-z0-9]+(?:[._%+-][a-z0-9]+)*@oryfolks\.com$/;
export const PHONE_REGEX = /^[6-9][0-9]{9}$/;
export const PINCODE_REGEX = /^[0-9]{6}$/;
export const ADDRESS_CHARS_REGEX = /^[A-Za-z0-9 .,#/-]*$/;
export const DESIGNATION_CHARS_REGEX = /^[A-Za-z0-9 .,&()/-]*$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const AADHAAR_REGEX = /^[0-9]{12}$/;
export const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UAN_REGEX = /^[0-9]{12}$/;
export const ESI_REGEX = /^[0-9]{10}$/;
export const PF_CHARS_REGEX = /^[A-Za-z0-9/-]*$/;

// Fixed allow-list — matches EditEmployeeModal.jsx / AddEmployeeWizard.jsx's dropdown
// options and EmployeeService.validateBloodGroupFormat on the backend. Blood Group has
// no free-text use case, so this is the single source of truth for every form that
// collects it (including ProfilePage.jsx's self-service edit).
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

// ── Shared error strings (verbatim from the field-by-field spec) ───────────────
export const NAME_ERROR =
  'Name must contain only letters, spaces, hyphens, or apostrophes and must not exceed 35 characters.';
export const EMERGENCY_NAME_ERROR =
  'Emergency contact name must contain only letters, spaces, hyphens, or apostrophes and must not exceed 35 characters.';
export const EMAIL_ERROR = 'Enter a valid lowercase @oryfolks.com email address.';
export const PHONE_ERROR = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
export const PINCODE_ERROR = 'Pincode must contain exactly 6 digits.';
export const PAN_ERROR = 'Enter a valid 10-character PAN in the format ABCDE1234F.';
export const AADHAAR_ERROR = 'Aadhaar number must contain exactly 12 digits (no spaces).';
export const AADHAAR_LEADING_DIGIT_ERROR = 'Aadhaar numbers never start with 0 or 1 — check the number.';
export const BANK_ACCOUNT_ERROR = 'Bank account number must contain 9 to 18 digits (no spaces).';
export const IFSC_ERROR = 'Enter a valid 11-character IFSC code.';
export const UAN_ERROR = 'UAN must contain exactly 12 digits.';
export const ESI_ERROR = 'ESI number must contain exactly 10 digits.';
export const DOB_FUTURE_ERROR = 'Date of birth cannot be a future date.';
export const MIN_EMPLOYMENT_AGE = 18;
export const MIN_AGE_ERROR = `Employee must be at least ${MIN_EMPLOYMENT_AGE} years old.`;
export const JOIN_AFTER_DOB_ERROR = 'Join Date must be after Date of Birth.';
export const JOIN_TOO_FAR_ERROR = 'Join Date cannot be more than 12 months in the future.';
export const MONTHLY_GROSS_ERROR = 'Monthly gross salary must be greater than ₹0.';
/** Kept for callers that only need to know the two figures disagree; the message itself names both figures. */
export const CTC_VS_GROSS_ERROR = 'Annual CTC and Monthly Gross do not go together.';

// ── Keystroke/paste sanitizers ──────────────────────────────────────────────────
// Applied inside each field's onChange, so a pasted value is constrained exactly the
// same way a typed one is — there is no separate "paste path" to bypass.
export const sanitizeName = (v) => (v || '').replace(/[^A-Za-z '-]/g, '').slice(0, NAME_MAX);
export const collapseSpaces = (v) => (v || '').replace(/ {2,}/g, ' ');
const digitsOnly = (v, max) => (v || '').replace(/[^0-9]/g, '').slice(0, max);

/** Phone numbers are routinely pasted with a leading country code or trunk prefix
 *  and no separator (e.g. "919876543210" or "09876543210" copied from a contact
 *  export) — keeping the first 10 digits in that case silently keeps the WRONG 10
 *  digits: still starts 6-9, still 10 digits, still passes format validation, but
 *  is a different number than the one that was pasted. Recognized prefixes are
 *  stripped before capping; anything else falls back to "keep the first 10", the
 *  same behavior as before, so normal keystroke-by-keystroke typing is unaffected. */
const stripKnownPhonePrefix = (digits) => {
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
};
export const sanitizePhone = (v) => stripKnownPhonePrefix((v || '').replace(/[^0-9]/g, '')).slice(0, 10);
export const sanitizePincode = (v) => digitsOnly(v, 6);
export const sanitizeAadhaar = (v) => digitsOnly(v, 12);
export const sanitizeUan = (v) => digitsOnly(v, 12);
export const sanitizeEsi = (v) => digitsOnly(v, 10);
export const sanitizeBankAccount = (v) => digitsOnly(v, 18);
export const sanitizeCity = (v) => (v || '').replace(/[^A-Za-z ]/g, '').slice(0, CITY_MAX);
export const sanitizeAddress = (v) => (v || '').replace(/[^A-Za-z0-9 .,#/-]/g, '').slice(0, ADDRESS_MAX);
export const sanitizeDesignation = (v) => (v || '').replace(/[^A-Za-z0-9 .,&()/-]/g, '').slice(0, DESIGNATION_MAX);
export const sanitizePan = (v) => (v || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
export const sanitizeIfsc = (v) => (v || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 11);
export const sanitizePfNumber = (v) => (v || '').replace(/[^A-Za-z0-9/-]/g, '').slice(0, PF_MAX);
export const sanitizeBankName = (v) => (v || '').slice(0, BANK_NAME_MAX);

// ── Field validators ───────────────────────────────────────────────────────────
// `required` toggles whether a blank value fails; format checks always apply once a
// value is present. Every validator trims before checking (leading/trailing
// whitespace is never itself a validation failure — it's just never significant).

export const validateName = (value, { required = true, requiredMessage = 'Name is required' } = {}) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (v.length > NAME_MAX || !NAME_REGEX.test(v)) return NAME_ERROR;
  return '';
};

/** First and last name as the one name every screen and sheet prints. */
// A last name of one letter is a surname initial: kept as the last name, left out of the full name (as the server does).
export const fullNameOf = (first, last) => {
  const f = (first || '').trim();
  const l = (last || '').trim();
  return `${f} ${f && /^[A-Za-z]$/.test(l) ? '' : l}`.replace(/\s+/g, ' ').trim();
};

/** The first and the last name of a new employee; the two together have the single name's limit. */
export const validateNameParts = (first, last) => {
  const errors = {};
  const firstError = validateName(first, { requiredMessage: 'First name is required' });
  const lastError = validateName(last, { requiredMessage: 'Last name is required' });
  if (firstError) errors.firstName = firstError;
  if (lastError) errors.lastName = lastError;
  else if (!firstError && fullNameOf(first, last).length > NAME_MAX) {
    errors.lastName = `First and last name together: ${NAME_MAX} characters at most.`;
  }
  return errors;
};

export const validateEmergencyContactName = (
  value,
  { required = true, requiredMessage = 'Emergency contact name is required' } = {}
) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (v.length > NAME_MAX || !NAME_REGEX.test(v)) return EMERGENCY_NAME_ERROR;
  return '';
};

export const validateEmail = (value, { required = true, requiredMessage = 'Email is required' } = {}) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (v.length > EMAIL_MAX || !EMAIL_DOMAIN_REGEX.test(v)) return EMAIL_ERROR;
  return '';
};

export const validatePhone = (value, { required = true, requiredMessage = 'Phone is required' } = {}) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (!PHONE_REGEX.test(v)) return PHONE_ERROR;
  return '';
};

export const validateEmergencyContactPhone = (
  value,
  { required = true, requiredMessage = 'Emergency contact phone is required' } = {}
) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (/[a-zA-Z]/.test(v)) return 'Emergency contact phone cannot contain letters or alphabets.';
  if (/\s/.test(v)) return 'Emergency contact phone cannot contain spaces.';
  if (!PHONE_REGEX.test(v)) return PHONE_ERROR;
  return '';
};

export const validatePincode = (value, { required = false } = {}) => {
  const v = (value || '').trim();
  if (!v) return required ? 'Pincode is required' : '';
  if (!PINCODE_REGEX.test(v)) return PINCODE_ERROR;
  return '';
};

export const validateAddress = (value) => {
  const v = (value || '').trim();
  if (!v) return '';
  if (v.length > ADDRESS_MAX) return `Address must be ${ADDRESS_MAX} characters or fewer.`;
  if (!ADDRESS_CHARS_REGEX.test(v)) return 'Address may only contain letters, numbers, spaces and . , - / #.';
  return '';
};

export const validateDesignation = (value, { required = true, requiredMessage = 'Designation is required' } = {}) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (v.length > DESIGNATION_MAX) return `Designation must be ${DESIGNATION_MAX} characters or fewer.`;
  if (!DESIGNATION_CHARS_REGEX.test(v)) return 'Designation contains characters that are not allowed.';
  return '';
};

export const validatePan = (value, { required = true, requiredMessage = 'PAN is required for TDS reporting' } = {}) => {
  const v = (value || '').trim().toUpperCase();
  if (!v) return required ? requiredMessage : '';
  if (!PAN_REGEX.test(v)) return PAN_ERROR;
  return '';
};

// True for a run of the same digit repeated, e.g. "000000000000" — never a real
// Aadhaar/UAN/account number, always a placeholder someone typed to get past the
// digit-count check.
const isAllSameDigit = (v) => /^(\d)\1+$/.test(v);

// True if v's digits form an unbroken ascending or descending run, wrapping 9→0 /
// 0→9 (e.g. "123456789012", "987654321098"). Same reasoning as isAllSameDigit —
// this shape satisfies any digit-count regex but is never a real ID.
const isSequentialDigits = (v) => {
  const asc  = [...v].every((d, i) => i === 0 || (Number(d) - Number(v[i - 1]) + 10) % 10 === 1);
  const desc = [...v].every((d, i) => i === 0 || (Number(v[i - 1]) - Number(d) + 10) % 10 === 1);
  return asc || desc;
};

const fakeDigitPatternError = (label) =>
  `${label} looks like a placeholder (repeated or sequential digits) — enter the real number.`;

/** Optional. Format validation only — a matching PAN/Aadhaar is not proof the
 *  document actually exists; that is out of scope for client-side (or this
 *  server's) validation. The repeated/sequential/leading-digit checks below are
 *  still just format heuristics (no UIDAI lookup) — they catch the obviously-fake
 *  shapes a real Aadhaar can never have, not whether this Aadhaar is genuine. */
export const validateAadhaar = (
  value,
  { required = false, requiredMessage = 'Aadhaar number is required' } = {}
) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (!AADHAAR_REGEX.test(v)) return AADHAAR_ERROR;
  if (v[0] === '0' || v[0] === '1') return AADHAAR_LEADING_DIGIT_ERROR;
  if (isAllSameDigit(v) || isSequentialDigits(v)) return fakeDigitPatternError('Aadhaar number');
  return '';
};

export const validateBankAccount = (
  value,
  { required = true, requiredMessage = 'Account number is required to pay this employee' } = {}
) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (!BANK_ACCOUNT_REGEX.test(v)) return BANK_ACCOUNT_ERROR;
  if (isAllSameDigit(v) || isSequentialDigits(v)) return fakeDigitPatternError('Account number');
  return '';
};

export const validateIfsc = (
  value,
  { required = true, requiredMessage = 'IFSC is required to pay this employee', bankName } = {}
) => {
  const v = (value || '').trim().toUpperCase();
  if (!v) return required ? requiredMessage : '';
  if (!IFSC_REGEX.test(v)) return IFSC_ERROR;
  return ifscBankProblem(bankName, v);
};

export const validateUan = (value) => {
  const v = (value || '').trim();
  if (!v) return '';
  if (!UAN_REGEX.test(v)) return UAN_ERROR;
  if (isAllSameDigit(v) || isSequentialDigits(v)) return fakeDigitPatternError('UAN');
  return '';
};

export const validateEsi = (value) => {
  const v = (value || '').trim();
  if (!v) return '';
  if (!ESI_REGEX.test(v)) return ESI_ERROR;
  return '';
};

/** Deliberately lenient — there is no single standard PF account-number format
 *  across the organization's history, so this only caps length and rejects
 *  characters that could never legitimately appear (see CLAUDE.md §11). */
export const validatePfNumber = (value) => {
  const v = (value || '').trim();
  if (!v) return '';
  if (v.length > PF_MAX) return `PF Number must be ${PF_MAX} characters or fewer.`;
  if (!PF_CHARS_REGEX.test(v)) return 'PF Number may only contain letters, numbers, / and -.';
  return '';
};

export const validateBankName = (value, { required = true, requiredMessage = 'Bank name is required' } = {}) => {
  const v = (value || '').trim();
  if (!v) return required ? requiredMessage : '';
  if (v.length > BANK_NAME_MAX) return `Bank name must be ${BANK_NAME_MAX} characters or fewer.`;
  return '';
};

// Native <input type="date"> year segments are not capped at 4 digits in every
// browser — typing fast (or an odd keystroke sequence) can leave a value like
// "275760-06-05" in the field, which `new Date(...)` parses without complaint. Pull
// the year out of the raw "YYYY-MM-DD" string directly (not via Date, whose extreme-
// year parsing is inconsistent across engines) so an absurd year is caught by an
// explicit bound rather than relying on whatever the picker happened to allow through.
const MIN_PLAUSIBLE_YEAR = new Date().getFullYear() - 100;
const yearOf = (dateStr) => {
  const s = String(dateStr);
  if (s.length < 7) return NaN;
  return parseInt(s.slice(0, s.length - 6), 10); // strip trailing "-MM-DD"
};

/** Whole years between a birth date and today — calendar-aware (doesn't just floor-
 *  divide days by 365), so a birthday that hasn't occurred yet this year doesn't
 *  count as a full year. */
const ageInYears = (dob, today = new Date()) => {
  let age = today.getFullYear() - dob.getFullYear();
  const beforeBirthdayThisYear =
    today.getMonth() < dob.getMonth() ||
    (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate());
  if (beforeBirthdayThisYear) age--;
  return age;
};

export const validateDateOfBirth = (dobStr, { required = true, requiredMessage = 'Date of birth is required' } = {}) => {
  if (!dobStr) return required ? requiredMessage : '';
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return requiredMessage;
  if (yearOf(dobStr) < MIN_PLAUSIBLE_YEAR) return 'Enter a valid date of birth.';
  if (dob > new Date()) return DOB_FUTURE_ERROR;
  if (ageInYears(dob) < MIN_EMPLOYMENT_AGE) return MIN_AGE_ERROR;
  return '';
};

// ── Native <input type="date"> min/max attributes ──────────────────────────────
// A belt on top of the validators above: most browsers use these to constrain the
// picker UI itself (including how many digits the year segment will accept), so the
// bug is stopped at the source, not just caught after the fact on submit/blur.
const pad2 = (n) => String(n).padStart(2, '0');
const toISODate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const todayISO = () => toISODate(new Date());
export const dateMinISO = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 100);
  return toISODate(d);
};
export const joinDateMaxISO = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 12);
  return toISODate(d);
};
/** Latest birth date that still clears the minimum-employment-age bar today — caps
 *  the native date picker itself so a below-18 date can't be selected in the first
 *  place, same "belt on top of the validator" pattern as dateMinISO/joinDateMaxISO. */
export const dobMaxISO = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - MIN_EMPLOYMENT_AGE);
  return toISODate(d);
};

export const validateJoinDate = (joinDateStr, dobStr, { required = true, requiredMessage = 'Join date is required' } = {}) => {
  if (!joinDateStr) return required ? requiredMessage : '';
  const jd = new Date(joinDateStr);
  if (Number.isNaN(jd.getTime())) return requiredMessage;
  // The FUTURE direction is already bounded (and reported with a more specific
  // message) by the 12-months-ahead check below, so this only needs a floor.
  if (yearOf(joinDateStr) < MIN_PLAUSIBLE_YEAR) return 'Enter a valid join date.';
  const maxAhead = new Date();
  maxAhead.setMonth(maxAhead.getMonth() + 12);
  if (jd > maxAhead) return JOIN_TOO_FAR_ERROR;
  if (dobStr && jd <= new Date(dobStr)) return JOIN_AFTER_DOB_ERROR;
  return '';
};

/** Up to 2 decimal places, strictly greater than 0. Does not itself check the
 *  ₹10,00,00,000 ceiling — both forms already enforce that via the existing
 *  annualCtc/salary DTO bounds, which this module does not duplicate. */
export const validateMonthlyGross = (value, { required = true } = {}) => {
  if (value === '' || value === null || value === undefined) return required ? MONTHLY_GROSS_ERROR : '';
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return MONTHLY_GROSS_ERROR;
  if (!/^\d+(\.\d{1,2})?$/.test(String(value).trim())) {
    return 'Monthly gross salary can have at most 2 decimal places.';
  }
  return '';
};

/**
 * The company's CTC rule (owner, 2026-12-10): CTC = (Monthly Gross + employer PF + ₹1,000 health insurance) × 12. The two figures
 * go together when the gross is the one the CTC gives, or the CTC is the one the gross gives (a round CTC gives a whole-rupee gross
 * whose own CTC can be a few rupees under it): the server's SalaryStructure.agrees, word for word in its refusal.
 * `opts` says whether PF applies and the ceiling is on (ctcOptions in salaryStructure.js).
 */
export const validateCtcAgainstGross = (annualCtc, salary, opts = {}) => {
  const ctc = Number(annualCtc);
  const gross = Number(salary);
  if (!Number.isFinite(ctc) || !Number.isFinite(gross) || gross <= 0 || ctc <= 0) return '';
  const g = Math.round(gross);
  const fromCtc = monthlyGrossForCtc(ctc, opts);
  const ctcFromGross = annualCtcFor(g, opts);
  if (fromCtc === g || ctcFromGross === Math.round(ctc)) return '';
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
  return `Annual CTC ${inr(ctc)} and Monthly Gross ${inr(gross)} do not go together. CTC = `
    + `${opts.pfApplies === false ? 'Monthly Gross × 12 for an intern' : '(Monthly Gross + employer PF + ₹1,000 health insurance) × 12'}, so a Monthly Gross of ${inr(g)} is a CTC of ${inr(ctcFromGross)}, and a CTC of ${inr(ctc)} is a `
    + `Monthly Gross of ${inr(fromCtc)}.`;
};

/** The one reporting-manager check that's unambiguous without a real employee
 *  picker (Reporting Manager is free text — see CLAUDE.md §11): don't let someone
 *  name themselves as their own manager. */
export const validateNotOwnReportingManager = (reportingManager, ownEmail, ownEmployeeId) => {
  const rm = (reportingManager || '').trim().toLowerCase();
  if (!rm) return '';
  if ((ownEmail && rm === ownEmail.trim().toLowerCase()) ||
      (ownEmployeeId && rm === ownEmployeeId.trim().toLowerCase())) {
    return 'An employee cannot be their own reporting manager.';
  }
  return '';
};
