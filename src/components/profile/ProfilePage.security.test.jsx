import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfilePage from './ProfilePage';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn(), put: vi.fn() } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AAAA') } }));

let currentUser;
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: currentUser }) }));

// No employeeId on these accounts: the profile fetch is skipped (like the seeded system logins),
// so the only network traffic is the 2FA status the Security tab asks for.
const account = (role) => ({ username: role, role, email: `${role}@oryfolks.com` });

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: { data: { enabled: false } } });
  localStorage.clear();
  sessionStorage.clear();
});

const renderProfile = (roleName) => render(<ProfilePage roleName={roleName} />);

describe('Profile page — Security tab', () => {
  it.each([
    ['admin', 'Administrator'],
    ['hr', 'HR'],
    ['manager', 'Manager'],
  ])('a %s sees a Security tab with two-factor controls', async (role, roleName) => {
    currentUser = account(role);
    const user = userEvent.setup();
    renderProfile(roleName);

    await user.click(await screen.findByRole('button', { name: /Security/ }));

    expect(await screen.findByText('Two-Factor Authentication')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/employee/2fa/status');
  });

  it('an employee does NOT get the tab here (their controls are on the Settings page)', async () => {
    currentUser = account('employee');
    renderProfile('Employee');

    expect(await screen.findByRole('button', { name: /Personal/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Security/ })).toBeNull();
  });

  it('the status is only requested once the Security tab is opened', async () => {
    currentUser = account('hr');
    const user = userEvent.setup();
    renderProfile('HR');
    await screen.findByRole('button', { name: /Security/ });
    expect(api.get).not.toHaveBeenCalledWith('/employee/2fa/status');

    await user.click(screen.getByRole('button', { name: /Security/ }));
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/employee/2fa/status');
  });

  it('warns plainly that losing both the app and the backup codes means no sign-in', async () => {
    currentUser = account('admin');
    const user = userEvent.setup();
    renderProfile('Administrator');

    await user.click(await screen.findByRole('button', { name: /Security/ }));

    expect(await screen.findByText(/Without your authenticator app or a backup code you cannot sign in/)).toBeInTheDocument();
  });

  it('with two-factor switched off on the server it says so and drops the "recommended" banner', async () => {
    currentUser = account('admin');
    api.get.mockResolvedValue({ data: { data: { enabled: false, available: false } } });
    const user = userEvent.setup();
    renderProfile('Administrator');

    await user.click(await screen.findByRole('button', { name: /Security/ }));

    expect(await screen.findByText(/currently switched off/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull();
    expect(screen.queryByText(/Without your authenticator app or a backup code you cannot sign in/)).toBeNull();
  });

  it('Enable on this tab starts the real setup flow', async () => {
    currentUser = account('hr');
    api.post.mockResolvedValue({ data: { data: { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP' } } });
    const user = userEvent.setup();
    renderProfile('HR');
    await user.click(await screen.findByRole('button', { name: /Security/ }));

    await user.click(await screen.findByRole('button', { name: 'Enable' }));

    expect(await screen.findByText('Set up Two-Factor Authentication')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/employee/2fa/setup');
  });

  it('switching back to Personal still works', async () => {
    currentUser = account('manager');
    const user = userEvent.setup();
    renderProfile('Manager');
    await user.click(await screen.findByRole('button', { name: /Security/ }));
    await user.click(screen.getByRole('button', { name: /Personal/ }));

    expect(await screen.findByText('Personal Details')).toBeInTheDocument();
    expect(screen.queryByText('Two-Factor Authentication')).toBeNull();
  });
});
