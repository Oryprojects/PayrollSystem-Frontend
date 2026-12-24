import { describe, it, expect } from 'vitest';
import { fieldError, firstSettingsError } from './validators';

// QA bugs SET-UI-001 (blank Company Name saved), SET-UI-005 (invalid Official
// Email saved) and SET-UI-010 (invalid Integrations "From Email" saved).
// The server enforces the same rules — these pin the client-side gate that
// stops a doomed save and names the reason.

describe('Company Name (SET-UI-001)', () => {
  it('rejects a cleared field', () => {
    expect(fieldError('companyName', '')).toBe('Company Name is required.');
  });

  it('rejects whitespace-only, which looks blank to the user', () => {
    expect(fieldError('companyName', '   ')).toBe('Company Name is required.');
  });

  it('accepts a real name', () => {
    expect(fieldError('companyName', 'Ory Folks Tech Pvt. Ltd.')).toBeNull();
  });

  it('blocks the whole save, not just the field', () => {
    expect(firstSettingsError({ companyName: '' })).toBe('Company Name is required.');
  });
});

describe('e-mail fields (SET-UI-005, SET-UI-010)', () => {
  const emailFields = [
    ['email', 'Official Email'],
    ['fromEmail', 'From Email'],
    ['hrAlertEmail', 'HR Alert Email'],
    ['adminAlertEmail', 'Admin Alert Email'],
    ['syncFailureAlertEmail', 'Sync Failure Alert Email'],
  ];

  it.each(emailFields)('%s rejects the literal QA input "notanemail"', (field, label) => {
    expect(fieldError(field, 'notanemail')).toBe(
      `Please enter a valid email address for ${label}.`,
    );
  });

  it.each(emailFields)('%s accepts a well-formed address', (field) => {
    expect(fieldError(field, 'hr@oryfolks.com')).toBeNull();
  });

  it.each([
    'invalidemail',      // SET-UI-010's literal input
    'no-at-sign.com',
    'missing@domain',    // no dot in the domain
    'two@@ats.com',
    'spaces in@mail.com',
    '@nolocalpart.com',
  ])('rejects %s', (bad) => {
    expect(fieldError('email', bad)).toMatch(/valid email address/);
  });

  it('treats a cleared e-mail as allowed — these fields are optional', () => {
    expect(fieldError('email', '')).toBeNull();
    expect(fieldError('fromEmail', '   ')).toBeNull();
  });

  it('does not uppercase e-mails the way it does statutory IDs', () => {
    expect(fieldError('email', 'Mixed.Case@OryFolks.com')).toBeNull();
  });
});

describe('statutory identifiers keep their existing behaviour (SET-002)', () => {
  it('rejects a malformed PAN', () => {
    expect(fieldError('panNumber', '12ABC3456D')).toMatch(/^PAN must follow format/);
  });

  it('accepts a valid PAN typed in lowercase', () => {
    expect(fieldError('panNumber', 'aacco1234p')).toBeNull();
  });

  it('still allows a blank PAN — it is optional', () => {
    expect(fieldError('panNumber', '')).toBeNull();
  });
});

describe('firstSettingsError', () => {
  it('returns null for a fully valid settings object', () => {
    expect(
      firstSettingsError({
        companyName: 'Ory Folks Pvt. Ltd.',
        panNumber: 'AACCO1234P',
        email: 'info@oryfolks.com',
        fromEmail: 'noreply@oryfolks.com',
      }),
    ).toBeNull();
  });

  it('reports the required field before a format problem further down', () => {
    expect(firstSettingsError({ companyName: '', email: 'notanemail' })).toBe(
      'Company Name is required.',
    );
  });

  it('is null-safe', () => {
    expect(firstSettingsError(null)).toBeNull();
  });
});
