import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import api from './api';
import { beginSignInSwap, endSignInSwap } from './signInSwap';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

// A sign-in is kept per tab (sessionStorage); localStorage holds the copy that new tabs start from.
const tab = () => sessionStorage.getItem('ofps_access_token');
const latest = () => localStorage.getItem('ofps_access_token');
const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwtFor = (sub) => `${b64({ alg: 'HS256' })}.${b64({ sub, role: 'employee' })}.sig`;

const refused = (authorization) => ({ response: { status: 401 }, config: { url: '/notifications', headers: { Authorization: authorization } } });
const answer401 = (error) => api.interceptors.response.handlers[0].rejected(error).catch(() => {});

describe('401 and a sign-in that has been replaced', () => {
  let replaceSpy;
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, replace: replaceSpy }, writable: true });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('a refused request carrying the stored token still ends the session', async () => {
    sessionStorage.setItem('ofps_access_token', 'current');
    await answer401(refused('Bearer current'));
    await vi.advanceTimersByTimeAsync(700);
    expect(tab()).toBeNull();
    expect(replaceSpy).toHaveBeenCalledWith('/auth?session=expired');
  });

  it('a late refusal of an OLD token leaves the newer sign-in of this tab alone', async () => {
    sessionStorage.setItem('ofps_access_token', 'newer');
    await answer401(refused('Bearer old'));
    await vi.advanceTimersByTimeAsync(700);
    expect(tab()).toBe('newer');
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  it('a refusal ends THIS tab only: another account signed in elsewhere stays the latest sign-in', async () => {
    const mine = jwtFor('employee');
    const other = jwtFor('hr');
    sessionStorage.setItem('ofps_access_token', mine);
    localStorage.setItem('ofps_access_token', other);        // another tab signed in as HR after this tab did
    await answer401(refused(`Bearer ${mine}`));
    await vi.advanceTimersByTimeAsync(700);
    expect(tab()).toBeNull();
    expect(latest()).toBe(other);
  });

  it('a refusal also removes the latest sign-in when it is the same account, so a new tab does not come up signed in', async () => {
    const mine = jwtFor('employee');
    sessionStorage.setItem('ofps_access_token', mine);
    localStorage.setItem('ofps_access_token', jwtFor('employee'));
    await answer401(refused(`Bearer ${mine}`));
    await vi.advanceTimersByTimeAsync(700);
    expect(latest()).toBeNull();
  });
});

// Changing your password ends the sign-in this browser is using; the new one arrives with the answer.
describe('401 while a password change is swapping the sign-in', () => {
  let replaceSpy;
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, replace: replaceSpy }, writable: true });
    sessionStorage.setItem('ofps_access_token', 'old');
    beginSignInSwap();
  });
  afterEach(() => { vi.useRealTimers(); });

  it('a background request refused in the gap does not sign the person out once the new sign-in is stored', async () => {
    await answer401(refused('Bearer old'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(tab()).toBe('old');   // not judged yet
    sessionStorage.setItem('ofps_access_token', 'new');
    endSignInSwap();
    await vi.advanceTimersByTimeAsync(800);
    expect(tab()).toBe('new');
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  it('if the swap ends with no new sign-in, the refusal counts', async () => {
    await answer401(refused('Bearer old'));
    endSignInSwap();
    await vi.advanceTimersByTimeAsync(800);
    expect(tab()).toBeNull();
    expect(replaceSpy).toHaveBeenCalledWith('/auth?session=expired');
  });

  it('a note left behind by a tab closed half-way stops counting after a minute', async () => {
    await vi.advanceTimersByTimeAsync(61 * 1000);
    await answer401(refused('Bearer old'));
    await vi.advanceTimersByTimeAsync(700);
    expect(tab()).toBeNull();
  });
});
