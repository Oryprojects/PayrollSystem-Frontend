import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ChangeStatusModal from './ChangeStatusModal';
import api from '../../services/api';
import { toast } from 'sonner';

/** The employee list's "Change Status": every exit status needs a last working day, and Terminated shows its e-mail first. */

vi.mock('../../services/api', () => ({ default: { post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const person = (extra) => ({ id: 7, employeeId: 'EMP-7', name: 'Asha', status: 'Active', ...extra });

function open(extra, onSave = vi.fn().mockResolvedValue()) {
  render(<ChangeStatusModal employee={person(extra)} onSave={onSave} onCancel={vi.fn()} />);
  return onSave;
}

const choose = (status) => fireEvent.change(screen.getByLabelText('Status'), { target: { value: status } });
const dayBox = () => screen.queryByLabelText('Last working day (required)');
const save = () => screen.getByRole('button', { name: 'Change Status' });

describe('ChangeStatusModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.post.mockResolvedValue({ data: { data: { to: ['asha@oryfolks.com'], subject: 'OryFolks: end of your employment',
      body: 'Hello Asha,', assetHandover: 'Return the laptop.', fnfTimeline: 'Within 30 days.', personalEmail: null } } });
  });

  it.each(['Notice Period', 'Absconded', 'Deceased'])('%s waits for a last working day and sends no e-mail', async (status) => {
    const onSave = open();
    expect(save()).toBeDisabled();
    choose(status);
    expect(save()).toBeDisabled();

    fireEvent.change(dayBox(), { target: { value: '2027-01-15' } });
    fireEvent.click(save());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ status, lastWorkingDay: '2027-01-15' }));
    expect(api.post).not.toHaveBeenCalled();
  });

  it('a status that keeps them here asks for no date', async () => {
    const onSave = open();
    choose('On Leave');
    expect(dayBox()).not.toBeInTheDocument();
    fireEvent.click(save());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ status: 'On Leave' }));
  });

  it('Terminated opens the e-mail pop-up, and only its confirm sends the change', async () => {
    const onSave = open();
    choose('Terminated');
    expect(await screen.findByText('Hello Asha,')).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Confirm termination and send' });
    expect(confirm).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Last working day (required)'), { target: { value: '2027-01-15' } });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ status: 'Terminated', lastWorkingDay: '2027-01-15' }));
  });

  it('cancelling the e-mail pop-up goes back without changing anything', async () => {
    const onSave = open();
    choose('Terminated');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.getByLabelText('Status')).toHaveValue('Active');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('someone already Terminated with no last working day can be given one, without another e-mail', async () => {
    const onSave = open({ status: 'Terminated' });
    expect(save()).toBeDisabled();
    fireEvent.change(dayBox(), { target: { value: '2026-12-10' } });
    fireEvent.click(save());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ status: 'Terminated', lastWorkingDay: '2026-12-10' }));
    expect(api.post).not.toHaveBeenCalled();
  });

  it('shows why the server refused and stays open', async () => {
    const refused = { response: { data: { message: 'The last working day cannot be before the date of joining.' } } };
    open({}, vi.fn().mockRejectedValue(refused));
    choose('Absconded');
    fireEvent.change(dayBox(), { target: { value: '2000-01-01' } });
    fireEvent.click(save());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('The last working day cannot be before the date of joining.'));
    expect(screen.getByLabelText('Status')).toHaveValue('Absconded');
    expect(save()).toBeEnabled();
  });
});
