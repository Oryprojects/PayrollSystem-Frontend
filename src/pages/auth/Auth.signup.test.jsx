import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'sonner';

import Auth from './Auth';
import * as emailService from '../../utils/emailService';


vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));
vi.mock('../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock('../../context/SettingsContext', () => ({ useSettings: () => ({ companyName: 'Acme' }) }));
vi.mock('../../utils/emailService', () => ({
  sendVerificationEmail: vi.fn(),
  verifyCode: vi.fn(),
  resendVerificationCode: vi.fn(),
  requestPasswordReset: vi.fn(),
  verifyResetCode: vi.fn(),
  resetPasswordWithCode: vi.fn(),
}));

const authMock = {
  user: null, loading: false,
  login: vi.fn(), verifyTwoFactorLogin: vi.fn(),
  signup: vi.fn(), completeRegistration: vi.fn(), logout: vi.fn(),
};
vi.mock('../../context/AuthContext', () => ({ useAuth: () => authMock }));

const PENDING = { username: 'asha', email: 'asha@oryfolks.com', password: 'Str0ng!Pass', role: 'employee' };

const renderAuth = () => render(
  <MemoryRouter initialEntries={['/auth']}>
    <Routes><Route path="/auth" element={<Auth />} /></Routes>
  </MemoryRouter>,
);

// Both the Sign In and the Sign Up panels are always in the DOM (CSS slides one in),
// so the Sign Up form is found by its username field.
const formEl = () => document.querySelector('input[name="username"]').closest('form');
const signupForm = () => within(formEl());
// (the <label>s are not linked to their inputs, so fields are picked by name)
const input = (name) => formEl().querySelector(`input[name="${name}"]`);

const fillSignup = async (user, { username = 'asha', email = 'asha@oryfolks.com', password = 'Str0ng!Pass', confirm = password } = {}) => {
  await user.clear(input('username')); await user.type(input('username'), username);
  await user.clear(input('email'));    await user.type(input('email'), email);
  await user.clear(input('password')); await user.type(input('password'), password);
  await user.clear(input('confirmPassword')); await user.type(input('confirmPassword'), confirm);
};
const submitSignup = (user) => user.click(signupForm().getByRole('button', { name: /sign up|please wait/i }));

const enterCode = async (user, code = '123456') => {
  await user.click(screen.getByLabelText('Verification code digit 1'));
  await user.paste(code);
};

beforeEach(() => {
  vi.clearAllMocks();
  authMock.signup.mockResolvedValue({ success: true, user: PENDING });
  authMock.completeRegistration.mockResolvedValue({ success: true });
  emailService.sendVerificationEmail.mockResolvedValue({ success: true, emailFailed: false, rateLimited: false });
  emailService.verifyCode.mockResolvedValue({ success: true });
});

describe('Sign Up form', () => {
  it('shows the live password-rule checklist and ticks rules as the user types', async () => {
    const user = userEvent.setup();
    renderAuth();
    const f = signupForm();
    const rule = (text) => f.getByText(text).closest('li');

    expect(rule('At least 8 characters')).toHaveTextContent('radio_button_unchecked');
    await user.type(input('password'), 'abcdefgh');
    expect(rule('At least 8 characters')).toHaveTextContent('check_circle');
    expect(rule('One lowercase letter (a–z)')).toHaveTextContent('check_circle');
    expect(rule('One uppercase letter (A–Z)')).toHaveTextContent('radio_button_unchecked');
    expect(rule('One symbol (!@#$…)')).toHaveTextContent('radio_button_unchecked');

    await user.type(input('password'), 'A1!');
    for (const t of ['One uppercase letter (A–Z)', 'One number (0–9)', 'One symbol (!@#$…)']) {
      expect(rule(t)).toHaveTextContent('check_circle');
    }
  });

  it('flags a confirm-password mismatch as the user types, and clears it when they match', async () => {
    const user = userEvent.setup();
    renderAuth();
    const f = signupForm();
    await user.type(input('password'), 'Str0ng!Pass');
    await user.type(input('confirmPassword'), 'Str0ng!Pas');
    expect(f.getByRole('alert')).toHaveTextContent('Passwords do not match');
    await user.type(input('confirmPassword'), 's');
    expect(f.queryByRole('alert')).toBeNull();
  });

  it('does not call the server when the passwords differ', async () => {
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user, { confirm: 'Different1!' });
    await submitSignup(user);
    expect(toast.error).toHaveBeenCalledWith('Passwords do not match');
    expect(authMock.signup).not.toHaveBeenCalled();
  });

  it('shows the reason and stays on the form when signup() refuses (e.g. weak password / not whitelisted)', async () => {
    authMock.signup.mockResolvedValue({ success: false, message: 'Password must be at least 8 characters long.' });
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user, { password: 'abcdef' });
    await submitSignup(user);
    expect(toast.error).toHaveBeenCalledWith('Password must be at least 8 characters long.');
    expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
    expect(screen.queryByText('Verify Your Email')).toBeNull();
  });

  it('a double-click fires ONE signup, not two (and disables the button meanwhile)', async () => {
    let release;
    authMock.signup.mockReturnValue(new Promise((r) => { release = r; }));
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    const button = signupForm().getByRole('button', { name: /sign up/i });
    await user.dblClick(button);

    expect(authMock.signup).toHaveBeenCalledTimes(1);
    expect(signupForm().getByRole('button', { name: /please wait/i })).toBeDisabled();

    await act(async () => { release({ success: true, user: PENDING }); });
    expect(emailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
  });
});

describe('sending the verification code', () => {
  it('goes to the code screen on success', async () => {
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    expect(emailService.sendVerificationEmail).toHaveBeenCalledWith('asha@oryfolks.com');
    expect(await screen.findByText('Verify Your Email')).toBeInTheDocument();
  });

  it('a send failure shows the reason and stays on the form', async () => {
    emailService.sendVerificationEmail.mockResolvedValue({
      success: false, emailFailed: true, rateLimited: false, message: 'Email sending failed - please try again or contact HR.',
    });
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    expect(toast.error).toHaveBeenCalledWith('Email sending failed - please try again or contact HR.');
    expect(screen.queryByText('Verify Your Email')).toBeNull();
  });

  it('a rate-limited send (code mailed <1 min ago) still takes the user to the code screen', async () => {
    emailService.sendVerificationEmail.mockResolvedValue({
      success: false, emailFailed: false, rateLimited: true, message: 'Please wait a minute before requesting another code.',
    });
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    expect(await screen.findByText('Verify Your Email')).toBeInTheDocument();
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Please wait a minute'));
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('the code screen', () => {
  const toCodeScreen = async (user) => {
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    await screen.findByText('Verify Your Email');
  };

  it('a pasted 6-digit code fills all six boxes and verifies → account created', async () => {
    const user = userEvent.setup();
    await toCodeScreen(user);
    await enterCode(user, '123456');
    for (let i = 1; i <= 6; i++) {
      expect(screen.getByLabelText(`Verification code digit ${i}`)).toHaveValue(String(i));
    }
    await user.click(screen.getByRole('button', { name: 'Verify Email' }));

    expect(emailService.verifyCode).toHaveBeenCalledWith('asha@oryfolks.com', '123456');
    expect(authMock.completeRegistration).toHaveBeenCalledWith(PENDING);
    expect(await screen.findByText('Account Created')).toBeInTheDocument();
  });

  it('Enter in a code box verifies (once)', async () => {
    const user = userEvent.setup();
    await toCodeScreen(user);
    await enterCode(user, '123456');
    await user.keyboard('{Enter}');
    expect(emailService.verifyCode).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Account Created')).toBeInTheDocument();
  });

  it('an incomplete code is rejected locally', async () => {
    const user = userEvent.setup();
    await toCodeScreen(user);
    await enterCode(user, '123');
    await user.click(screen.getByRole('button', { name: 'Verify Email' }));
    expect(screen.getByText('Please enter the complete 6-digit code')).toBeInTheDocument();
    expect(emailService.verifyCode).not.toHaveBeenCalled();
  });

  it('a wrong code shows the server message and does not create the account', async () => {
    emailService.verifyCode.mockResolvedValue({ success: false, message: 'Invalid OTP' });
    const user = userEvent.setup();
    await toCodeScreen(user);
    await enterCode(user);
    await user.click(screen.getByRole('button', { name: 'Verify Email' }));
    expect(await screen.findByText('Invalid OTP')).toBeInTheDocument();
    expect(authMock.completeRegistration).not.toHaveBeenCalled();
  });

  it('"Back to Sign Up" returns to the form with everything the user typed still there', async () => {
    const user = userEvent.setup();
    renderAuth();
    await user.click(document.querySelector('.register-trigger'));   // slide the Sign Up panel in, as a real user does
    expect(document.querySelector('[class*="authWrapper"]').className).toMatch(/toggled/);
    await fillSignup(user);
    await submitSignup(user);
    await screen.findByText('Verify Your Email');
    await user.click(screen.getByRole('button', { name: /back to sign up/i }));

    expect(screen.queryByText('Verify Your Email')).toBeNull();
    expect(input('username')).toHaveValue('asha');
    expect(input('email')).toHaveValue('asha@oryfolks.com');
    expect(input('password')).toHaveValue('Str0ng!Pass');
    expect(input('confirmPassword')).toHaveValue('Str0ng!Pass');
    // …and it is the SIGN UP panel that is showing, not Sign In (handleSignUp used to reset this).
    expect(document.querySelector('[class*="authWrapper"]').className).toMatch(/toggled/);
  });
});

describe('account creation refused AFTER the code was accepted', () => {
  it('returns to the form with the reason, then reuses the verification — no second code', async () => {
    authMock.completeRegistration
      .mockResolvedValueOnce({ success: false, message: 'Username already taken.' })
      .mockResolvedValueOnce({ success: true });
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    await screen.findByText('Verify Your Email');
    await enterCode(user);
    await user.click(screen.getByRole('button', { name: 'Verify Email' }));

    // Back on the form, with the reason; fields intact; not stranded on a spent code.
    expect(toast.error).toHaveBeenCalledWith('Username already taken.');
    expect(screen.queryByText('Verify Your Email')).toBeNull();
    expect(input('email')).toHaveValue('asha@oryfolks.com');

    // Fix the username and submit again for the SAME email.
    authMock.signup.mockResolvedValue({ success: true, user: { ...PENDING, username: 'asha2' } });
    await fillSignup(user, { username: 'asha2' });
    await submitSignup(user);

    expect(emailService.sendVerificationEmail).toHaveBeenCalledTimes(1);   // not mailed again
    expect(authMock.completeRegistration).toHaveBeenCalledTimes(2);
    expect(authMock.completeRegistration).toHaveBeenLastCalledWith({ ...PENDING, username: 'asha2' });
    expect(await screen.findByText('Account Created')).toBeInTheDocument();
  });

  it('if the server says the email is no longer verified, the next attempt sends a fresh code', async () => {
    authMock.completeRegistration.mockResolvedValueOnce({
      success: false, message: 'Email not verified. Complete OTP verification before registering.',
    });
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    await screen.findByText('Verify Your Email');
    await enterCode(user);
    await user.click(screen.getByRole('button', { name: 'Verify Email' }));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/not verified/i));

    await submitSignup(user);
    expect(emailService.sendVerificationEmail).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Verify Your Email')).toBeInTheDocument();
  });

  it('a different email never reuses the previous verification', async () => {
    authMock.completeRegistration.mockResolvedValueOnce({ success: false, message: 'Username already taken.' });
    const user = userEvent.setup();
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    await screen.findByText('Verify Your Email');
    await enterCode(user);
    await user.click(screen.getByRole('button', { name: 'Verify Email' }));

    authMock.signup.mockResolvedValue({ success: true, user: { ...PENDING, email: 'other@oryfolks.com' } });
    await fillSignup(user, { email: 'other@oryfolks.com' });
    await submitSignup(user);
    expect(emailService.sendVerificationEmail).toHaveBeenCalledTimes(2);
    expect(emailService.sendVerificationEmail).toHaveBeenLastCalledWith('other@oryfolks.com');
  });
});

describe('resend code', () => {
  beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); });
  afterEach(() => { vi.useRealTimers(); });

  const toResendReady = async (user) => {
    renderAuth();
    await fillSignup(user);
    await submitSignup(user);
    await screen.findByText('Verify Your Email');
    // The 60s cooldown re-schedules itself after every render, so it has to be ticked
    // one second per act() — a single big advance only runs the first step.
    for (let i = 0; i < 61; i++) {
      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    }
  };

  it('a refused resend shows the reason — it no longer claims a new code was sent', async () => {
    emailService.resendVerificationCode.mockResolvedValue({
      success: false, rateLimited: true, message: 'Please wait a minute before requesting another code.',
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await toResendReady(user);
    await user.click(screen.getByRole('button', { name: 'Resend Code' }));

    expect(await screen.findByText('Please wait a minute before requesting another code.')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalledWith('A new verification code has been sent to your email!');
  });

  it('a successful resend announces it', async () => {
    emailService.resendVerificationCode.mockResolvedValue({ success: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await toResendReady(user);
    await user.click(screen.getByRole('button', { name: 'Resend Code' }));
    expect(toast.success).toHaveBeenCalledWith('A new verification code has been sent to your email!');
  });
});
