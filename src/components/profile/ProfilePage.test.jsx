import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfilePage from './ProfilePage';
import api from '../../services/api';
import { toast } from 'sonner';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

let mockUser;
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

// What GET /employees/profile/{employeeId} returns: the whole record, pay and bank included.
const profile = {
  id: 7,
  employeeId: 'EMP-T-001',
  name: 'Meera Manager',
  email: 'meera@oryfolks.com',
  phone: '9876500001',
  gender: 'Female',
  dateOfBirth: '1985-06-15',
  maritalStatus: 'Married',
  bloodGroup: 'O+',
  address: '10 Old Road',
  emergencyContactName: 'Ravi Kumar',
  emergencyContactPhone: '9876500002',
  relationship: 'Spouse',
  designation: 'Engineering Manager',
  department: 'Engineering',
  status: 'Active',
  salary: 100000,
  annualCtc: 1200000,
  reportingManager: 'admin@oryfolks.com',
  bankName: 'State Bank',
  bankAccountNumber: '604820931756',
  ifscCode: 'SBIN0001234',
  accountType: 'Savings',
  panNumber: 'ABCDE1234F',
  aadhaarNumber: '284719305648',
  uan: '100200300400',
};


const renderAs = async (role, roleName) => {
  mockUser = { role, employeeId: 'EMP-T-001', username: 'meera', email: 'meera@oryfolks.com' };
  render(<ProfilePage roleName={roleName} />);
  await screen.findByRole('heading', { level: 1, name: 'Meera Manager' });
};

const openComplianceTab = (user) => user.click(screen.getByRole('button', { name: /compliance & banking/i }));

describe('ProfilePage — who can change what', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('ofps_employee_id', 'EMP-T-001');
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url.startsWith('/employees/profile/') ? profile : [] }));
  });

  describe('personal details', () => {
    it('a change is a request for Admin approval, one per changed field, never a direct save', async () => {
      api.post.mockResolvedValue({ data: { message: 'ok' } });
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await user.click(screen.getByRole('button', { name: /request change/i }));
      const phone = screen.getByDisplayValue('9876500001');
      await user.clear(phone);
      await user.type(phone, '9123456780');
      await user.click(screen.getByRole('button', { name: /submit request/i }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post).toHaveBeenCalledWith('/employee/profile-update-request', expect.objectContaining({
        employeeId: 'EMP-T-001', fieldName: 'phone', currentValue: '9876500001', requestedValue: '9123456780',
      }));
      expect(api.put).not.toHaveBeenCalled();
    });

    it('has no Security tab: two-factor sign-in for a personal login is under Settings', async () => {
      await renderAs('employee', 'Employee');
      expect(screen.queryByRole('button', { name: /^security$/i })).not.toBeInTheDocument();
    });
  });

  // Until 2026-12-10 only a manager had this; a manager now sees their own record in their personal login, like everyone.
  describe('bank details', () => {
    it('are changed by one request for Admin approval, never by a direct save', async () => {
      api.post.mockResolvedValue({ data: { message: 'Your bank change has been submitted.' } });
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await openComplianceTab(user);
      await user.click(screen.getByRole('button', { name: /request bank change/i }));
      // The boxes start empty; the current values show as hints (the account number masked).
      await user.type(screen.getByPlaceholderText('•'.repeat(8) + '1756'), '740295183624');
      await user.type(screen.getByPlaceholderText('SBIN0001234'), 'hdfc0001234');
      await user.click(screen.getByRole('button', { name: /submit request/i }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post).toHaveBeenCalledWith('/employee/bank-change-request', {
        employeeId: 'EMP-T-001',
        bankAccountNumber: '740295183624',
        ifscCode: 'HDFC0001234',   // upper-cased as typed
        reason: 'Bank detail change requested from My Profile',
      });
      expect(api.put).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Your bank change has been submitted.');
    });

    it('a field left blank is not sent', async () => {
      api.post.mockResolvedValue({ data: { message: 'ok' } });
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await openComplianceTab(user);
      await user.click(screen.getByRole('button', { name: /request bank change/i }));
      await user.type(screen.getByPlaceholderText('State Bank'), 'HDFC Bank');
      await user.click(screen.getByRole('button', { name: /submit request/i }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post.mock.calls[0][1]).toEqual({
        employeeId: 'EMP-T-001', bankName: 'HDFC Bank', reason: 'Bank detail change requested from My Profile',
      });
    });

    it('says when a change is already waiting, and lets the record values be sent to withdraw it', async () => {
      api.get.mockImplementation((url) => Promise.resolve({
        data: url.startsWith('/employees/profile/') ? profile
          : [{ id: 7, fieldName: 'bankAccountNumber', requestedValue: '740295183624', status: 'Pending', requestedAt: '2026-12-14T05:00:00Z' }],
      }));
      api.post.mockResolvedValue({ data: { message: 'Your waiting bank change has been withdrawn.' } });
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await openComplianceTab(user);
      await user.click(screen.getByRole('button', { name: /request bank change/i }));
      expect(screen.getByText(/a change is already waiting for admin/i)).toBeInTheDocument();
      // The account number on record differs from the one waiting, so typing it again is a change.
      await user.type(screen.getByPlaceholderText('•'.repeat(8) + '1756'), '604820931756');
      await user.click(screen.getByRole('button', { name: /submit request/i }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(toast.success).toHaveBeenCalledWith('Your waiting bank change has been withdrawn.');
    });

    it('an account number that is not 9 to 18 digits is refused before anything is sent', async () => {
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await openComplianceTab(user);
      await user.click(screen.getByRole('button', { name: /request bank change/i }));
      await user.type(screen.getByPlaceholderText('•'.repeat(8) + '1756'), '12345');
      await user.click(screen.getByRole('button', { name: /submit request/i }));

      expect(toast.error).toHaveBeenCalledWith('Bank account number must contain 9 to 18 digits (no spaces).');
      expect(api.post).not.toHaveBeenCalled();
    });

    it('submitting with nothing changed sends nothing', async () => {
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await openComplianceTab(user);
      await user.click(screen.getByRole('button', { name: /request bank change/i }));
      await user.click(screen.getByRole('button', { name: /submit request/i }));

      expect(toast).toHaveBeenCalledWith('No changes to submit');
      expect(api.post).not.toHaveBeenCalled();
    });

    it('cancelling leaves the details as they were and sends nothing', async () => {
      const user = userEvent.setup();
      await renderAs('employee', 'Employee');

      await openComplianceTab(user);
      await user.click(screen.getByRole('button', { name: /request bank change/i }));
      await user.type(screen.getByPlaceholderText('State Bank'), 'HDFC Bank');
      await user.click(screen.getByRole('button', { name: /cancel/i }));

      expect(screen.getByRole('button', { name: /request bank change/i })).toBeInTheDocument();
      expect(screen.getByText('State Bank')).toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(api.put).not.toHaveBeenCalled();
    });
  });
});
