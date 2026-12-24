import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { NotificationProvider, useNotifications } from './NotificationContext';
import api from '../services/api';
import { toast } from 'sonner';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() } }));
const who = vi.hoisted(() => ({ user: { email: 'hr@oryfolks.com', role: 'HR' } }));
vi.mock('./AuthContext', () => ({ useAuth: () => who }));
const navigate = vi.hoisted(() => vi.fn());
const where = vi.hoisted(() => ({ pathname: '/hr' }));
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate, useLocation: () => where }));

// A new notification must pop up, not only sit in the bell: ticket messages first (BUG-04 / BUG-05), then every notice in
// every panel (owner, 2026-12-15).
const message = (id, extra = {}) => ({
  id, type: 'ticket', read: false, relatedEntityId: '23', createdAt: '2026-12-04T07:00:00Z',
  title: 'New message on Support Ticket [ATTENDANCE] — Mismatch', message: 'Employee EMP-2024-004 sent a new message.', ...extra,
});
const mount = () => renderHook(() => useNotifications(), { wrapper: NotificationProvider });
const poll = (result) => act(async () => { await result.current.fetchNotifications(); });

describe('notification pop-ups', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    who.user = { email: 'hr@oryfolks.com', role: 'HR' };
    where.pathname = '/hr';
    api.put.mockResolvedValue({});
  });

  it('pops up a new employee message once, and not again on the next poll', async () => {
    let list = [];
    api.get.mockImplementation(() => Promise.resolve({ data: list }));
    const { result } = mount();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(toast.info).not.toHaveBeenCalled();

    list = [message(5)];
    await poll(result);
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info.mock.calls[0][0]).toBe('New message on Support Ticket [ATTENDANCE] — Mismatch');

    await poll(result);
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it('"Open" on the pop-up goes to that ticket', async () => {
    api.get.mockResolvedValue({ data: [message(5)] });
    mount();
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    await act(async () => { await toast.info.mock.calls[0][1].action.onClick(); });
    expect(navigate).toHaveBeenCalledWith('/hr/support-tickets?ticket=23');
  });

  it('sums several waiting notices into one pop-up at sign-in, then counts only the new ones', async () => {
    who.user = { email: 'admin@oryfolks.com', role: 'ADMIN' };
    let list = [message(5), message(6, { title: 'New Support Ticket [PAYROLL] — Payslip' })];
    api.get.mockImplementation(() => Promise.resolve({ data: list }));
    const { result } = mount();
    await waitFor(() => expect(toast.info).toHaveBeenCalledTimes(1));
    expect(toast.info.mock.calls[0][0]).toBe('You have 2 unread notifications');

    list = [...list, message(7), message(8, { title: 'Attendance Review Required', type: 'info' })];
    await poll(result);
    expect(toast.info).toHaveBeenCalledTimes(2);
    expect(toast.info.mock.calls[1][0]).toBe('2 new notifications');
    expect(toast.info.mock.calls[1][1].description).toBe('Latest: Attendance Review Required');
  });

  it('tells an open ticket screen to refresh', async () => {
    const heard = vi.fn();
    window.addEventListener('ticket-updated', heard);
    api.get.mockResolvedValue({ data: [message(5)] });
    mount();
    await waitFor(() => expect(heard).toHaveBeenCalled());
    window.removeEventListener('ticket-updated', heard);
  });

  it.each(['HR', 'ADMIN', 'MANAGER', 'EMPLOYEE'])('pops up any new notice for %s', async (role) => {
    who.user = { email: role.toLowerCase() + '@oryfolks.com', role };
    api.get.mockResolvedValue({ data: [message(9, { type: 'info', title: 'Payroll Ready for Your Approval' })] });
    mount();
    await waitFor(() => expect(toast.info).toHaveBeenCalledTimes(1));
    expect(toast.info.mock.calls[0][0]).toBe('Payroll Ready for Your Approval');
  });

  it('does not pop up a notice already read', async () => {
    api.get.mockResolvedValue({ data: [message(5, { read: true })] });
    const { result } = mount();
    await waitFor(() => expect(result.current.notifications).toHaveLength(1));
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('keeps a notice for when a hidden tab is looked at again', async () => {
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    api.get.mockResolvedValue({ data: [message(5)] });
    const { result } = mount();
    await waitFor(() => expect(result.current.notifications).toHaveLength(1));
    expect(toast.info).not.toHaveBeenCalled();

    hidden.mockReturnValue('visible');
    await poll(result);
    expect(toast.info).toHaveBeenCalledTimes(1);
    hidden.mockRestore();
  });
});

// Bug-011: the home page of a browser that still held a sign-in showed "You have 105 unread notifications".
describe('notification pop-ups stay inside the panels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    who.user = { email: 'admin@oryfolks.com', role: 'ADMIN' };
    api.get.mockResolvedValue({ data: [message(5)] });
  });

  it.each(['/', '/auth', '/book-demo', '/support', '/login'])('shows and fetches nothing on %s', async (path) => {
    where.pathname = path;
    const { result } = mount();
    await poll(result);

    expect(api.get).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    expect(result.current.notifications).toEqual([]);
  });

  it('pops up once they are in a panel, and leaving it takes the pop-up away', async () => {
    where.pathname = '/';
    const { rerender } = mount();
    expect(toast.info).not.toHaveBeenCalled();

    where.pathname = '/admin';
    rerender();
    await waitFor(() => expect(toast.info).toHaveBeenCalledTimes(1));

    where.pathname = '/';
    rerender();
    expect(toast.dismiss).toHaveBeenCalledWith('notice-5');
  });

  it('an answer that arrives after sign-out is thrown away', async () => {
    where.pathname = '/admin';
    let answer;
    api.get.mockImplementation(() => new Promise((resolve) => { answer = () => resolve({ data: [message(5)] }); }));
    const { result, rerender } = mount();
    await waitFor(() => expect(api.get).toHaveBeenCalled());

    who.user = null;
    rerender();
    await act(async () => { answer(); });

    expect(toast.info).not.toHaveBeenCalled();
    expect(result.current.notifications).toEqual([]);
  });
});
