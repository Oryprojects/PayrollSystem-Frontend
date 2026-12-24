import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Employees from './Employees';
import api from '../../services/api';
import { toast } from 'sonner';

/**
 * Moving someone to the Draft Box takes them off every pay run. A leaver whose last pay run is not paid yet would never be
 * paid for the days they worked, so the server refuses (409) and this pop-up then says why and offers "Move anyway"
 * (owner, 2026-12-15).
 */

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn(), warning: vi.fn() } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../hooks/useBreakpoint', () => ({ useBreakpoint: () => ({ isMobile: false, isTablet: false }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'admin' } }) }));
vi.mock('../../context/CompanyDataContext', () => ({
  useCompanyData: () => ({ employees: PEOPLE, updateEmployee: vi.fn(), refreshEmployees: vi.fn(), loading: false }),
}));
vi.mock('../../components/employees/AddEmployeeWizard', () => ({ default: () => null }));
vi.mock('../../components/employees/EditEmployeeModal', () => ({ default: () => null }));
vi.mock('../../components/employees/BulkUploadModal', () => ({ default: () => null }));
vi.mock('./components/EmployeeDrawer', () => ({ default: () => null }));

const PEOPLE = [{
  id: 7, employeeId: 'EMP-2026-007', name: 'Mid Cycle Leaver', email: 'leaver@example.com', department: 'Engineering',
  designation: 'Engineer', status: 'Terminated', employmentType: 'Full-Time',
}];

const WHY = "Mid Cycle Leaver's last working day is 2026-12-10, and no pay has been made to them for the DEC 2026 pay run, which holds that day.";

async function openMoveToDraft() {
  render(<Employees />);
  await userEvent.click(await screen.findByTitle('More actions'));
  await userEvent.click(await screen.findByRole('button', { name: /Move to Draft/ }));
  return screen.findByRole('heading', { name: 'Move to Draft Box?' });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: [] });
});

describe('Move to Draft Box', () => {
  it('moves them straight away when nothing is owed', async () => {
    api.delete.mockResolvedValue({ data: { status: 'success' } });
    await openMoveToDraft();

    await userEvent.click(screen.getByRole('button', { name: /^Move to Draft$/ }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/employees/7', undefined));
    expect(toast.success).toHaveBeenCalledWith('Mid Cycle Leaver moved to Draft Box');
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Move to Draft Box?' })).not.toBeInTheDocument());
  });

  it('shows why a leaver cannot be moved yet, keeps the pop-up open, and moves them only on "Move anyway"', async () => {
    api.delete.mockRejectedValueOnce({ response: { status: 409, data: { message: WHY } } })
      .mockResolvedValueOnce({ data: { status: 'success' } });
    await openMoveToDraft();

    await userEvent.click(screen.getByRole('button', { name: /^Move to Draft$/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(WHY);
    expect(screen.getByRole('heading', { name: 'Move to Draft Box?' })).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Move anyway/ }));

    await waitFor(() => expect(api.delete).toHaveBeenLastCalledWith('/employees/7', { params: { confirmUnpaid: true } }));
    expect(toast.success).toHaveBeenCalledWith('Mid Cycle Leaver moved to Draft Box');
  });

  it('"Keep them" closes the pop-up and nothing is moved', async () => {
    api.delete.mockRejectedValueOnce({ response: { status: 409, data: { message: WHY } } });
    await openMoveToDraft();
    await userEvent.click(screen.getByRole('button', { name: /^Move to Draft$/ }));
    await screen.findByRole('alert');

    await userEvent.click(screen.getByRole('button', { name: 'Keep them' }));

    expect(screen.queryByRole('heading', { name: 'Move to Draft Box?' })).not.toBeInTheDocument();
    expect(api.delete).toHaveBeenCalledTimes(1);
  });

  it('any other failure is a plain error and closes the pop-up', async () => {
    api.delete.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Boom' } } });
    await openMoveToDraft();

    await userEvent.click(screen.getByRole('button', { name: /^Move to Draft$/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Boom'));
    expect(screen.queryByRole('heading', { name: 'Move to Draft Box?' })).not.toBeInTheDocument();
  });
});

describe('Row menu', () => {
  it('offers the Admin four actions in order, and "Change Status" opens its pop-up', async () => {
    render(<Employees />);
    await userEvent.click(await screen.findByTitle('More actions'));
    const items = ['View Full Profile', 'Edit Employee', 'Change Status', 'Move to Draft'];
    const buttons = items.map((name) => screen.getByRole('button', { name: new RegExp(`${name}$`) }));
    expect([...buttons[0].parentElement.querySelectorAll('button')]).toEqual(buttons);

    await userEvent.click(buttons[2]);

    expect(screen.getByRole('dialog', { name: 'Change status of Mid Cycle Leaver' })).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('Terminated');
  });
});
