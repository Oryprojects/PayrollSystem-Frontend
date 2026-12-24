import { describe, it, expect } from 'vitest';
import { passwordMeetsAllRules, firstPasswordError, PASSWORD_RULES } from './passwordPolicy';

// QA bugs SEC-UI-005 / SEC-UI-006. The change-password form used to enforce a
// weaker, invented policy (6 chars, no symbol check) than the server, so these
// two passwords were accepted client-side and then rejected by the server with
// an error the form never surfaced.

describe('firstPasswordError — the exact QA inputs', () => {
  it('rejects "Password1" (9 chars, no special character) — SEC-UI-005', () => {
    expect(firstPasswordError('Password1')).toBe(
      'Password must contain at least one special character (e.g., @, #, $, !).',
    );
  });

  it('rejects "P@ss1" (5 characters) — SEC-UI-006', () => {
    expect(firstPasswordError('P@ss1')).toBe('Password must be at least 8 characters long.');
  });

  it('accepts a password that satisfies every rule', () => {
    expect(firstPasswordError('P@ssword1')).toBeNull();
    expect(passwordMeetsAllRules('P@ssword1')).toBe(true);
  });
});

describe('firstPasswordError — per-rule messages', () => {
  it.each([
    ['short1!A',   null],                                                     // 8 chars, all rules met
    ['p@ssword1',  'Password must contain at least one uppercase letter (A–Z).'],
    ['P@SSWORD1',  'Password must contain at least one lowercase letter (a–z).'],
    ['P@ssword',   'Password must contain at least one number (0–9).'],
    ['Password1',  'Password must contain at least one special character (e.g., @, #, $, !).'],
  ])('%s → %s', (password, expected) => {
    expect(firstPasswordError(password)).toBe(expected);
  });

  it('reports length before composition, so a short password reads sensibly', () => {
    // "P@s1" fails length AND nothing else; length must win so the user is not
    // told to add a symbol they already have.
    expect(firstPasswordError('P@s1')).toBe('Password must be at least 8 characters long.');
  });

  it('handles empty and nullish input without throwing', () => {
    expect(firstPasswordError('')).toBe('Password must be at least 8 characters long.');
    expect(firstPasswordError(undefined)).toBe('Password must be at least 8 characters long.');
    expect(firstPasswordError(null)).toBe('Password must be at least 8 characters long.');
  });
});

describe('policy mirrors the server (AuthService.validatePasswordStrength)', () => {
  it('every rule carries a user-facing message', () => {
    for (const rule of PASSWORD_RULES) {
      expect(rule.message).toMatch(/\S/);
    }
  });

  it('enforces exactly the five server rules', () => {
    expect(PASSWORD_RULES.map(r => r.key)).toEqual(['len', 'upper', 'lower', 'digit', 'symbol']);
  });

  it('agrees with passwordMeetsAllRules', () => {
    for (const p of ['Password1', 'P@ss1', 'P@ssword1', '', 'aB3$efgh']) {
      expect(firstPasswordError(p) === null).toBe(passwordMeetsAllRules(p));
    }
  });
});
