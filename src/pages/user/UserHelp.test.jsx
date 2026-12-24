import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import UserHelp from './UserHelp';
import api from '../../services/api';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe('UserHelp — ticketing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderWithRouter = (ui, initialEntries = ['/employee/help']) => {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        {ui}
      </MemoryRouter>
    );
  };

  it('renders the FAQ list untouched', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });
    renderWithRouter(<UserHelp />);
    expect(screen.getByText('When are payslips generated?')).toBeInTheDocument();
  });

  it('renders the ticket list from the API', async () => {
    api.get.mockResolvedValue({
      data: { success: true, data: [{ id: 1, subject: 'Payslip missing', category: 'PAYROLL', status: 'OPEN', createdAt: '2026-05-01T10:00:00' }] },
    });
    renderWithRouter(<UserHelp />);
    await waitFor(() => expect(screen.getByText('Payslip missing')).toBeInTheDocument());
  });

  it('shows the empty state when there are no tickets', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });
    renderWithRouter(<UserHelp />);
    await waitFor(() => expect(screen.getByText(/No tickets yet/)).toBeInTheDocument());
  });

  it('validates subject and message before submitting a new ticket', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });
    const user = userEvent.setup();
    renderWithRouter(<UserHelp />);
    await waitFor(() => expect(screen.getByText(/No tickets yet/)).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));
    await user.click(screen.getByRole('button', { name: 'Submit ticket' }));

    expect(api.post).not.toHaveBeenCalled();
    // and it says what is missing, beside each field, instead of only refusing
    expect(screen.getByText('Choose what this is about.')).toBeInTheDocument();
    expect(screen.getByText('Add a short subject.')).toBeInTheDocument();
    expect(screen.getByText('Describe the issue so the team can help.')).toBeInTheDocument();
  });

  it('submits a new ticket with subject/category/message', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });
    api.post.mockResolvedValue({ data: { success: true, data: { id: 1 } } });
    const user = userEvent.setup();
    renderWithRouter(<UserHelp />);
    await waitFor(() => expect(screen.getByText(/No tickets yet/)).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));
    await user.selectOptions(screen.getByLabelText(/Category/), 'PAYROLL');
    await user.type(screen.getByLabelText(/Subject/), '  Payslip missing ');
    await user.type(screen.getByRole('textbox', { name: 'Describe the issue' }), 'My March payslip is missing.');
    await user.click(screen.getByRole('button', { name: 'Submit ticket' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/employee/support-tickets', {
      subject: 'Payslip missing', category: 'PAYROLL', message: 'My March payslip is missing.',
    }));
  });

  it('limits the issue description to 2000 characters and counts them', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });
    const user = userEvent.setup();
    renderWithRouter(<UserHelp />);
    await waitFor(() => expect(screen.getByText(/No tickets yet/)).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));

    const box = screen.getByRole('textbox', { name: 'Describe the issue' });
    expect(box).toHaveAttribute('maxlength', '2000');
    expect(screen.getByTestId('note-counter')).toHaveTextContent('0 / 2000');
  });

  // ── 2026-12-02: category first, in the employee's words, with the team it goes to ─────────────────────────

  const openPopup = async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });
    const user = userEvent.setup();
    renderWithRouter(<UserHelp />);
    await waitFor(() => expect(screen.getByText(/No tickets yet/)).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));
    return { user, dialog: screen.getByRole('dialog', { name: 'Create Support Ticket' }) };
  };

  it('asks for the category first, then the subject, then the description', async () => {
    const { dialog } = await openPopup();
    const fields = [...dialog.querySelectorAll('select, input[type="text"], textarea')];
    expect(fields.map((f) => f.tagName.toLowerCase())).toEqual(['select', 'input', 'textarea']);
    expect(fields[0]).toBe(screen.getByLabelText(/Category/));
    expect(fields[1]).toBe(screen.getByLabelText(/Subject/));
    expect(fields[0]).toHaveFocus();
  });

  it('lists the five categories the server accepts, in words, with no category pre-chosen', async () => {
    const { dialog } = await openPopup();
    const select = within(dialog).getByLabelText(/Category/);
    expect(select).toHaveValue('');
    const options = within(select).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      'Choose a category…', 'Payroll & salary', 'Attendance & leave', 'My profile & documents', 'Technical problem', 'Something else']);
    expect(options.slice(1).map((o) => o.value).sort()).toEqual(['ATTENDANCE', 'GENERAL', 'PAYROLL', 'PROFILE', 'TECHNICAL']);
  });

  it('names the team each category goes to, and what belongs in it: HR for attendance, Admin for the rest', async () => {
    const { user, dialog } = await openPopup();
    const routing = within(dialog).getByTestId('ticket-routing');
    expect(routing).toHaveTextContent('Choose a category to see which team receives your ticket.');

    await user.selectOptions(within(dialog).getByLabelText(/Category/), 'ATTENDANCE');
    expect(routing).toHaveTextContent('Goes to the HR team.');
    expect(routing).toHaveTextContent('Wrong present or LOP days');

    for (const [value, about] of [['PAYROLL', 'a deduction, TDS'], ['PROFILE', 'bank or PAN details'], ['TECHNICAL', 'cannot sign in'], ['GENERAL', 'passes it on']]) {
      await user.selectOptions(within(dialog).getByLabelText(/Category/), value);
      expect(routing).toHaveTextContent('Goes to the Admin team.');
      expect(routing).toHaveTextContent(about);
    }
  });

  it('gives each category its own hint for the subject and the description', async () => {
    const { user, dialog } = await openPopup();
    await user.selectOptions(within(dialog).getByLabelText(/Category/), 'PAYROLL');
    expect(within(dialog).getByLabelText(/Subject/)).toHaveAttribute('placeholder', 'e.g. August payslip shows 2 LOP days');
    expect(within(dialog).getByRole('textbox', { name: 'Describe the issue' })).toHaveAttribute('placeholder', expect.stringContaining('Which month?'));
    await user.selectOptions(within(dialog).getByLabelText(/Category/), 'ATTENDANCE');
    expect(within(dialog).getByRole('textbox', { name: 'Describe the issue' })).toHaveAttribute('placeholder', expect.stringContaining('Which dates?'));
  });

  it('stops the subject at 120 characters and counts it', async () => {
    const { dialog } = await openPopup();
    expect(within(dialog).getByLabelText(/Subject/)).toHaveAttribute('maxlength', '120');
    expect(within(dialog).getByTestId('subject-counter')).toHaveTextContent('0 / 120');
  });

  it('on a first try moves to the first thing that is missing, and clears the message once it is filled', async () => {
    const { user, dialog } = await openPopup();
    await user.click(within(dialog).getByRole('button', { name: 'Submit ticket' }));
    expect(within(dialog).getByLabelText(/Category/)).toHaveFocus();
    expect(within(dialog).getByLabelText(/Category/)).toHaveAttribute('aria-invalid', 'true');

    await user.selectOptions(within(dialog).getByLabelText(/Category/), 'GENERAL');
    expect(screen.queryByText('Choose what this is about.')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Submit ticket' }));
    expect(within(dialog).getByLabelText(/Subject/)).toHaveFocus();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('closes on Escape and on Cancel and on the close button, but not when the dark area outside is clicked', async () => {
    const { user, dialog } = await openPopup();
    await user.type(within(dialog).getByLabelText(/Subject/), 'half written');
    fireEvent.mouseDown(dialog.parentElement);
    fireEvent.click(dialog.parentElement);
    expect(screen.getByRole('dialog')).toBeInTheDocument();     // a stray click does not lose what was typed

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts empty each time it is opened', async () => {
    const { user, dialog } = await openPopup();
    await user.type(within(dialog).getByLabelText(/Subject/), 'left over');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Create Ticket' }));
    expect(screen.getByLabelText(/Subject/)).toHaveValue('');
  });

  it('shows the category in words in the ticket list, not the raw name', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [
      { id: 1, subject: 'LOP wrong', category: 'ATTENDANCE', status: 'OPEN', createdAt: '2026-12-02T10:00:00' },
      { id: 2, subject: 'Bank detail', category: 'PROFILE', status: 'OPEN', createdAt: '2026-12-02T11:00:00' },
    ] } });
    renderWithRouter(<UserHelp />);
    expect(await screen.findByText(/Attendance & leave ·/)).toBeInTheDocument();
    expect(screen.getByText(/My profile & documents ·/)).toBeInTheDocument();
    expect(screen.queryByText(/ATTENDANCE ·/)).not.toBeInTheDocument();
  });

  it('shows when a ticket was raised and when anyone last wrote on it, in Indian time', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [
      { id: 1, subject: 'ddfdf', category: 'PAYROLL', status: 'IN_PROGRESS', assignedTo: 'admin',
        createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-04T09:30:00Z' },
      { id: 2, subject: 'attendance', category: 'ATTENDANCE', status: 'OPEN',
        createdAt: '2026-12-02T11:00:00Z', updatedAt: '2026-12-02T11:00:20Z' },
    ] } });
    renderWithRouter(<UserHelp />);

    const replied = (await screen.findByText('ddfdf')).parentElement;
    expect(replied).toHaveTextContent('Raised 02 Dec 2026, 03:30 pm IST');
    expect(replied).toHaveTextContent('Last activity 04 Dec 2026, 03:00 pm IST');   // 09:30 UTC is 15:00 in India
    expect(replied).toHaveTextContent('Handled by admin');
    const untouched = screen.getByText('attendance').parentElement;
    expect(untouched).toHaveTextContent('Raised 02 Dec 2026, 04:30 pm IST');
    expect(untouched).not.toHaveTextContent('Last activity');                         // nothing since it was raised
  });

  it('automatically opens ticket thread when ?ticket= query param is provided', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/employee/support-tickets') {
        return Promise.resolve({ data: { success: true, data: [{ id: 42, subject: 'Tax deduction query', category: 'PAYROLL', status: 'IN_PROGRESS', createdAt: '2026-05-01T10:00:00' }] } });
      }
      if (url === '/employee/support-tickets/42') {
        return Promise.resolve({ data: { success: true, data: { id: 42, subject: 'Tax deduction query', category: 'PAYROLL', status: 'IN_PROGRESS', messages: [{ id: 1, senderType: 'STAFF', senderName: 'hr.jane', message: 'We reviewed and adjusted the tax.', createdAt: '2026-05-01T11:00:00' }] } } });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    renderWithRouter(<UserHelp />, ['/employee/help?ticket=42']);
    await waitFor(() => expect(screen.getByText('We reviewed and adjusted the tax.')).toBeInTheDocument());
    expect(screen.getByText(/hr\.jane \(Support\)/)).toBeInTheDocument();
  });

  it('displays ticket reference number and unread badge, clearing it once opened', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/employee/support-tickets/42') {
        return Promise.resolve({ data: { success: true, data: { id: 42, subject: 'Tax deduction query', category: 'PAYROLL', status: 'IN_PROGRESS', createdAt: '2026-05-01T10:00:00', messages: [] } } });
      }
      return Promise.resolve({ data: { success: true, data: [{ id: 42, subject: 'Tax deduction query', category: 'PAYROLL', status: 'IN_PROGRESS', unreadCount: 3, createdAt: '2026-05-01T10:00:00' }] } });
    });
    const user = userEvent.setup();
    renderWithRouter(<UserHelp />);
    const badge = await screen.findByTestId('ticket-unread-42');
    expect(badge).toHaveTextContent('3 new');
    expect(screen.getByText(/#42 · Payroll/)).toBeInTheDocument();

    await user.click(screen.getByText('Tax deduction query'));
    await waitFor(() => expect(screen.queryByTestId('ticket-unread-42')).not.toBeInTheDocument());
  });
});
