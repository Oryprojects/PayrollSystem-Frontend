import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import TwoFactorSection from './TwoFactorSection';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AAAA') } }));

const status = (enabled) => ({ data: { data: { enabled } } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('TwoFactorSection — status', () => {
  it('offers to enable it when it is off', async () => {
    api.get.mockResolvedValue(status(false));
    render(<TwoFactorSection />);
    expect(screen.getByText('Checking status…')).toBeInTheDocument();

    expect(await screen.findByRole('button', { name: 'Enable' })).toBeInTheDocument();
    expect(screen.getByText(/Add a code from an authenticator app/)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/employee/2fa/status');
    expect(screen.queryByRole('button', { name: 'Disable' })).toBeNull();
  });

  it('shows ENABLED with the two management actions when it is on', async () => {
    api.get.mockResolvedValue(status(true));
    render(<TwoFactorSection />);

    expect(await screen.findByText('ENABLED')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate backup codes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disable' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull();
  });

  it('treats an unreadable status as "off" rather than crashing', async () => {
    api.get.mockRejectedValue({ isAxiosError: true });
    render(<TwoFactorSection />);
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeInTheDocument();
  });

  it('says it is switched off, with no Enable button, when the server has two-factor turned off', async () => {
    api.get.mockResolvedValue({ data: { data: { enabled: false, available: false } } });
    render(<TwoFactorSection />);

    expect(await screen.findByText(/currently switched off/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Disable' })).toBeNull();
  });

  it('keeps offering it when the server does not send the field (older server)', async () => {
    api.get.mockResolvedValue({ data: { data: { enabled: false } } });
    render(<TwoFactorSection />);
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeInTheDocument();
  });

  it('uses the host\'s class names when given (the employee Settings page keeps its look)', async () => {
    api.get.mockResolvedValue(status(false));
    const { container } = render(<TwoFactorSection classes={{ row: 'hostRow', info: 'hostInfo', desc: 'hostDesc' }} />);
    await screen.findByRole('button', { name: 'Enable' });

    expect(container.querySelector('.hostRow')).not.toBeNull();
    expect(container.querySelector('.hostInfo')).not.toBeNull();
    expect(container.querySelector('.hostDesc')).not.toBeNull();
  });
});

describe('TwoFactorSection — enabling', () => {
  it('Enable opens the setup flow, which asks the server for a secret', async () => {
    api.get.mockResolvedValue(status(false));
    api.post.mockResolvedValue({ data: { data: { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP' } } });
    const user = userEvent.setup();
    render(<TwoFactorSection />);

    await user.click(await screen.findByRole('button', { name: 'Enable' }));

    expect(await screen.findByText('Set up Two-Factor Authentication')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/employee/2fa/setup');
  });
});

describe('TwoFactorSection — disable / regenerate (both need the password)', () => {
  const openPrompt = async (user, buttonName) => {
    api.get.mockResolvedValue(status(true));
    render(<TwoFactorSection />);
    await user.click(await screen.findByRole('button', { name: buttonName }));
    return screen.findByPlaceholderText('Current password');
  };

  it('refuses to continue without a password, and sends nothing', async () => {
    const user = userEvent.setup();
    await openPrompt(user, 'Disable');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(toast.error).toHaveBeenCalledWith('Enter your password to continue');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('Disable: Enter submits the password, turns it off and re-reads the status', async () => {
    const user = userEvent.setup();
    const box = await openPrompt(user, 'Disable');
    api.post.mockResolvedValue({ data: { success: true } });
    api.get.mockResolvedValue(status(false));      // what the server says afterwards

    await user.type(box, 'My!Passw0rd');
    await user.keyboard('{Enter}');

    expect(api.post).toHaveBeenCalledWith('/employee/2fa/disable', { password: 'My!Passw0rd' });
    expect(toast.success).toHaveBeenCalledWith('Two-factor authentication disabled.');
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Current password')).toBeNull();
  });

  it('a wrong password shows the server\'s reason and keeps the prompt open to retry', async () => {
    const user = userEvent.setup();
    const box = await openPrompt(user, 'Disable');
    api.post.mockRejectedValue({ response: { status: 400, data: { success: false, message: 'Current password is incorrect' } } });

    await user.type(box, 'wrong');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Current password is incorrect'));
    expect(screen.getByPlaceholderText('Current password')).toBeInTheDocument();
    expect(screen.getByText('ENABLED')).toBeInTheDocument();      // still on
  });

  it('an unreachable server is reported as that, not as a wrong password', async () => {
    const user = userEvent.setup();
    const box = await openPrompt(user, 'Disable');
    api.post.mockRejectedValue({ isAxiosError: true });

    await user.type(box, 'My!Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/cannot reach the server/i)));
  });

  it('Regenerate: shows the new backup codes once', async () => {
    const user = userEvent.setup();
    const box = await openPrompt(user, 'Regenerate backup codes');
    api.post.mockResolvedValue({ data: { data: { backupCodes: ['AAAA-BBBB', 'CCCC-DDDD'] } } });

    await user.type(box, 'My!Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(api.post).toHaveBeenCalledWith('/employee/2fa/backup-codes/regenerate', { password: 'My!Passw0rd' });
    expect(await screen.findByText('Save your backup codes')).toBeInTheDocument();
    expect(screen.getByText('AAAA-BBBB')).toBeInTheDocument();
  });

  it('pressing Enter twice sends ONE request', async () => {
    const user = userEvent.setup();
    const box = await openPrompt(user, 'Disable');
    let release;
    api.post.mockReturnValue(new Promise((r) => { release = r; }));

    await user.type(box, 'My!Passw0rd');
    await user.keyboard('{Enter}{Enter}');

    expect(api.post).toHaveBeenCalledTimes(1);
    api.get.mockResolvedValue(status(false));
    await act(async () => { release({ data: {} }); });
  });

  it('Cancel closes the prompt and sends nothing', async () => {
    const user = userEvent.setup();
    await openPrompt(user, 'Disable');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByPlaceholderText('Current password')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });
});
