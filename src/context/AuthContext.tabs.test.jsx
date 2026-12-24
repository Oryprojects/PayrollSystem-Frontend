import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import api from '../services/api';
import { toast } from 'sonner';

vi.mock('../services/api', () => ({ default: { post: vi.fn(async () => ({ data: {} })), get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const tokenFor = (sub, role, serial = 0) => {
  const iat = Math.floor(Date.now() / 1000) + serial;
  return `${b64({ alg: 'HS256' })}.${b64({ sub, role, email: `${sub}@x`, id: 1, iat, exp: iat + 1800 })}.sig`;
};

// One browser TAB keeps its own sign-in in sessionStorage; localStorage holds the copy that NEW tabs start from. Another tab can
// only reach this tab through localStorage, which is what these tests use to stand in for it.
const tab = () => sessionStorage.getItem('ofps_access_token');
const latest = () => localStorage.getItem('ofps_access_token');

let auth;
const capture = (value) => { auth = value; };
const Probe = ({ onAuth }) => {
  const value = useAuth();
  onAuth(value);
  return <div data-testid="who">{value.user?.username ?? 'nobody'}</div>;
};
const mount = async () => { await act(async () => { render(<AuthProvider><Probe onAuth={capture} /></AuthProvider>); }); };
const mountReloadedTabAs = async (sub, role) => {
  sessionStorage.setItem('ofps_access_token', tokenFor(sub, role));
  await mount();
};
const otherTabSignsIn = (token, name) => act(async () => {
  localStorage.setItem('ofps_access_token', token);
  if (name) localStorage.setItem('ofps_employee_name', name);
  window.dispatchEvent(new StorageEvent('storage', { key: 'ofps_access_token' }));
  window.dispatchEvent(new Event('focus'));
  await vi.advanceTimersByTimeAsync(1000);
});

describe('one sign-in per tab: two accounts at once in one browser (BUG-03)', () => {
  let replaceSpy;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, replace: replaceSpy }, writable: true });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('a tab stays on its own account when another tab signs in as someone else', async () => {
    await mountReloadedTabAs('employee', 'employee');
    const own = tab();

    await otherTabSignsIn(tokenFor('hr', 'hr'), 'Demo HR');

    expect(screen.getByTestId('who')).toHaveTextContent('employee');
    expect(tab()).toBe(own);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();   // no "this browser is now signed in as..." any more
  });

  it('a tab stays signed in when another tab signs out', async () => {
    await mountReloadedTabAs('employee', 'employee');
    await act(async () => {
      localStorage.removeItem('ofps_access_token');
      window.dispatchEvent(new StorageEvent('storage', { key: 'ofps_access_token' }));
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByTestId('who')).toHaveTextContent('employee');
  });

  it('a new tab starts from the most recent sign-in, so it need not ask for the password again', async () => {
    localStorage.setItem('ofps_access_token', tokenFor('hr', 'hr'));
    localStorage.setItem('ofps_employee_id', 'EMP-HR');
    localStorage.setItem('ofps_employee_name', 'Demo HR');

    await mount();

    expect(screen.getByTestId('who')).toHaveTextContent('hr');
    expect(auth.user.employeeId).toBe('EMP-HR');
    expect(auth.user.name).toBe('Demo HR');
    expect(tab()).toBeTruthy();
  });

  it('and swaps the copied token for one of its own at once, so signing out here cannot end the other tab', async () => {
    const copy = tokenFor('hr', 'hr');
    const own = tokenFor('hr', 'hr', 7);
    api.post.mockResolvedValue({ data: { accessToken: own } });
    localStorage.setItem('ofps_access_token', copy);

    await mount();

    expect(api.post).toHaveBeenCalledWith('/auth/refresh-session');
    expect(tab()).toBe(own);
    expect(latest()).toBe(own);
  });

  it('a tab that already has its own sign-in does not ask for another token', async () => {
    localStorage.setItem('ofps_access_token', tokenFor('hr', 'hr'));
    await mountReloadedTabAs('employee', 'employee');
    expect(api.post).not.toHaveBeenCalledWith('/auth/refresh-session');
    expect(screen.getByTestId('who')).toHaveTextContent('employee');
  });

  it('a new tab with no sign-in anywhere is signed out', async () => {
    await mount();
    expect(screen.getByTestId('who')).toHaveTextContent('nobody');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('signing out ends this tab only, and a new tab no longer starts from the account that signed out', async () => {
    const own = tokenFor('employee', 'employee');
    sessionStorage.setItem('ofps_access_token', own);
    localStorage.setItem('ofps_access_token', own);
    await mount();

    await act(async () => { auth.logout(); });

    expect(screen.getByTestId('who')).toHaveTextContent('nobody');
    expect(tab()).toBeNull();
    expect(latest()).toBeNull();
    expect(api.post).toHaveBeenCalledWith('/auth/logout', null, { headers: { Authorization: `Bearer ${own}` } });
  });

  it('signing out leaves a different account\'s latest sign-in for new tabs alone', async () => {
    const hr = tokenFor('hr', 'hr');
    await mountReloadedTabAs('employee', 'employee');
    localStorage.setItem('ofps_access_token', hr);   // another tab signed in as HR after this tab did

    await act(async () => { auth.logout(); });

    expect(tab()).toBeNull();
    expect(latest()).toBe(hr);
  });

  it('signing in here keeps this tab\'s own ID and name, and makes this the account new tabs start from', async () => {
    api.post.mockResolvedValue({ data: { accessToken: tokenFor('manager', 'manager'), username: 'manager', role: 'manager', employeeId: 'EMP-M', name: 'Demo Manager' } });
    localStorage.setItem('ofps_access_token', tokenFor('hr', 'hr'));
    localStorage.setItem('ofps_employee_id', 'EMP-HR');
    await mountReloadedTabAs('employee', 'employee');

    await act(async () => { await auth.login('manager@x', 'Passw0rd!'); });

    expect(screen.getByTestId('who')).toHaveTextContent('manager');
    expect(sessionStorage.getItem('ofps_employee_id')).toBe('EMP-M');
    expect(localStorage.getItem('ofps_employee_id')).toBe('EMP-M');
    expect(latest()).toBe(tab());
  });
});
