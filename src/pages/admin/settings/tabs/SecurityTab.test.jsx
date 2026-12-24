import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SecurityTab from './SecurityTab';
import api from '../../../../services/api';

vi.mock('../../../../services/api', () => ({ default: { get: vi.fn() } }));

// A header payload with the times, as the backend issues them: `lifeMs` after issue.
const tokenLasting = (lifeMs) => {
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const iat = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'HS256' })}.${b64({ sub: 'admin', role: 'admin', iat, exp: iat + Math.floor(lifeMs / 1000) })}.sig`;
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.get.mockResolvedValue({ data: { data: { enabled: false, available: true } } });
});

/**
 * The Admin Security tab used to state things the server does not do (15-minute tokens with
 * 7-day rotating refresh tokens, BCrypt, "sends an OTP to the registered email on each login",
 * an editable session timeout and audit switch that nothing read). These tests pin the real
 * facts and keep the false claims from coming back.
 */
describe('SecurityTab', () => {
  const text = () => document.body.textContent;

  it('renders without any props', () => {
    render(<SecurityTab />);
    expect(screen.getByText('Session Policy')).toBeInTheDocument();
    expect(screen.getByText('Security Hardening Checklist')).toBeInTheDocument();
  });

  it('states the real session lifetime: 30 minutes, renewed while active', () => {
    render(<SecurityTab />);
    expect(screen.getByDisplayValue('30 minutes (renewed automatically while you are active)')).toBeDisabled();
    expect(screen.getByDisplayValue('30 minutes of inactivity (fixed)')).toBeDisabled();
  });

  it('says so when session expiry is switched off (the browser holds a year-long token)', () => {
    sessionStorage.setItem('ofps_access_token', tokenLasting(365 * 24 * 60 * 60 * 1000));
    render(<SecurityTab />);
    expect(screen.getByDisplayValue('Off: idle sessions are not signed out')).toBeDisabled();
    expect(screen.getByDisplayValue(/None while this is off/)).toBeDisabled();
    expect(text()).toMatch(/Session expiry is switched off/);
    expect(text()).not.toMatch(/30 minutes of inactivity/);
  });

  it('says so when two-factor sign-in is switched off on the server', async () => {
    api.get.mockResolvedValue({ data: { data: { enabled: false, available: false } } });
    render(<SecurityTab />);
    expect(await screen.findByText(/Switched off on this server: nobody is asked for a code/)).toBeInTheDocument();
    expect(text()).toMatch(/Two-factor sign-in is switched off on this server/);
    expect(text()).not.toMatch(/Each user can turn on sign-in with an authenticator app/);
    expect(api.get).toHaveBeenCalledWith('/employee/2fa/status');
  });

  it('keeps the usual wording when the two-factor status cannot be read', async () => {
    api.get.mockRejectedValue(new Error('offline'));
    render(<SecurityTab />);
    await Promise.resolve();
    expect(screen.getByText(/Each user can turn on sign-in with an authenticator app/)).toBeInTheDocument();
  });

  it('says logout revokes the token on the server', () => {
    render(<SecurityTab />);
    expect(screen.getByDisplayValue('The session token is revoked immediately')).toBeInTheDocument();
    expect(text()).toMatch(/Logging out revokes the session token on the server/i);
  });

  it('describes the real password hashing and policy', () => {
    render(<SecurityTab />);
    expect(text()).toMatch(/Argon2id/);
    expect(text()).toMatch(/8 characters with upper, lower, number and symbol/);
  });

  it('describes 2FA as optional and per-account, not a company switch that emails an OTP', () => {
    render(<SecurityTab />);
    expect(screen.getByText(/Each user can turn on sign-in with an authenticator app/)).toBeInTheDocument();
    // …and says where each kind of user finds it (Admin/HR/Manager have their own Security tab now).
    expect(text()).toMatch(/Admin, HR and Manager users under the Security tab of My Profile/);
    expect(text()).not.toMatch(/Employee portal only/i);
    expect(text()).not.toMatch(/Sends OTP to registered email/i);
    expect(text()).not.toMatch(/email-based/i);
  });

  it('includes the admin reset for a lost 2FA device, and the 2FA note points to it', () => {
    render(<SecurityTab />);
    expect(screen.getByText(/Reset someone's two-factor sign-in/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset two-factor…' })).toBeInTheDocument();
    expect(text()).toMatch(/loses both their app and their backup codes, use the reset below/);
  });

  it('no longer offers switches that nothing on the server reads', () => {
    render(<SecurityTab />);
    expect(screen.queryByRole('combobox')).toBeNull();      // the editable "Session Timeout" select
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByText(/Enable Two-Factor Authentication/)).toBeNull();
    expect(screen.queryByText(/Enable audit logging/)).toBeNull();
  });

  it('does not claim things that are not true', () => {
    render(<SecurityTab />);
    const all = text();
    // The access token is 30 minutes. ("15 minutes" is legitimately the sign-in lockout window,
    // so only a 15-minute TOKEN is a false claim.)
    expect(all).not.toMatch(/15 minutes \(auto-refreshed|15-minute (access|jwt)/i);
    expect(all).toMatch(/Sign-in locks for 15 minutes after 5 failed attempts/);
    // There ARE no refresh tokens ("there are no refresh tokens" is the true statement).
    expect(all).not.toMatch(/rotating refresh|refresh tokens? (revoked|expiry)|7[- ]days?/i);
    expect(all).toMatch(/there are no refresh tokens/i);
    expect(all).not.toMatch(/bcrypt/i);                  // hashes are Argon2id
  });
});
