// Company-settings field validators (QA bugs SET-002, SET-UI-001, SET-UI-005,
// SET-UI-010). Mirrors the server-side rules in SettingsController — the server
// remains the authority; these give immediate field-level feedback and block a
// doomed save.
//
// Three kinds of rule:
//   • required  — must be non-blank (Company Name)
//   • upper+re  — statutory identifiers, canonicalised to uppercase before test
//   • re        — free-text formats (e-mail), tested as typed
// Blank is allowed for everything except `required` fields: the identifiers and
// notification addresses are all optional.

// Deliberately permissive: one @, a dot-bearing domain, no whitespace. Anything
// stricter starts rejecting addresses that are legal per RFC 5322.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const RULES = [
  {
    field: 'companyName',
    label: 'Company Name',
    required: true,
    message: 'Company Name is required.',
  },
  {
    field: 'panNumber',
    label: 'PAN',
    re: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
    message: 'PAN must follow format: 5 uppercase letters + 4 digits + 1 uppercase letter (e.g. AACCO1234P).',
  },
  {
    field: 'tanNumber',
    label: 'TAN',
    re: /^[A-Z]{4}[0-9]{5}[A-Z]$/,
    message: 'TAN must follow format: 4 uppercase letters + 5 digits + 1 uppercase letter (e.g. HYDO81234E).',
  },
  {
    field: 'gstin',
    label: 'GSTIN',
    re: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
    message: 'GSTIN must be 15 characters: 2-digit state code + PAN + entity digit + ‘Z’ + check character (e.g. 22AAAAA0000A1Z5).',
  },
  {
    field: 'cin',
    label: 'CIN',
    re: /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/,
    message: 'CIN must be 21 characters (e.g. L17100MH2011PLC222820).',
  },
  {
    field: 'pincode',
    label: 'Pincode',
    re: /^[1-9][0-9]{5}$/,
    message: 'Pincode must be a 6-digit number that does not start with 0.',
  },
  {
    field: 'email',
    label: 'Official Email',
    re: EMAIL_RE,
    message: 'Please enter a valid email address for Official Email.',
  },
  {
    field: 'fromEmail',
    label: 'From Email',
    re: EMAIL_RE,
    message: 'Please enter a valid email address for From Email.',
  },
  {
    field: 'hrAlertEmail',
    label: 'HR Alert Email',
    re: EMAIL_RE,
    message: 'Please enter a valid email address for HR Alert Email.',
  },
  {
    field: 'adminAlertEmail',
    label: 'Admin Alert Email',
    re: EMAIL_RE,
    message: 'Please enter a valid email address for Admin Alert Email.',
  },
  {
    field: 'syncFailureAlertEmail',
    label: 'Sync Failure Alert Email',
    re: EMAIL_RE,
    message: 'Please enter a valid email address for Sync Failure Alert Email.',
  },
];

// Identifiers are stored canonically uppercase; e-mails are not. Only the
// statutory-ID rules get the uppercase fold before their regex runs.
const UPPERCASE_FIELDS = new Set(['panNumber', 'tanNumber', 'gstin', 'cin']);

/** Per-field error message for one settings value; null when valid. */
export function fieldError(field, value) {
  const rule = RULES.find(r => r.field === field);
  if (!rule) return null;
  const raw = value == null ? '' : String(value).trim();
  // Blank: an error only when the field is required, never otherwise.
  if (raw === '') return rule.required ? rule.message : null;
  if (!rule.re) return null;
  const v = UPPERCASE_FIELDS.has(field) ? raw.toUpperCase() : raw;
  return rule.re.test(v) ? null : rule.message;
}

/** First violation in a settings object, or null when everything is valid. */
export function firstSettingsError(settings) {
  if (!settings) return null;
  for (const rule of RULES) {
    const err = fieldError(rule.field, settings[rule.field]);
    if (err) return err;
  }
  return null;
}
