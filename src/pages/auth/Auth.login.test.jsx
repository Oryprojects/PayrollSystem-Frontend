import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useNavigationType, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

import Auth from './Auth';


vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));
vi.mock('../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock('../../context/SettingsContext', () => ({ useSettings: () => ({ companyName: 'Acme' }) }));
vi.mock('../../utils/emailService', () => ({
  sendVerificationEmail: vi.fn(), verifyCode: vi.fn(), resendVerificationCode: vi.fn(),
  requestPasswordReset: vi.fn(), verifyResetCode: vi.fn(), resetPasswordWithCode: vi.fn(),
}));

const authMock = {
  user: null, loading: false,
  login: vi.fn(), verifyTwoFactorLogin: vi.fn(),
  signup: vi.fn(), completeRegistration: vi.fn(), logout: vi.fn(), changePassword: vi.fn(),
};
vi.mock('../../context/AuthContext', () => ({ useAuth: () => authMock }));

// A destination that reports HOW the app got there (PUSH vs REPLACE) and where.
const Dest = ({ name }) => {
  const type = useNavigationType();
  const { pathname, search } = useLocation();
  return <div data-testid="dest">{`${name}|${type}|${pathname}${search}`}</div>;
};

const renderAuth = (entry = '/auth') => render(
  <MemoryRouter initialEntries={[entry]}>
    <Routes>
      <Route path="/auth" element={<Auth />} />
      <Route path="/admin" element={<Dest name="admin" />} />
      <Route path="/hr" element={<Dest name="hr" />} />
      <Route path="/manager" element={<Dest name="manager" />} />
      <Route path="/employee" element={<Dest name="employee" />} />
      <Route path="/hr/attendance" element={<Dest name="deep" />} />
    </Routes>
  </MemoryRouter>,
);

// Both panels are always in the DOM; the Sign In form is the one without a username field.
const loginFormEl = () => Array.from(document.querySelectorAll('form')).find((f) => !f.querySelector('input[name="username"]'));
const loginForm = () => within(loginFormEl());
const emailInput = () => loginFormEl().querySelector('input[name="email"]');
const passwordInput = () => loginFormEl().querySelector('input[name="password"]');

const signIn = async (user, { email = 'asha@oryfolks.com', password = 'Str0ng!Pass' } = {}) => {
  if (email) await user.type(emailInput(), email);
  if (password) await user.type(passwordInput(), password);
  await user.click(loginForm().getByRole('button', { name: /sign in|signing in/i }));
};
const dest = () => screen.getByTestId('dest').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  authMock.user = null;
  authMock.loading = false;
  authMock.login.mockResolvedValue({ success: true, role: 'employee', mustChangePassword: false });
});

describe('Sign In form — email only', () => {
  it('only accepts an email address: a bare username is rejected before any request', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { email: 'asha', password: 'Str0ng!Pass' });
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(authMock.login).not.toHaveBeenCalled();
  });

  it('requires both fields, with messages', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { email: '', password: '' });
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authMock.login).not.toHaveBeenCalled();
  });

  it('does NOT impose the signup length rule on sign-in — an older short password must still reach the server', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { password: 'abc' });
    expect(authMock.login).toHaveBeenCalledWith('asha@oryfolks.com', 'abc');
  });

  it('trims the email', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { email: '  asha@oryfolks.com  ' });
    expect(authMock.login).toHaveBeenCalledWith('asha@oryfolks.com', 'Str0ng!Pass');
  });
});

describe('signing in', () => {
  it.each([
    ['employee', '/employee'], ['manager', '/manager'], ['hr', '/hr'], ['admin', '/admin'],
  ])('a %s lands on %s — and the login page is REPLACED in history, not left behind', async (role, path) => {
    authMock.login.mockResolvedValue({ success: true, role, mustChangePassword: false });
    const user = userEvent.setup();
    renderAuth();
    await signIn(user);
    expect(dest()).toBe(`${role}|REPLACE|${path}`);
  });

  it('goes back to the page the user was originally trying to open', async () => {
    const user = userEvent.setup();
    renderAuth({ pathname: '/auth', state: { from: { pathname: '/hr/attendance', search: '?month=2026-11' } } });
    await signIn(user);
    expect(dest()).toBe('deep|REPLACE|/hr/attendance?month=2026-11');
  });

  it('tolerates a "from" with no search string', async () => {
    const user = userEvent.setup();
    renderAuth({ pathname: '/auth', state: { from: { pathname: '/hr/attendance' } } });
    await signIn(user);
    expect(dest()).toBe('deep|REPLACE|/hr/attendance');
  });

  it('a failed login shows the server message and stays on the form', async () => {
    authMock.login.mockResolvedValue({ success: false, message: 'Invalid username or password' });
    const user = userEvent.setup();
    renderAuth();
    await signIn(user);
    expect(toast.error).toHaveBeenCalledWith('Invalid username or password');
    expect(screen.queryByTestId('dest')).toBeNull();
  });

  it('shows the lockout message when the server rate-limits', async () => {
    authMock.login.mockResolvedValue({ success: false, message: 'Too many failed attempts. Try again in a few minutes.' });
    const user = userEvent.setup();
    renderAuth();
    await signIn(user);
    expect(toast.error).toHaveBeenCalledWith('Too many failed attempts. Try again in a few minutes.');
  });

  it('a double-click sends ONE login (each failure counts toward the lockout) and locks the button', async () => {
    let release;
    authMock.login.mockReturnValue(new Promise((r) => { release = r; }));
    const user = userEvent.setup();
    renderAuth();
    await user.type(emailInput(), 'asha@oryfolks.com');
    await user.type(passwordInput(), 'Str0ng!Pass');
    await user.dblClick(loginForm().getByRole('button', { name: /sign in/i }));

    expect(authMock.login).toHaveBeenCalledTimes(1);
    expect(loginForm().getByRole('button', { name: /signing in/i })).toBeDisabled();

    await act(async () => { release({ success: true, role: 'employee', mustChangePassword: false }); });
    expect(dest()).toBe('employee|REPLACE|/employee');
  });
});

describe('already signed in', () => {
  it('opening /auth with a valid session goes straight to the dashboard', async () => {
    authMock.user = { role: 'hr', username: 'asha' };
    renderAuth();
    expect(await screen.findByTestId('dest')).toHaveTextContent('hr|REPLACE|/hr');
  });

  it('waits for the stored session to be read before deciding', async () => {
    authMock.loading = true;
    authMock.user = null;
    const { rerender } = renderAuth();
    expect(screen.queryByTestId('dest')).toBeNull();      // still loading — no redirect, no flash
    authMock.loading = false;
    authMock.user = { role: 'admin', username: 'root' };
    rerender(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/admin" element={<Dest name="admin" />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('dest')).toHaveTextContent('admin|');
  });

  it('shows the form to someone who is not signed in', () => {
    renderAuth();
    expect(screen.queryByTestId('dest')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeInTheDocument();
  });
});

describe('first login on a temporary password', () => {
  beforeEach(() => {
    authMock.login.mockResolvedValue({ success: true, role: 'employee', mustChangePassword: true });
  });

  it('shows the prompt instead of navigating', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { password: 'Temp#12345678' });
    expect(await screen.findByText('Set your own password')).toBeInTheDocument();
    expect(screen.queryByTestId('dest')).toBeNull();
  });

  it('each password box on the prompt has a show control that reveals what was typed', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { password: 'Temp#12345678' });
    const first = await screen.findByPlaceholderText('New password');
    const second = screen.getByPlaceholderText('Confirm new password');
    expect(first).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show new password' }));
    expect(first).toHaveAttribute('type', 'text');
    expect(second).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(second).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide new password' }));
    expect(first).toHaveAttribute('type', 'password');
    expect(authMock.changePassword).not.toHaveBeenCalled();
  });

  it('"Remind me later" continues to the dashboard', async () => {
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { password: 'Temp#12345678' });
    await user.click(await screen.findByRole('button', { name: 'Remind me later' }));
    expect(dest()).toBe('employee|REPLACE|/employee');
  });

  it('changing it signs out exactly once (one logout, which also expires the cookie) and asks for a fresh login', async () => {
    authMock.changePassword.mockResolvedValue({ data: { message: 'Password changed successfully' } });
    const user = userEvent.setup();
    renderAuth();
    await signIn(user, { password: 'Temp#12345678' });
    await user.type(await screen.findByPlaceholderText('New password'), 'N3w!Passw0rd');
    await user.type(screen.getByPlaceholderText('Confirm new password'), 'N3w!Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    expect(authMock.changePassword).toHaveBeenCalledTimes(1);
    expect(authMock.changePassword).toHaveBeenCalledWith('Temp#12345678', 'N3w!Passw0rd');
    expect(authMock.logout).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('Password updated — please log in with your new password.');
  });
});

describe('two-factor sign-in', () => {
  const to2fa = async (user) => {
    authMock.login.mockResolvedValue({ success: false, twoFactorRequired: true, challengeToken: 'chal-1', username: 'asha' });
    renderAuth();
    await signIn(user);
    await screen.findByText('Two-Factor Authentication');
  };
  const box = (n) => screen.getByLabelText(`Authenticator code digit ${n}`);

  it('a pasted code fills all six boxes; Enter submits it once → dashboard', async () => {
    authMock.verifyTwoFactorLogin.mockResolvedValue({ success: true, role: 'hr', mustChangePassword: false });
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(box(1));
    await user.paste('123456');
    for (let i = 1; i <= 6; i++) expect(box(i)).toHaveValue(String(i));
    await user.keyboard('{Enter}');

    expect(authMock.verifyTwoFactorLogin).toHaveBeenCalledTimes(1);
    expect(authMock.verifyTwoFactorLogin).toHaveBeenCalledWith('chal-1', '123456');
    expect(dest()).toBe('hr|REPLACE|/hr');
  });

  it('pasting text with spaces/dashes still extracts the digits', async () => {
    authMock.verifyTwoFactorLogin.mockResolvedValue({ success: true, role: 'hr', mustChangePassword: false });
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(box(1));
    await user.paste('123 456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(authMock.verifyTwoFactorLogin).toHaveBeenCalledWith('chal-1', '123456');
  });

  it('an incomplete code is rejected locally', async () => {
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(box(1));
    await user.paste('12');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(screen.getByText('Please enter the complete 6-digit code')).toBeInTheDocument();
    expect(authMock.verifyTwoFactorLogin).not.toHaveBeenCalled();
  });

  it('a wrong code shows the error and stays so the user can retry', async () => {
    authMock.verifyTwoFactorLogin.mockResolvedValue({ success: false, message: 'Invalid code', challengeExpired: false });
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(box(1));
    await user.paste('000000');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Invalid code')).toBeInTheDocument();
    expect(screen.getByText('Two-Factor Authentication')).toBeInTheDocument();
  });

  it('an expired challenge sends the user back to sign in, with the reason', async () => {
    authMock.verifyTwoFactorLogin.mockResolvedValue({
      success: false, challengeExpired: true, message: 'This login attempt has expired. Please sign in again.',
    });
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(box(1));
    await user.paste('123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(toast.error).toHaveBeenCalledWith('This login attempt has expired. Please sign in again.');
    expect(screen.queryByText('Two-Factor Authentication')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeInTheDocument();
  });

  it.each([
    ['abcd1234',    'ABCD-1234'],     // no dash, lower case — how people copy it from a printout
    ['abcd-1234',   'ABCD-1234'],
    [' ABCD 1234 ', 'ABCD-1234'],
    ['ABCD-1234',   'ABCD-1234'],
  ])('backup code "%s" is sent as %s', async (typed, sent) => {
    authMock.verifyTwoFactorLogin.mockResolvedValue({ success: true, role: 'hr', mustChangePassword: false });
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(screen.getByRole('button', { name: 'Use a backup code instead' }));
    await user.type(screen.getByLabelText('Backup code'), typed);
    await user.keyboard('{Enter}');
    expect(authMock.verifyTwoFactorLogin).toHaveBeenCalledWith('chal-1', sent);
  });

  it('"Back to Sign In" abandons the challenge', async () => {
    const user = userEvent.setup();
    await to2fa(user);
    await user.click(screen.getByRole('button', { name: /back to sign in/i }));
    expect(screen.queryByText('Two-Factor Authentication')).toBeNull();
    expect(authMock.verifyTwoFactorLogin).not.toHaveBeenCalled();
  });
});
