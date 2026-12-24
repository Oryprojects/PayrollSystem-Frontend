import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IntegrationsTab from './IntegrationsTab';
import api from '../../../../services/api';

// QA bug SET-007 residual (RC-11): the "Send Test Email" button used to POST only
// { toEmail }, so it always tested whatever SMTP config was already saved in the DB —
// never the values just typed into this form. It now sends the form's current values
// too, so testing before saving actually tests what's on screen.

vi.mock('../../../../services/api', () => ({
  default: { post: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const settings = {
  smtpHost: 'typed.smtp.com',
  smtpPort: 465,
  smtpUsername: 'typed-user@oryfolks.com',
  smtpPassword: 'just-typed-app-password',
  fromEmail: 'noreply@oryfolks.com',
  fromName: 'OryFolks Payroll',
  adminAlertEmail: 'admin@oryfolks.com',
  emailNotifications: true,
};

describe('IntegrationsTab — RC-11 / QA bug SET-007 residual', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends the CURRENT form values (not just toEmail) when testing SMTP', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: { success: true } });

    render(<IntegrationsTab settings={settings} onChange={vi.fn()} readOnly={false} />);

    await user.click(screen.getByText('📤 Send Test Email'));

    expect(api.post).toHaveBeenCalledWith('/settings/test-smtp', {
      toEmail: 'admin@oryfolks.com',
      smtpHost: 'typed.smtp.com',
      smtpPort: '465',
      smtpUsername: 'typed-user@oryfolks.com',
      smtpPassword: 'just-typed-app-password',
      fromEmail: 'noreply@oryfolks.com',
    });
  });

  it('sends a blank smtpPassword when the field was never touched, letting the backend fall back to the saved one', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: { success: true } });
    const untouched = { ...settings, smtpPassword: '' }; // never echoed back by GET

    render(<IntegrationsTab settings={untouched} onChange={vi.fn()} readOnly={false} />);

    await user.click(screen.getByText('📤 Send Test Email'));

    expect(api.post).toHaveBeenCalledWith('/settings/test-smtp', expect.objectContaining({
      smtpPassword: '',
    }));
  });
});
