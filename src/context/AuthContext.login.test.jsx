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

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const makeToken = () => {
  const iat = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'HS256' })}.${b64({ sub: 'asha', role: 'hr', email: 'asha@oryfolks.com', id: 7, iat, exp: iat + 1800 })}.sig`;
};
const SESSION = {
  accessToken: makeToken(), username: 'asha', role: 'hr', email: 'asha@oryfolks.com',
  id: 7, employeeId: 'EMP-1', name: 'Asha', mustChangePassword: false,
};

beforeEach(() => {
  localStorage.clear();
  api.post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('login()', () => {
  it('posts the email as usernameOrEmail and starts the session', async () => {
    api.post.mockResolvedValue({ data: SESSION });
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'Str0ng!Pass'); });

    expect(api.post).toHaveBeenCalledWith('/auth/login', { usernameOrEmail: 'asha@oryfolks.com', password: 'Str0ng!Pass' });
    expect(result).toEqual({ success: true, role: 'hr', mustChangePassword: false });
    expect(localStorage.getItem('ofps_access_token')).toBe(SESSION.accessToken);
    expect(localStorage.getItem('ofps_employee_id')).toBe('EMP-1');
    expect(auth.user).toMatchObject({ username: 'asha', role: 'hr', employeeId: 'EMP-1' });
  });

  it('reports mustChangePassword for an account on a temporary password', async () => {
    api.post.mockResolvedValue({ data: { ...SESSION, mustChangePassword: true } });
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'Temp#12345678'); });
    expect(result.mustChangePassword).toBe(true);
  });

  it('an EMPTY response is a failure result, not undefined (the caller read result.success and threw)', async () => {
    api.post.mockResolvedValue({ data: '' });
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'x'); });
    expect(result).toMatchObject({ success: false });
    expect(result.message).toMatch(/empty response/i);
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
    expect(auth.user).toBeNull();
  });

  it('a response with no token never becomes a session (it stored the string "undefined")', async () => {
    api.post.mockResolvedValue({ data: { username: 'asha', role: 'hr' } });
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'x'); });
    expect(result.success).toBe(false);
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
    expect(auth.user).toBeNull();
  });

  it('a 2FA account gets a challenge and NO session', async () => {
    api.post.mockResolvedValue({ data: { twoFactorRequired: true, challengeToken: 'chal-1', username: 'asha', accessToken: null } });
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'Str0ng!Pass'); });
    expect(result).toEqual({ success: false, twoFactorRequired: true, challengeToken: 'chal-1', username: 'asha' });
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
    expect(auth.user).toBeNull();
  });

  it('a 2FA response without a challenge token is a failure, not a dead-end code screen', async () => {
    api.post.mockResolvedValue({ data: { twoFactorRequired: true } });
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'x'); });
    expect(result.success).toBe(false);
    expect(result.twoFactorRequired).toBeUndefined();
  });

  it.each([
    ['wrong password (401)',      { response: { status: 401, data: { message: 'Invalid username or password' } } }, 'Invalid username or password'],
    ['locked out (429)',          { response: { status: 429, data: { message: 'Too many failed attempts. Try again in a few minutes.' } } }, 'Too many failed attempts. Try again in a few minutes.'],
    ['DB briefly down (503)',     { response: { status: 503, data: { message: 'Service temporarily unavailable. Please retry.' } } }, 'Service temporarily unavailable. Please retry.'],
    ['server unreachable',        { isAxiosError: true, message: 'Network Error' }, 'Cannot reach the server. Please check your connection and try again.'],
    ['object body with no message', { response: { status: 500, data: { error: 'Internal Server Error' } } }, 'Login failed. Please check your credentials.'],
    ['proxy HTML error page',     { response: { status: 502, data: '<html>Bad Gateway</html>' } }, 'Login failed. Please check your credentials.'],
  ])('%s → an honest, renderable message', async (_name, error, expected) => {
    api.post.mockRejectedValue(error);
    await mount();
    let result;
    await act(async () => { result = await auth.login('asha@oryfolks.com', 'x'); });
    expect(result).toEqual({ success: false, message: expected });
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
  });
});

describe('verifyTwoFactorLogin()', () => {
  it('posts the challenge + code and starts the session', async () => {
    api.post.mockResolvedValue({ data: SESSION });
    await mount();
    let result;
    await act(async () => { result = await auth.verifyTwoFactorLogin('chal-1', '123456'); });
    expect(api.post).toHaveBeenCalledWith('/auth/2fa/verify-login', { challengeToken: 'chal-1', code: '123456' });
    expect(result).toEqual({ success: true, role: 'hr', mustChangePassword: false });
    expect(auth.user).toMatchObject({ username: 'asha' });
  });

  it('an empty / token-less response is a failure result, not undefined (it threw with the spinner stuck)', async () => {
    api.post.mockResolvedValue({ data: {} });
    await mount();
    let result;
    await act(async () => { result = await auth.verifyTwoFactorLogin('chal-1', '123456'); });
    expect(result.success).toBe(false);
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
  });

  it('a wrong code keeps the challenge alive (retry is possible)', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'Invalid code' } } });
    await mount();
    let result;
    await act(async () => { result = await auth.verifyTwoFactorLogin('chal-1', '000000'); });
    expect(result).toEqual({ success: false, message: 'Invalid code', challengeExpired: false });
  });

  it('an expired / used challenge is flagged so the UI can send the user back to sign in', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'This login attempt has expired. Please sign in again.' } } });
    await mount();
    let result;
    await act(async () => { result = await auth.verifyTwoFactorLogin('chal-1', '123456'); });
    expect(result.success).toBe(false);
    expect(result.challengeExpired).toBe(true);
  });

  it('a 429 lockout is NOT treated as an expired challenge', async () => {
    api.post.mockRejectedValue({ response: { status: 429, data: { message: 'Too many failed attempts. Try again in a few minutes.' } } });
    await mount();
    let result;
    await act(async () => { result = await auth.verifyTwoFactorLogin('chal-1', '123456'); });
    expect(result.challengeExpired).toBe(false);
    expect(result.message).toMatch(/too many failed attempts/i);
  });

  it('says the server is unreachable when there is no response', async () => {
    api.post.mockRejectedValue({ isAxiosError: true });
    await mount();
    let result;
    await act(async () => { result = await auth.verifyTwoFactorLogin('chal-1', '123456'); });
    expect(result.message).toMatch(/cannot reach the server/i);
  });
});

describe('logout()', () => {
  it('expires the server cookie as well as clearing local state', async () => {
    api.post.mockResolvedValue({ data: SESSION });
    await mount();
    await act(async () => { await auth.login('asha@oryfolks.com', 'Str0ng!Pass'); });
    expect(localStorage.getItem('ofps_access_token')).toBeTruthy();

    api.post.mockClear();
    api.post.mockResolvedValue({ data: { message: 'Logged out successfully' } });
    await act(async () => { auth.logout(); });

    // The Bearer token is captured BEFORE local state is cleared (axios would otherwise attach nothing),
    // so the server can revoke it even if the browser holds no cookie.
    expect(api.post).toHaveBeenCalledWith(
      '/auth/logout', null, { headers: { Authorization: `Bearer ${SESSION.accessToken}` } });
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
    expect(localStorage.getItem('ofps_employee_id')).toBeNull();
    expect(auth.user).toBeNull();
  });

  it.each([
    ['the request rejects', () => api.post.mockRejectedValue(new Error('offline'))],
    ['the call throws synchronously', () => api.post.mockImplementation(() => { throw new Error('boom'); })],
    ['api.post returns nothing', () => api.post.mockReturnValue(undefined)],
  ])('still signs out locally when %s', async (_name, arrange) => {
    api.post.mockResolvedValue({ data: SESSION });
    await mount();
    await act(async () => { await auth.login('asha@oryfolks.com', 'Str0ng!Pass'); });

    api.post.mockReset();
    arrange();
    await act(async () => { auth.logout(); });
    expect(localStorage.getItem('ofps_access_token')).toBeNull();
    expect(auth.user).toBeNull();
  });
});
