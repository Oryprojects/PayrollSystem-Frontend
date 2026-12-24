import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '../services/api';
import {
  sendVerificationEmail, resendVerificationCode, verifyCode,
  requestPasswordReset, verifyResetCode, resetPasswordWithCode,
} from './emailService';

vi.mock('../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));

beforeEach(() => {
  api.post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('sendVerificationEmail', () => {
  it('posts the address and reports success', async () => {
    api.post.mockResolvedValue({ data: { message: 'OTP sent successfully', success: true } });
    const r = await sendVerificationEmail('asha@oryfolks.com');
    expect(api.post).toHaveBeenCalledWith('/auth/send-otp', { email: 'asha@oryfolks.com' });
    expect(r).toMatchObject({ success: true, rateLimited: false, emailFailed: false });
  });

  it('429 = a code was mailed under a minute ago: flagged rateLimited, with the server wording', async () => {
    api.post.mockRejectedValue({ response: { status: 429, data: { message: 'Please wait a minute before requesting another code.', success: false } } });
    const r = await sendVerificationEmail('asha@oryfolks.com');
    expect(r).toMatchObject({ success: false, rateLimited: true, emailFailed: false });
    expect(r.message).toBe('Please wait a minute before requesting another code.');
  });

  it('429 for the day\'s limit is a failure, not "a code was just sent": nothing went out', async () => {
    const message = 'Too many codes have been requested for this address today. Please try again tomorrow.';
    api.post.mockRejectedValue({ response: { status: 429, data: { message, success: false, reason: 'daily-limit' } } });
    const r = await sendVerificationEmail('asha@oryfolks.com');
    expect(r).toMatchObject({ success: false, rateLimited: false, emailFailed: true });
    expect(r.message).toBe(message);
  });

  it('403 = address not whitelisted: the server\'s reason is shown, not a vague mail failure', async () => {
    api.post.mockRejectedValue({ response: { status: 403, data: { message: 'This email is not authorized to register. Please contact HR.', success: false } } });
    const r = await sendVerificationEmail('stranger@example.com');
    expect(r).toMatchObject({ success: false, rateLimited: false, emailFailed: true });
    expect(r.message).toBe('This email is not authorized to register. Please contact HR.');
  });

  it('a 5xx never leaks the mail server\'s exception text', async () => {
    api.post.mockRejectedValue({ response: { status: 500, data: 'Error sending OTP: javax.mail.MessagingException: 535 auth failed' } });
    const r = await sendVerificationEmail('asha@oryfolks.com');
    expect(r.emailFailed).toBe(true);
    expect(r.message).toBe('Email sending failed - please try again or contact HR.');
  });

  it('no response at all says the server is unreachable', async () => {
    api.post.mockRejectedValue({ isAxiosError: true });
    const r = await sendVerificationEmail('asha@oryfolks.com');
    expect(r.message).toMatch(/cannot reach the server/i);
  });
});

describe('resendVerificationCode', () => {
  it('returns the outcome (it never throws), so the caller can tell a refused resend', async () => {
    api.post.mockRejectedValue({ response: { status: 429, data: { message: 'Please wait a minute before requesting another code.' } } });
    const r = await resendVerificationCode('asha@oryfolks.com');
    expect(r.success).toBe(false);
    expect(r.rateLimited).toBe(true);
  });
});

describe('verifyCode', () => {
  it('reports success', async () => {
    api.post.mockResolvedValue({ data: { success: true } });
    expect(await verifyCode('asha@oryfolks.com', '123456')).toMatchObject({ success: true });
    expect(api.post).toHaveBeenCalledWith('/auth/verify-otp', { email: 'asha@oryfolks.com', otp: '123456' });
  });

  it('passes the server\'s reason through (wrong / expired / locked / not authorized)', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'Invalid OTP', success: false } } });
    expect(await verifyCode('asha@oryfolks.com', '000000')).toEqual({ success: false, message: 'Invalid OTP' });
  });

  it('an unreachable server is not reported as a wrong code', async () => {
    api.post.mockRejectedValue({ isAxiosError: true });
    const r = await verifyCode('asha@oryfolks.com', '123456');
    expect(r.message).toMatch(/cannot reach the server/i);
  });
});

describe('forgot-password calls', () => {
  it('requestPasswordReset passes the server\'s generic message through', async () => {
    api.post.mockResolvedValue({ data: { message: 'If this email is registered, a reset code has been sent.', success: true } });
    expect(await requestPasswordReset('asha@oryfolks.com')).toEqual({
      success: true, message: 'If this email is registered, a reset code has been sent.',
    });
    expect(api.post).toHaveBeenCalledWith('/auth/forgot-password', { email: 'asha@oryfolks.com' });
  });

  it('verifyResetCode posts email + otp and reports the server\'s refusal', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'Invalid OTP', success: false } } });
    expect(await verifyResetCode('asha@oryfolks.com', '000000')).toEqual({ success: false, message: 'Invalid OTP' });
    expect(api.post).toHaveBeenCalledWith('/auth/verify-reset-code', { email: 'asha@oryfolks.com', otp: '000000' });
  });

  it('resetPasswordWithCode posts email, otp and the new password', async () => {
    api.post.mockResolvedValue({ data: { message: 'Password reset successfully. You can now sign in.', success: true } });
    const r = await resetPasswordWithCode('asha@oryfolks.com', '123456', 'N3w!Passw0rd');
    expect(r.success).toBe(true);
    expect(api.post).toHaveBeenCalledWith('/auth/reset-password',
      { email: 'asha@oryfolks.com', otp: '123456', newPassword: 'N3w!Passw0rd' });
  });

  it.each([
    ['requestPasswordReset', () => requestPasswordReset('a@b.co')],
    ['verifyResetCode',      () => verifyResetCode('a@b.co', '123456')],
    ['resetPasswordWithCode', () => resetPasswordWithCode('a@b.co', '123456', 'N3w!Passw0rd')],
  ])('%s says the server is unreachable instead of blaming the code or the password', async (_n, call) => {
    api.post.mockRejectedValue({ isAxiosError: true });
    const r = await call();
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/cannot reach the server/i);
  });

  it('a 5xx with an object body falls back to a plain sentence, never the object', async () => {
    api.post.mockRejectedValue({ response: { status: 500, data: { error: 'Internal Server Error', trace: '...' } } });
    const r = await requestPasswordReset('a@b.co');
    expect(typeof r.message).toBe('string');
    expect(r.message).toBe('Failed to send reset code. Please try again.');
  });
});
