import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SupportTicketQueue from './SupportTicketQueue';
import api from '../../services/api';
import { BrowserRouter } from 'react-router-dom';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: { role: 'HR', username: 'hr.jane' } })),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe('SupportTicketQueue — Category & Role Filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders HR category tabs by default for HR user', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } });

    render(
      <BrowserRouter>
        <SupportTicketQueue />
      </BrowserRouter>
    );

    expect(screen.getByText('HR Helpdesk')).toBeInTheDocument();
    expect(screen.getByText('All Categories')).toBeInTheDocument();
    expect(screen.getByText('Attendance')).toBeInTheDocument();
    // HR only has Attendance — Payroll, Profile, Technical, General are in Admin
    expect(screen.queryByText('Payroll')).not.toBeInTheDocument();
    expect(screen.queryByText('Profile')).not.toBeInTheDocument();
    expect(screen.queryByText('Technical')).not.toBeInTheDocument();
    expect(screen.queryByText('General')).not.toBeInTheDocument();
  });

  it('fetches tickets with category filter when category tab is clicked', async () => {
    api.get.mockResolvedValue({
      data: {
        success: true,
        data: [
          {
            id: 10,
            subject: 'Attendance correction query',
            category: 'ATTENDANCE',
            status: 'OPEN',
            employeeId: 'EMP-001',
            createdAt: '2026-11-04T10:00:00Z',
          },
        ],
      },
    });

    const user = userEvent.setup();
    render(
      <BrowserRouter>
        <SupportTicketQueue />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/hr/support-tickets', {
        params: { status: 'OPEN' },
      });
    });

    // Click on 'Attendance' category tab button
    const attendanceBtn = screen.getByRole('button', { name: 'Attendance' });
    await user.click(attendanceBtn);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/hr/support-tickets', {
        params: { status: 'OPEN', category: 'ATTENDANCE' },
      });
    });
  });

  it('renders Admin categories and calls /admin/support-tickets for Admin user', async () => {
    const { useAuth } = await import('../../context/AuthContext');
    useAuth.mockReturnValue({ user: { role: 'ADMIN', username: 'admin.super' } });

    api.get.mockResolvedValue({ data: { success: true, data: [] } });

    render(
      <BrowserRouter>
        <SupportTicketQueue />
      </BrowserRouter>
    );

    expect(screen.getByText('Admin Helpdesk')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Payroll' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Technical' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'General' })).toBeInTheDocument();
    // Admin does NOT have Attendance
    expect(screen.queryByRole('button', { name: 'Attendance' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/admin/support-tickets', {
        params: { status: 'OPEN' },
      });
    });
  });
});

describe('SupportTicketQueue — new messages show without a reload (BUG-04 / BUG-05)', () => {
  const thread = (messages, status = 'OPEN') => ({
    id: 23, subject: 'Mismatch', category: 'ATTENDANCE', status, employeeId: 'EMP-2024-004', employeeName: 'Thanusree Challagundla',
    createdAt: '2026-12-04T07:00:00Z', updatedAt: '2026-12-04T07:00:00Z', messages,
  });
  const said = (id, text) => ({ id, senderType: 'EMPLOYEE', senderName: 'EMP-2024-004', message: text, createdAt: '2026-12-04T07:00:00Z' });
  let current;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { useAuth } = await import('../../context/AuthContext');
    useAuth.mockReturnValue({ user: { role: 'HR', username: 'hr.jane' } });
    current = thread([said(1, 'first message')]);
    api.get.mockImplementation((url) => Promise.resolve({ data: { success: true, data: url.endsWith('/23') ? current : [current] } }));
  });

  const openIt = async () => {
    const user = userEvent.setup();
    render(<BrowserRouter><SupportTicketQueue /></BrowserRouter>);
    await user.click(await screen.findByText('Mismatch'));
    await screen.findByText('first message');
    return user;
  };

  it('brings a new message into the open thread and keeps the half-typed reply', async () => {
    const user = await openIt();
    await user.type(screen.getByPlaceholderText('Type a reply…'), 'half typed');

    current = thread([said(1, 'first message'), said(2, 'a second message')]);
    window.dispatchEvent(new CustomEvent('ticket-updated'));

    expect(await screen.findByText('a second message')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Type a reply…')).toHaveValue('half typed');
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it('looks again by itself every few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<BrowserRouter><SupportTicketQueue /></BrowserRouter>);
      await screen.findByText('Mismatch');
      const before = api.get.mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(10_500); });
      expect(api.get.mock.calls.length).toBeGreaterThan(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps what is on screen when a background refresh fails', async () => {
    await openIt();
    api.get.mockRejectedValue(new Error('offline'));
    await act(async () => { window.dispatchEvent(new CustomEvent('ticket-updated')); });
    expect(screen.getByText('first message')).toBeInTheDocument();
    expect(screen.queryByText('No tickets in this view')).not.toBeInTheDocument();
  });
});

describe('SupportTicketQueue — who raised it and when', () => {
  const ticket = (extra = {}) => ({
    id: 21, subject: 'Mismatch', category: 'ATTENDANCE', status: 'OPEN',
    employeeId: 'EMP-2024-004', employeeName: 'Thanusree Challagundla',
    createdAt: '2026-12-01T04:30:00Z', updatedAt: '2026-12-01T04:30:00Z', ...extra,
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    const { useAuth } = await import('../../context/AuthContext');
    useAuth.mockReturnValue({ user: { role: 'HR', username: 'hr.jane' } });
  });

  const renderQueue = () => render(<BrowserRouter><SupportTicketQueue /></BrowserRouter>);

  it('names the employee beside the ID on each row (BUG-03)', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [ticket()] } });
    renderQueue();
    expect(await screen.findByText('Thanusree Challagundla (EMP-2024-004)')).toBeInTheDocument();
  });

  it('falls back to the bare ID when the employee has no name on file', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [ticket({ employeeName: null })] } });
    renderQueue();
    expect(await screen.findByText('EMP-2024-004')).toBeInTheDocument();
  });

  it('shows the raised time in IST, and the last-activity time once a later message has moved it (BUG-04)', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [ticket({ updatedAt: '2026-12-03T11:37:00Z' })] } });
    renderQueue();
    const row = (await screen.findByText('Thanusree Challagundla (EMP-2024-004)')).parentElement;
    expect(row).toHaveTextContent('Raised 01 Dec 2026, 10:00 am IST');          // 04:30 UTC is 10:00 in India
    expect(row).toHaveTextContent('Last activity 03 Dec 2026, 05:07 pm IST');   // 11:37 UTC is 17:07 in India
  });

  it('does not repeat the time as "last activity" for a ticket nobody has written to since it was raised', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [ticket({ updatedAt: '2026-12-01T04:30:20Z' })] } });
    renderQueue();
    const row = (await screen.findByText('Thanusree Challagundla (EMP-2024-004)')).parentElement;
    expect(row).toHaveTextContent('Raised 01 Dec 2026, 10:00 am IST');
    expect(row).not.toHaveTextContent('Last activity');
  });

  it('displays ticket number and unread message badge, clearing it once the chat is opened', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/21')) {
        return Promise.resolve({ data: { success: true, data: ticket({ messages: [] }) } });
      }
      return Promise.resolve({ data: { success: true, data: [ticket({ unreadCount: 2 })] } });
    });
    const user = userEvent.setup();
    renderQueue();
    expect(await screen.findByText('#21')).toBeInTheDocument();
    const badge = screen.getByTestId('ticket-unread-21');
    expect(badge).toHaveTextContent('2 new');

    await user.click(screen.getByText('Mismatch'));
    await waitFor(() => expect(screen.queryByTestId('ticket-unread-21')).not.toBeInTheDocument());
  });
});
