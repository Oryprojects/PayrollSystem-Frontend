import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { AuthProvider } from './AuthContext';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const makeToken = (iatMs, lifeMs = 30 * 60 * 1000) =>
  `${b64({ alg: 'HS256' })}.${b64({ sub: 'u', role: 'employee', email: 'u@x', id: 1,
    iat: Math.floor(iatMs / 1000), exp: Math.floor((iatMs + lifeMs) / 1000) })}.sig`;

const MIN = 60 * 1000;
let replaceSpy;

// a tab that already has its own sign-in (a reloaded tab): the sign-in is kept per tab, in sessionStorage
const mountSession = async (token) => {
  sessionStorage.setItem('ofps_access_token', token);
  await act(async () => { render(<AuthProvider><div>app</div></AuthProvider>); });
};
const advance = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const touch = () => act(async () => { document.dispatchEvent(new Event('keydown', { bubbles: true })); });

describe('idle session policy', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-07T10:00:00Z'));
    localStorage.clear();
    replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, replace: replaceSpy }, writable: true });
    api.post.mockReset();
    api.post.mockImplementation(async (url) =>
      url === '/auth/refresh-session' ? { data: { accessToken: makeToken(Date.now()) } } : { data: {} });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('an active user keeps getting a fresh token and is never logged out', async () => {
    await mountSession(makeToken(Date.now()));
    for (let i = 0; i < 60; i++) { await touch(); await advance(MIN); }   // an hour of constant work
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(api.post.mock.calls.filter(c => c[0] === '/auth/refresh-session').length).toBeGreaterThan(10);
  });

  it('a 22-minute pause after working does not log the user out (idle < 30 min)', async () => {
    await mountSession(makeToken(Date.now()));
    for (let i = 0; i < 9; i++) { await touch(); await advance(MIN); }    // working for 9 min
    await advance(22 * MIN);                                              // away for 22 min, token is 31 min old
    expect(replaceSpy).not.toHaveBeenCalled();
    await touch(); await advance(MIN);                                    // comes back and clicks
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  it('a genuinely idle session still ends after 30 minutes without activity', async () => {
    await mountSession(makeToken(Date.now()));
    await touch(); await advance(MIN);
    await advance(32 * MIN);
    expect(replaceSpy).toHaveBeenCalledWith('/auth?session=expired');
  });

  it('activity in another tab keeps this tab signed in', async () => {
    await mountSession(makeToken(Date.now()));
    await touch();
    for (let i = 0; i < 40; i++) {
      await advance(MIN);
      localStorage.setItem('ofps_last_activity', String(Date.now()));   // the OTHER tab is being used
    }
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  describe('session expiry switched off on the server (the token lasts a year)', () => {
    const YEAR = 365 * 24 * 60 * MIN;

    it('an untouched session is NOT signed out after hours, and the token is never renewed', async () => {
      await mountSession(makeToken(Date.now(), YEAR));
      await touch(); await advance(MIN);
      await advance(5 * 60 * MIN);                                          // five hours with nobody there
      expect(replaceSpy).not.toHaveBeenCalled();
      expect(api.post.mock.calls.filter(c => c[0] === '/auth/refresh-session')).toHaveLength(0);
      expect(sessionStorage.getItem('ofps_access_token')).toBeTruthy();
    });

    it('is still the case with the normal 30-minute token: the same idle time DOES sign out (the switch is honoured per token)', async () => {
      await mountSession(makeToken(Date.now()));
      await touch(); await advance(MIN);
      await advance(5 * 60 * MIN);
      expect(replaceSpy).toHaveBeenCalledWith('/auth?session=expired');
    });

    it('a token that has really lapsed still ends the session', async () => {
      // issued two years ago for a year: exp is in the past
      await mountSession(makeToken(Date.now() - 2 * YEAR, YEAR));
      await advance(2 * MIN);
      expect(sessionStorage.getItem('ofps_access_token')).toBeNull();
    });

    it('sessionNeverExpires reads the stored token, and never throws on rubbish', async () => {
      const { sessionNeverExpires } = await import('../utils/sessionExpiry');
      expect(sessionNeverExpires(makeToken(Date.now(), YEAR))).toBe(true);
      expect(sessionNeverExpires(makeToken(Date.now()))).toBe(false);
      expect(sessionNeverExpires('not-a-token')).toBe(false);
      expect(sessionNeverExpires(null)).toBe(false);
    });
  });

  it('a PC clock running 10 minutes fast does not expire a healthy token early', async () => {
    const serverNow = Date.now();
    vi.setSystemTime(new Date(serverNow + 10 * MIN));                    // this PC is 10 min ahead
    localStorage.setItem('ofps_clock_offset_ms', String(-10 * MIN));      // what storeToken records
    await mountSession(makeToken(serverNow - 25 * MIN));                  // issued 25 min ago in server time
    await touch(); await advance(MIN);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('ofps_access_token')).toBeTruthy();   // not cleared as "expired"
  });
});
