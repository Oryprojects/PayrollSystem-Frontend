import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import UserSettings from './UserSettings';
import api from '../../services/api';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), put: vi.fn(), post: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

const changePassword = vi.hoisted(() => vi.fn());
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'asha@oryfolks.com' }, changePassword }),
}));

// QA bug found 2026-08-21: Download Data read Aadhaar/PAN/bank-account/emergency-contact
// under the WRONG property names (aadharNumber/pan/bankAccount/accountNumber/
// emergencyContact instead of EmployeeDTO's real aadhaarNumber/panNumber/
// bankAccountNumber/emergencyContactName+Phone), so those fields were always blank in
// every export regardless of what the employee actually has on file.
const autoTableCalls = [];
vi.mock('jspdf', () => ({
  default: class MockJsPDF {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    lastAutoTable = { finalY: 40 };
    setFontSize() {} setTextColor() {} text() {} addImage() {} setDrawColor() {} line() {}
    save() {}
  },
}));
vi.mock('jspdf-autotable', () => ({
  default: vi.fn((doc, opts) => {
    autoTableCalls.push(opts);
    doc.lastAutoTable = { finalY: doc.lastAutoTable.finalY + 20 };
  }),
}));

const prefs = [
  { category: 'APPROVAL_REQUESTS', enabled: true },
  { category: 'TAX_FILING_REMINDERS', enabled: true },
  { category: 'PAYSLIP_GENERATED', enabled: false },
];

describe('UserSettings — notification preferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads preferences from the backend on mount', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: prefs } });
    render(<UserSettings />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/employee/notification-preferences'));
    expect(screen.getByText('Payslip Generated')).toBeInTheDocument();
  });

  it('sends only the changed category on save, not the whole list', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: prefs } });
    api.put.mockResolvedValue({ data: { success: true } });
    const user = userEvent.setup();

    render(<UserSettings />);
    await waitFor(() => expect(screen.getByText('Payslip Generated')).toBeInTheDocument());

    const row = screen.getByText('Payslip Generated').closest('div').parentElement;
    const checkbox = row.querySelector('input[type="checkbox"]');
    await user.click(checkbox);

    await user.click(screen.getByText('Save Changes'));

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put).toHaveBeenCalledWith('/employee/notification-preferences', [
      { category: 'PAYSLIP_GENERATED', enabled: true },
    ]);
  });

  it('does not call the API when nothing changed', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: prefs } });
    const user = userEvent.setup();

    render(<UserSettings />);
    await waitFor(() => expect(screen.getByText('Payslip Generated')).toBeInTheDocument());

    await user.click(screen.getByText('Save Changes'));

    expect(api.put).not.toHaveBeenCalled();
  });
});

describe('UserSettings — change password', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { success: true, data: prefs } });
  });

  it('rejects a new password that fails the server-mirrored policy without calling the API', async () => {
    const user = userEvent.setup();
    render(<UserSettings />);
    await waitFor(() => expect(screen.getByText('Payslip Generated')).toBeInTheDocument());

    await user.type(screen.getByPlaceholderText('At least 8 characters'), 'weak');
    // Current + confirm need values too, otherwise the earlier "enter current password"
    // check would short-circuit before the policy check under test.
    await user.type(screen.getByLabelText('Current Password'), 'OldPass1!');
    await user.click(screen.getByRole('button', { name: /Change Password/ }));

    expect(changePassword).not.toHaveBeenCalled();
  });

  it('rejects a mismatched confirmation without calling the API', async () => {
    const user = userEvent.setup();
    render(<UserSettings />);
    await waitFor(() => expect(screen.getByText('Payslip Generated')).toBeInTheDocument());

    await user.type(screen.getByLabelText('Current Password'), 'OldPass1!');
    await user.type(screen.getByPlaceholderText('At least 8 characters'), 'NewPass1!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Different1!');
    await user.click(screen.getByRole('button', { name: /Change Password/ }));

    expect(changePassword).not.toHaveBeenCalled();
  });

  it('submits a valid password change and says what it does to other sign-ins', async () => {
    changePassword.mockResolvedValue({ data: { accessToken: 'fresh' } });
    const user = userEvent.setup();
    render(<UserSettings />);
    await waitFor(() => expect(screen.getByText('Payslip Generated')).toBeInTheDocument());

    await user.type(screen.getByLabelText('Current Password'), 'OldPass1!');
    await user.type(screen.getByPlaceholderText('At least 8 characters'), 'NewPass1!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'NewPass1!');
    await user.click(screen.getByRole('button', { name: /Change Password/ }));

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('OldPass1!', 'NewPass1!'));
    expect(toast.success).toHaveBeenCalledWith('Password changed successfully',
      { description: 'Any other browser or device signed in to your account has been signed out.' });
  });
});

describe('UserSettings — Download Data', () => {
  const profile = {
    employeeId: 'EMP-1',
    name: 'Asha Kumar',
    aadhaarNumber: '123456789012',
    panNumber: 'ABCDE1234F',
    bankAccountNumber: '50100234567801',
    emergencyContactName: 'Priya Kumar',
    emergencyContactPhone: '9849099001',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    autoTableCalls.length = 0;
    sessionStorage.setItem('ofps_employee_id', 'EMP-1');
    // jsdom never fires onload/onerror for a real network image; resolve to the
    // "logo not found" fallback branch so the download flow doesn't hang forever.
    globalThis.Image = class {
      setAttribute() {}
      set src(_v) { queueMicrotask(() => this.onerror && this.onerror()); }
    };
  });

  it('exports the employee\'s real Aadhaar, PAN, bank account, and emergency contact — not blank placeholders', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/employee/notification-preferences') {
        return Promise.resolve({ data: { success: true, data: prefs } });
      }
      if (url === '/employees/profile/EMP-1') {
        return Promise.resolve({ data: profile });
      }
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
    const user = userEvent.setup();

    render(<UserSettings />);
    await waitFor(() => expect(screen.getByText('Download Data')).toBeInTheDocument());
    await user.click(screen.getByText('Download Data'));

    await waitFor(() => expect(autoTableCalls.length).toBeGreaterThan(0));

    const personalSection = autoTableCalls.find(
      (c) => c.head[0][0].content === 'Personal Information'
    );
    expect(personalSection.body).toContainEqual(['Aadhaar Number', '123456789012']);
    expect(personalSection.body).toContainEqual(['PAN Number', 'ABCDE1234F']);
    expect(personalSection.body).toContainEqual(['Emergency Contact', 'Priya Kumar — 9849099001']);

    const bankingSection = autoTableCalls.find(
      (c) => c.head[0][0].content === 'Banking Information'
    );
    expect(bankingSection.body).toContainEqual(['Account Number', '50100234567801']);
  });
});
