/**
 * The password policy, as plain functions (no React). Used by the sign-up, reset-password,
 * first-login and change-password forms, and by AuthContext.signup().
 *
 * These rules are an EXACT mirror of the server's authority,
 * AuthService.validatePasswordStrength: 8+ chars, upper, lower, digit, symbol.
 * Keep the two in step — QA bugs SEC-UI-005 / SEC-UI-006 were caused by the
 * change-password form enforcing a weaker, invented policy (6 chars, no symbol
 * check) than the server, so the client waved through passwords the server then
 * rejected with a bare error the form never showed.
 *
 * (They live here, not in PasswordRuleChecklist.jsx, because a component file that also
 * exports plain values breaks fast refresh and trips the react-refresh lint rule.)
 */
export const PASSWORD_RULES = [
    { key: 'len',    label: 'At least 8 characters',      test: (p) => p.length >= 8,
      message: 'Password must be at least 8 characters long.' },
    { key: 'upper',  label: 'One uppercase letter (A–Z)', test: (p) => /[A-Z]/.test(p),
      message: 'Password must contain at least one uppercase letter (A–Z).' },
    { key: 'lower',  label: 'One lowercase letter (a–z)', test: (p) => /[a-z]/.test(p),
      message: 'Password must contain at least one lowercase letter (a–z).' },
    { key: 'digit',  label: 'One number (0–9)',           test: (p) => /\d/.test(p),
      message: 'Password must contain at least one number (0–9).' },
    { key: 'symbol', label: 'One symbol (!@#$…)',         test: (p) => /[^A-Za-z0-9]/.test(p),
      message: 'Password must contain at least one special character (e.g., @, #, $, !).' },
];

export const passwordMeetsAllRules = (p) => PASSWORD_RULES.every(r => r.test(p || ''));

/**
 * Message for the FIRST unmet rule, or null when the password satisfies all of
 * them. Rule order is deliberate: length is reported before composition, so
 * "P@ss1" reads as "at least 8 characters" rather than a symbol complaint.
 */
export const firstPasswordError = (p) =>
    PASSWORD_RULES.find(r => !r.test(p || ''))?.message ?? null;
