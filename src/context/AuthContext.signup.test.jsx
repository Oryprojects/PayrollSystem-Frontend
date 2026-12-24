import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));

let auth;
const Probe = ({ onAuth }) => { onAuth(useAuth()); return null; };
const capture = (a) => { auth = a; };
const mount = async () => { await act(async () => { render(<AuthProvider><Probe onAuth={capture} /></AuthProvider>); }); };

const STRONG = 'Str0ng!Pass';

beforeEach(() => {
  localStorage.clear();
  api.post.mockReset();
  api.get.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('signup() — password policy matches reset / change-password', () => {
  it.each([
    ['abcdef',     'Password must be at least 8 characters long.'],          // the old 6-char rule let this through
    ['Abc1!',      'Password must be at least 8 characters long.'],
    ['Password1',  'Password must contain at least one special character (e.g., @, #, $, !).'],
    ['password1!', 'Password must contain at least one uppercase letter (A–Z).'],
    ['PASSWORD1!', 'Password must contain at least one lowercase letter (a–z).'],
    ['Password!!', 'Password must contain at least one number (0–9).'],
  ])('rejects %s without calling the server', async (password, message) => {
    await mount();
    const result = await auth.signup({ username: 'asha', email: 'asha@oryfolks.com', password });
    expect(result).toEqual({ success: false, message });
    expect(api.get).not.toHaveBeenCalled();     // no whitelist lookup for a password we already know is bad
  });

  it('accepts a password that satisfies every rule and checks the whitelist', async () => {
    api.get.mockResolvedValue({ data: true });
    await mount();
    const result = await auth.signup({ username: 'asha', email: 'asha+x@oryfolks.com', password: STRONG });
    expect(api.get).toHaveBeenCalledWith('/auth/check-email?email=asha%2Bx%40oryfolks.com');
    expect(result.success).toBe(true);
    expect(result.user).toEqual({ username: 'asha', email: 'asha+x@oryfolks.com', password: STRONG, role: 'employee' });
  });

  it('refuses an email that is not whitelisted', async () => {
    api.get.mockResolvedValue({ data: false });
    await mount();
    const result = await auth.signup({ username: 'asha', email: 'asha@oryfolks.com', password: STRONG });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/not registered in our employee database/i);
  });

  it('fails CLOSED when the whitelist check cannot run', async () => {
    api.get.mockRejectedValue(new Error('network down'));
    await mount();
    const result = await auth.signup({ username: 'asha', email: 'asha@oryfolks.com', password: STRONG });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/could not verify your email eligibility/i);
  });

  it('still rejects missing fields and a malformed email first', async () => {
    await mount();
    expect((await auth.signup({ username: '', email: 'a@b.co', password: STRONG })).message).toBe('All fields are required.');
    expect((await auth.signup({ username: 'a', email: 'not-an-email', password: STRONG })).message)
      .toBe('Please enter a valid email address.');
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe('completeRegistration() — never returns something the UI cannot render', () => {
  const pending = { username: 'asha', email: 'asha@oryfolks.com', password: STRONG };

  it('posts the pending signup and reports success', async () => {
    api.post.mockResolvedValue({ data: 'User registered successfully' });
    await mount();
    const result = await auth.completeRegistration(pending);
    expect(api.post).toHaveBeenCalledWith('/auth/signup', pending);
    expect(result.success).toBe(true);
  });

  it('passes through the server\'s plain-text reason (400)', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: 'Username already taken.' } });
    await mount();
    expect(await auth.completeRegistration(pending)).toEqual({ success: false, message: 'Username already taken.' });
  });

  it('turns an OBJECT error body into a string — rendering the object crashed the page', async () => {
    api.post.mockRejectedValue({ response: { status: 500, data: { timestamp: 't', status: 500, error: 'Internal Server Error' } } });
    await mount();
    const result = await auth.completeRegistration(pending);
    expect(typeof result.message).toBe('string');
    expect(result.message).toBe('Registration failed on server.');
  });

  it('says the server is unreachable instead of blaming the user', async () => {
    api.post.mockRejectedValue({ isAxiosError: true, message: 'Network Error' });
    await mount();
    const result = await auth.completeRegistration(pending);
    expect(result.message).toMatch(/cannot reach the server/i);
  });

  it('does not show a proxy\'s raw HTML error page', async () => {
    api.post.mockRejectedValue({ response: { status: 502, data: '<html><body>Bad Gateway</body></html>' } });
    await mount();
    expect((await auth.completeRegistration(pending)).message).toBe('Registration failed on server.');
  });

  it('refuses when the in-memory pending signup was lost', async () => {
    await mount();
    expect((await auth.completeRegistration(null)).message).toMatch(/registration session lost/i);
    expect(api.post).not.toHaveBeenCalled();
  });
});
