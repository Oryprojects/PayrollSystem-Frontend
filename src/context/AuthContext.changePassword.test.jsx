import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
vi.mock('../utils/sessionExpiry', () => ({ sessionNeverExpires: () => false }));

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const tokenFor = (sub, serial = 0) => {
  const iat = Math.floor(Date.now() / 1000) + serial;
  return `${b64({ alg: 'HS256' })}.${b64({ sub, role: 'employee', email: `${sub}@x`, id: 1, iat, exp: iat + 1800 })}.sig`;
};
// A sign-in is kept per tab (sessionStorage); localStorage holds the copy that new tabs start from.
const stored = () => sessionStorage.getItem('ofps_access_token');
const latest = () => localStorage.getItem('ofps_access_token');
const swapping = () => sessionStorage.getItem('ofps_signin_swap') !== null;

let auth;
const capture = (value) => { auth = value; };
const Probe = ({ onAuth }) => {
  const value = useAuth();
  onAuth(value);
  return <div data-testid="who">{value.user?.username ?? 'nobody'}</div>;
};
const mountAs = async (token) => {
  sessionStorage.setItem('ofps_access_token', token);   // a tab that already has its own sign-in (a reloaded tab)
  await act(async () => { render(<AuthProvider><Probe onAuth={capture} /></AuthProvider>); });
};

describe('changing your own password', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
  });
  afterEach(() => { vi.useRealTimers(); });

  it('stores the new sign-in the server sends back, so the person stays signed in', async () => {
    const old = tokenFor('asha');
    const fresh = tokenFor('asha', 5);
    let sentWhileSwapping;
    api.post.mockImplementation(async () => { sentWhileSwapping = swapping(); return { data: { accessToken: fresh } }; });
    await mountAs(old);

    await act(async () => { await auth.changePassword('Old!Pass123', 'N3w!Passw0rd'); });

    expect(api.post).toHaveBeenCalledWith('/auth/change-password', { currentPassword: 'Old!Pass123', newPassword: 'N3w!Passw0rd' });
    expect(sentWhileSwapping).toBe(true);
    expect(stored()).toBe(fresh);
    expect(swapping()).toBe(false);
    expect(screen.getByTestId('who')).toHaveTextContent('asha');
  });

  it('also keeps the copy new tabs start from on the new sign-in when it is the same account', async () => {
    const old = tokenFor('asha');
    const fresh = tokenFor('asha', 5);
    api.post.mockImplementation(async () => ({ data: { accessToken: fresh } }));
    localStorage.setItem('ofps_access_token', old);
    await mountAs(old);

    await act(async () => { await auth.changePassword('Old!Pass123', 'N3w!Passw0rd'); });

    expect(latest()).toBe(fresh);
  });

  it('a refused change throws to the caller and leaves the sign-in as it was', async () => {
    const old = tokenFor('asha');
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'Current password is incorrect' } } });
    await mountAs(old);

    await act(async () => {
      await expect(auth.changePassword('wrong', 'N3w!Passw0rd')).rejects.toMatchObject({ response: { status: 400 } });
    });

    expect(stored()).toBe(old);
    expect(swapping()).toBe(false);
  });

  it('keeps this tab on its own account when another tab signed in as someone else meanwhile, and leaves that tab\'s sign-in the latest', async () => {
    const other = tokenFor('hr');
    const fresh = tokenFor('asha', 5);
    api.post.mockImplementation(async () => {
      localStorage.setItem('ofps_access_token', other);       // another tab signed in as HR
      return { data: { accessToken: fresh } };
    });
    await mountAs(tokenFor('asha'));

    await act(async () => { await auth.changePassword('Old!Pass123', 'N3w!Passw0rd'); });

    expect(stored()).toBe(fresh);
    expect(latest()).toBe(other);
    expect(screen.getByTestId('who')).toHaveTextContent('asha');
  });

  it('a session renewal that was on its way during the change does not bring the old sign-in back', async () => {
    const fresh = tokenFor('asha', 5);
    let answerRenewal;
    api.post.mockImplementation((url) => (url === '/auth/refresh-session'
      ? new Promise((resolve) => { answerRenewal = resolve; })
      : Promise.resolve({ data: { accessToken: fresh } })));
    await mountAs(tokenFor('asha'));
    await act(async () => { await vi.advanceTimersByTimeAsync(61 * 1000); });   // the renewal goes out
    expect(answerRenewal).toBeTypeOf('function');

    await act(async () => { await auth.changePassword('Old!Pass123', 'N3w!Passw0rd'); });
    await act(async () => { answerRenewal({ data: { accessToken: tokenFor('asha', 1) } }); });

    expect(stored()).toBe(fresh);
  });
});
