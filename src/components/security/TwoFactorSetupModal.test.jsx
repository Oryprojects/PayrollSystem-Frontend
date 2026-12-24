import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TwoFactorSetupModal from './TwoFactorSetupModal';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AAAA') } }));

const SETUP = { data: { data: { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/OryFolks:a@x.com?secret=JBSWY3DPEHPK3PXP' } } };

const codeBox = () => screen.findByLabelText('6-digit authenticator code');

const open = async () => {
  const onClose = vi.fn();
  const onEnabled = vi.fn();
  render(<TwoFactorSetupModal onClose={onClose} onEnabled={onEnabled} />);
  await codeBox();
  return { onClose, onEnabled };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  api.post.mockImplementation(async (url) => {
    if (url === '/employee/2fa/setup') return SETUP;
    throw new Error(`unexpected ${url}`);
  });
});

describe('TwoFactorSetupModal — confirming the code', () => {
  it('Enter confirms the code (once) and moves on to the backup codes', async () => {
    const user = userEvent.setup();
    await open();
    api.post.mockImplementation(async (url) => {
      if (url === '/employee/2fa/confirm') return { data: { data: { backupCodes: ['AAAA-BBBB', 'CCCC-DDDD'] } } };
      throw new Error(`unexpected ${url}`);
    });

    await user.type(await codeBox(), '123456');
    await user.keyboard('{Enter}');

    expect(api.post).toHaveBeenCalledWith('/employee/2fa/confirm', { code: '123456' });
    expect(api.post.mock.calls.filter(([u]) => u === '/employee/2fa/confirm')).toHaveLength(1);
    expect(await screen.findByText('Save your backup codes')).toBeInTheDocument();
    expect(screen.getByText('AAAA-BBBB')).toBeInTheDocument();
  });

  it('an incomplete code is rejected locally, with no request', async () => {
    const user = userEvent.setup();
    await open();
    await user.type(await codeBox(), '123');
    await user.keyboard('{Enter}');
    expect(screen.getByText('Enter the 6-digit code from your authenticator app')).toBeInTheDocument();
    expect(api.post.mock.calls.filter(([u]) => u === '/employee/2fa/confirm')).toHaveLength(0);
  });

  it('a wrong code shows the server\'s message and lets the user retry', async () => {
    const user = userEvent.setup();
    await open();
    api.post.mockImplementation(async () => {
      throw { response: { status: 400, data: { success: false, message: 'Invalid verification code' } } };
    });
    await user.type(await codeBox(), '000000');
    await user.click(screen.getByRole('button', { name: 'Verify & Enable' }));

    expect(await screen.findByText('Invalid verification code')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify & Enable' })).toBeEnabled();
  });

  it('an unreachable server is not reported as "Invalid code"', async () => {
    const user = userEvent.setup();
    await open();
    api.post.mockImplementation(async () => { throw { isAxiosError: true }; });
    await user.type(await codeBox(), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify & Enable' }));

    expect(await screen.findByText(/cannot reach the server/i)).toBeInTheDocument();
    expect(screen.queryByText('Invalid code')).toBeNull();
  });
});
