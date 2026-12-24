import { describe, it, expect, beforeEach } from 'vitest';
import {
  accountOf, getToken, getEmployeeId, getEmployeeName, adoptLatestSignIn, saveSignIn, saveToken, clearSignIn,
} from './signIn';

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (sub, serial = 0) => `${b64({ alg: 'HS256' })}.${b64({ sub, role: 'employee', n: serial })}.sig`;

const tab = (key = 'ofps_access_token') => sessionStorage.getItem(key);
const latest = (key = 'ofps_access_token') => localStorage.getItem(key);

describe('the sign-in kept per tab', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('reads the account from a token and gives null for anything unreadable', () => {
    expect(accountOf(jwt('asha'))).toBe('asha');
    expect(accountOf('not-a-token')).toBeNull();
    expect(accountOf(null)).toBeNull();
    expect(accountOf(`${b64({})}.${b64({ role: 'x' })}.sig`)).toBeNull();
  });

  it('a tab with no sign-in of its own takes a copy of the latest one', () => {
    localStorage.setItem('ofps_access_token', jwt('hr'));
    localStorage.setItem('ofps_employee_id', 'EMP-HR');
    localStorage.setItem('ofps_employee_name', 'Demo HR');

    expect(adoptLatestSignIn()).toBe(true);

    expect(getToken()).toBe(jwt('hr'));
    expect(getEmployeeId()).toBe('EMP-HR');
    expect(getEmployeeName()).toBe('Demo HR');
  });

  it('a tab that has its own sign-in keeps it, and nothing happens when there is no latest one', () => {
    sessionStorage.setItem('ofps_access_token', jwt('employee'));
    localStorage.setItem('ofps_access_token', jwt('hr'));
    expect(adoptLatestSignIn()).toBe(false);
    expect(getToken()).toBe(jwt('employee'));

    sessionStorage.clear(); localStorage.clear();
    expect(adoptLatestSignIn()).toBe(false);
    expect(getToken()).toBeNull();
  });

  it('a tab reads only its own sign-in, never the latest copy', () => {
    localStorage.setItem('ofps_access_token', jwt('hr'));
    localStorage.setItem('ofps_employee_id', 'EMP-HR');
    expect(getToken()).toBeNull();
    expect(getEmployeeId()).toBeNull();
  });

  it('a sign-in is the tab\'s own and the latest, and the previous account\'s ID and name never stay beside the new token', () => {
    saveSignIn(jwt('hr'), 'EMP-HR', 'Demo HR');
    saveSignIn(jwt('admin'), null, null);

    expect(tab()).toBe(jwt('admin'));
    expect(latest()).toBe(jwt('admin'));
    expect(tab('ofps_employee_id')).toBeNull();
    expect(latest('ofps_employee_name')).toBeNull();
  });

  it('a renewed token replaces the latest only when it is the same account', () => {
    sessionStorage.setItem('ofps_access_token', jwt('employee', 1));
    localStorage.setItem('ofps_access_token', jwt('employee', 1));
    saveToken(jwt('employee', 2));
    expect(tab()).toBe(jwt('employee', 2));
    expect(latest()).toBe(jwt('employee', 2));

    localStorage.setItem('ofps_access_token', jwt('hr', 1));   // another tab signed in as HR since
    saveToken(jwt('employee', 3));
    expect(tab()).toBe(jwt('employee', 3));
    expect(latest()).toBe(jwt('hr', 1));
  });

  it('signing out clears the tab, and the latest only when it is the same account', () => {
    saveSignIn(jwt('employee'), 'EMP-1', 'Demo Employee');
    clearSignIn();
    expect(tab()).toBeNull();
    expect(tab('ofps_employee_id')).toBeNull();
    expect(latest()).toBeNull();
    expect(latest('ofps_employee_name')).toBeNull();

    sessionStorage.setItem('ofps_access_token', jwt('employee'));
    localStorage.setItem('ofps_access_token', jwt('hr'));
    localStorage.setItem('ofps_employee_id', 'EMP-HR');
    clearSignIn();
    expect(tab()).toBeNull();
    expect(latest()).toBe(jwt('hr'));
    expect(latest('ofps_employee_id')).toBe('EMP-HR');
  });
});
