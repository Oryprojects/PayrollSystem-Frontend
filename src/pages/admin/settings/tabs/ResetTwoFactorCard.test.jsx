import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import ResetTwoFactorCard from './ResetTwoFactorCard';
import api from '../../../../services/api';

vi.mock('../../../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const accountBox = () => screen.getByLabelText('Account email or username');
const passwordBox = () => screen.getByLabelText('Your own password');

const fill = async (user, account = 'asha@oryfolks.com', password = 'Boss!Pass1') => {
  if (account) await user.type(accountBox(), account);
  if (password) await user.type(passwordBox(), password);
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ResetTwoFactorCard — before anything is sent', () => {
  it('makes no request just by being shown', () => {
    render(<ResetTwoFactorCard />);
    expect(screen.getByText(/Reset someone's two-factor sign-in/)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('asks for the account first', async () => {
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user, '', 'Boss!Pass1');
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));

    expect(toast.error).toHaveBeenCalledWith('Enter the email or username of the account.');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('asks for the admin\'s own password', async () => {
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user, 'asha@oryfolks.com', '');
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));

    expect(toast.error).toHaveBeenCalledWith('Enter your own password to confirm.');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('the password box is masked and not autofilled', () => {
    render(<ResetTwoFactorCard />);
    expect(passwordBox()).toHaveAttribute('type', 'password');
    expect(passwordBox()).toHaveAttribute('autocomplete', 'off');
  });
});

describe('ResetTwoFactorCard — the confirmation step', () => {
  it('spells out exactly what will happen, names the account, and still sends nothing', async () => {
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user, '  asha@oryfolks.com  ');
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));

    const warning = screen.getByRole('alert');
    expect(warning).toHaveTextContent('Reset two-factor for asha@oryfolks.com?');
    expect(warning).toHaveTextContent(/turns it off/i);
    expect(warning).toHaveTextContent(/deletes their backup codes/i);
    expect(warning).toHaveTextContent(/signs them out everywhere/i);
    expect(warning).toHaveTextContent(/emails them/i);
    expect(warning).toHaveTextContent(/Nothing else on their account changes/i);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('Enter in the password box opens the confirmation (it never fires the reset by itself)', async () => {
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user);
    await user.keyboard('{Enter}');

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('Cancel goes back with nothing sent and the fields kept', async () => {
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alert')).toBeNull();
    expect(accountBox()).toHaveValue('asha@oryfolks.com');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('the fields are locked while the confirmation is showing, so what is confirmed is what is sent', async () => {
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));

    expect(accountBox()).toBeDisabled();
    expect(passwordBox()).toBeDisabled();
  });
});

describe('ResetTwoFactorCard — doing it', () => {
  const doIt = async (user) => {
    await fill(user, '  asha@oryfolks.com ');
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));
    await user.click(screen.getByRole('button', { name: 'Yes, reset it' }));
  };

  it('sends the trimmed account and the admin\'s password, then reports success and clears the form', async () => {
    api.post.mockResolvedValue({ data: { success: true, message: 'Two-factor sign-in was reset for asha@oryfolks.com. They can now sign in with their password and turn it on again.' } });
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);

    await doIt(user);

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/admin/security/two-factor/reset',
      { account: 'asha@oryfolks.com', adminPassword: 'Boss!Pass1' });
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('was reset for asha@oryfolks.com'));
    expect(await screen.findByRole('status')).toHaveTextContent('was reset for asha@oryfolks.com');
    expect(accountBox()).toHaveValue('');
    expect(passwordBox()).toHaveValue('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a wrong password shows the server\'s reason, clears the password, keeps the account to retry', async () => {
    api.post.mockRejectedValue({ response: { status: 400, data: { success: false, message: 'Your password is incorrect.' } } });
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);

    await doIt(user);

    expect(toast.error).toHaveBeenCalledWith('Your password is incorrect.');
    expect(passwordBox()).toHaveValue('');
    expect(accountBox().value.trim()).toBe('asha@oryfolks.com');     // still there (as typed) so they can just retry
    expect(screen.queryByRole('alert')).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown account (404)',   { response: { status: 404, data: { success: false, message: 'No account found for "x".' } } }, 'No account found for "x".'],
    ['your own account (400)',  { response: { status: 400, data: { success: false, message: 'You cannot reset your own two-factor sign-in here. Use Disable under Security in your own profile.' } } }, /cannot reset your own/],
    ['no 2FA to reset (400)',   { response: { status: 400, data: { success: false, message: 'Two-factor sign-in is not turned on for asha@oryfolks.com, so there is nothing to reset.' } } }, /not turned on/],
    ['locked out (429)',        { response: { status: 429, data: { success: false, message: 'Too many attempts. Try again in a few minutes.' } } }, 'Too many attempts. Try again in a few minutes.'],
    ['not an admin (403)',      { response: { status: 403, data: '' } }, 'Could not reset two-factor sign-in. Please try again.'],
    ['server unreachable',      { isAxiosError: true }, /cannot reach the server/i],
  ])('%s → the reason is shown, nothing looks reset', async (_name, error, expected) => {
    api.post.mockRejectedValue(error);
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);

    await doIt(user);

    expect(toast.error).toHaveBeenCalledWith(typeof expected === 'string' ? expected : expect.stringMatching(expected));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
    expect(passwordBox()).toHaveValue('');
  });

  it('a double click on "Yes, reset it" sends ONE request', async () => {
    let release;
    api.post.mockReturnValue(new Promise((r) => { release = r; }));
    const user = userEvent.setup();
    render(<ResetTwoFactorCard />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Reset two-factor…' }));

    await user.dblClick(screen.getByRole('button', { name: 'Yes, reset it' }));

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Resetting…' })).toBeDisabled();
    await act(async () => { release({ data: { message: 'done' } }); });
  });

  it('the password is not left in the page after an attempt', async () => {
    api.post.mockResolvedValue({ data: { message: 'done' } });
    const user = userEvent.setup();
    const { container } = render(<ResetTwoFactorCard />);

    await doIt(user);

    expect(container.querySelector('input[type="password"]').value).toBe('');
    expect(container.innerHTML).not.toContain('Boss!Pass1');
  });
});
