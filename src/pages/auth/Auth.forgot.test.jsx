import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'sonner';

import Auth from './Auth';
import * as emailService from '../../utils/emailService';
import { NETWORK_ERROR_MESSAGE } from '../../utils/apiError';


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
  signup: vi.fn(), completeRegistration: vi.fn(), logout: vi.fn(),
};
vi.mock('../../context/AuthContext', () => ({ useAuth: () => authMock }));

const EMAIL = 'asha@oryfolks.com';
const STRONG = 'N3w!Passw0rd';

const renderAuth = () => render(
  <MemoryRouter initialEntries={['/auth']}>
    <Routes><Route path="/auth" element={<Auth />} /></Routes>
  </MemoryRouter>,
);

const box = (n) => screen.getByLabelText(`Reset code digit ${n}`);
const field = (name) => document.querySelector(`input[name="${name}"]`);

// Walk the flow up to a given step.
const toCodeStep = async (user) => {
  renderAuth();
  await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
  await user.type(field('email'), `  ${EMAIL}  `);
  await user.click(screen.getByRole('button', { name: 'Send Reset Code' }));
  await screen.findByText('Enter Verification Code');
};
const toResetStep = async (user) => {
  await toCodeStep(user);
  await user.click(box(1));
  await user.paste('123456');
  await user.click(screen.getByRole('button', { name: 'Verify Code' }));
  await screen.findByText('Set New Password');
};
const fillReset = async (user, { password = STRONG, confirm = password } = {}) => {
  await user.type(field('newPassword'), password);
  await user.type(field('confirmPassword'), confirm);
  await user.click(screen.getByRole('button', { name: 'Reset Password' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  emailService.requestPasswordReset.mockResolvedValue({ success: true, message: 'If this email is registered, a reset code has been sent.' });
  emailService.verifyResetCode.mockResolvedValue({ success: true, message: 'Code verified' });
  emailService.resetPasswordWithCode.mockResolvedValue({ success: true, message: 'Password reset successfully.' });
});

describe('forgot password — keyboard access to the links', () => {
  it('"Forgot password?" is a focusable button that Enter activates', async () => {
    const user = userEvent.setup();
    renderAuth();
    const link = screen.getByRole('button', { name: 'Forgot password?' });
    expect(link).toHaveAttribute('tabindex', '0');
    link.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Forgot Password')).toBeInTheDocument();
  });

  it('"Sign up" and "Sign In" switch panels from the keyboard (Enter and Space)', async () => {
    const user = userEvent.setup();
    renderAuth();
    const wrapper = () => document.querySelector('[class*="authWrapper"]');

    screen.getByRole('button', { name: 'Sign up' }).focus();
    await user.keyboard('{Enter}');
    expect(wrapper().className).toMatch(/toggled/);

    const signIn = document.querySelector('.login-trigger');
    expect(signIn).toHaveAttribute('role', 'button');
    expect(signIn).toHaveAttribute('tabindex', '0');
    signIn.focus();
    await user.keyboard(' ');
    expect(wrapper().className).not.toMatch(/toggled/);
  });
});

describe('forgot password — step 1: request a code', () => {
  it('sends the (trimmed) email and moves to the code screen', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    expect(emailService.requestPasswordReset).toHaveBeenCalledWith(EMAIL);
    expect(toast.success).toHaveBeenCalledWith('If this email is registered, a reset code has been sent.');
  });

  it('a double-click sends ONE request', async () => {
    let release;
    emailService.requestPasswordReset.mockReturnValue(new Promise((r) => { release = r; }));
    const user = userEvent.setup();
    renderAuth();
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    await user.type(field('email'), EMAIL);
    await user.dblClick(screen.getByRole('button', { name: 'Send Reset Code' }));
    expect(emailService.requestPasswordReset).toHaveBeenCalledTimes(1);
    await act(async () => { release({ success: true, message: 'sent' }); });
  });

  it('a failure is shown and the user stays on the email step', async () => {
    emailService.requestPasswordReset.mockResolvedValue({ success: false, message: NETWORK_ERROR_MESSAGE });
    const user = userEvent.setup();
    renderAuth();
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    await user.type(field('email'), EMAIL);
    await user.click(screen.getByRole('button', { name: 'Send Reset Code' }));
    expect(toast.error).toHaveBeenCalledWith(NETWORK_ERROR_MESSAGE);
    expect(screen.queryByText('Enter Verification Code')).toBeNull();
  });
});

describe('forgot password — step 2: the code', () => {
  it('a pasted code fills the six boxes and Enter verifies it (once)', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.click(box(1));
    await user.paste('123456');
    for (let i = 1; i <= 6; i++) expect(box(i)).toHaveValue(String(i));
    await user.keyboard('{Enter}');

    expect(emailService.verifyResetCode).toHaveBeenCalledTimes(1);
    expect(emailService.verifyResetCode).toHaveBeenCalledWith(EMAIL, '123456');
    expect(await screen.findByText('Set New Password')).toBeInTheDocument();
  });

  it('says codes are limited, and a resend repeats the server\'s wording instead of claiming a code went out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await toCodeStep(user);
      expect(screen.getByText(/limited to one a minute/i)).toBeInTheDocument();

      for (let i = 0; i < 60; i += 1) await act(async () => { vi.advanceTimersByTime(1000); });
      toast.success.mockClear();
      await user.click(screen.getByRole('button', { name: 'Resend Code' }));

      expect(toast.success).toHaveBeenCalledWith('If this email is registered, a reset code has been sent.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('an incomplete code is rejected locally', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.click(box(1));
    await user.paste('12');
    await user.click(screen.getByRole('button', { name: 'Verify Code' }));
    expect(screen.getByText('Please enter the complete 6-digit code')).toBeInTheDocument();
    expect(emailService.verifyResetCode).not.toHaveBeenCalled();
  });

  it('a wrong code shows the server message and stays on the code step', async () => {
    emailService.verifyResetCode.mockResolvedValue({ success: false, message: 'Invalid OTP' });
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.click(box(1));
    await user.paste('000000');
    await user.click(screen.getByRole('button', { name: 'Verify Code' }));
    expect(await screen.findByText('Invalid OTP')).toBeInTheDocument();
    expect(screen.queryByText('Set New Password')).toBeNull();
  });
});

describe('forgot password — step 3: the new password', () => {
  it('a weak password is refused locally, with no request', async () => {
    const user = userEvent.setup();
    await toResetStep(user);
    await fillReset(user, { password: 'password1!' });          // no uppercase
    expect(screen.getByText('Password does not meet all the rules below')).toBeInTheDocument();
    expect(emailService.resetPasswordWithCode).not.toHaveBeenCalled();
  });

  it('a mismatched confirmation is refused locally', async () => {
    const user = userEvent.setup();
    await toResetStep(user);
    await fillReset(user, { confirm: 'Different1!' });
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(emailService.resetPasswordWithCode).not.toHaveBeenCalled();
  });

  it('success shows "Password Changed" and returns to sign-in', async () => {
    const user = userEvent.setup();
    await toResetStep(user);
    await fillReset(user);

    expect(emailService.resetPasswordWithCode).toHaveBeenCalledWith(EMAIL, '123456', STRONG);
    expect(await screen.findByText('Password Changed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Login' }));
    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeInTheDocument();
  });

  it('if the CODE is refused (expired / used / locked) it goes back to the code step with the reason', async () => {
    emailService.resetPasswordWithCode.mockResolvedValue({ success: false, message: 'OTP has expired' });
    const user = userEvent.setup();
    await toResetStep(user);
    await fillReset(user);

    expect(await screen.findByText('Enter Verification Code')).toBeInTheDocument();
    expect(screen.getByText('OTP has expired')).toBeInTheDocument();
    for (let i = 1; i <= 6; i++) expect(box(i)).toHaveValue('');       // the dead code is cleared
    expect(screen.getByRole('button', { name: /resend/i })).toBeInTheDocument();
  });

  it('an unreachable server keeps the user on the page so they can retry — the code is still good', async () => {
    emailService.resetPasswordWithCode.mockResolvedValue({ success: false, message: NETWORK_ERROR_MESSAGE });
    const user = userEvent.setup();
    await toResetStep(user);
    await fillReset(user);

    expect(await screen.findByText(NETWORK_ERROR_MESSAGE)).toBeInTheDocument();
    expect(screen.getByText('Set New Password')).toBeInTheDocument();
  });

  it('a password complaint from the server also keeps the user on the page', async () => {
    emailService.resetPasswordWithCode.mockResolvedValue({ success: false, message: 'Password must contain a lowercase letter' });
    const user = userEvent.setup();
    await toResetStep(user);
    await fillReset(user);

    expect(await screen.findByText('Password must contain a lowercase letter')).toBeInTheDocument();
    expect(screen.getByText('Set New Password')).toBeInTheDocument();
  });
});
