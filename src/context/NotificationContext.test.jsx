import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { NotificationProvider, useNotifications } from './NotificationContext';
import api from '../services/api';
import { toast } from 'sonner';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() } }));
// a stable user object: a new one per render would re-run the polling effect forever
vi.mock('./AuthContext', () => { const user = { email: 'hr@oryfolks.com', role: 'HR' }; return { useAuth: () => ({ user }) }; });
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn(), useLocation: () => ({ pathname: '/hr' }) }));

// Bug-007: notifications stayed visible after Clear / Clear all.
const note = (id) => ({ id, title: `Note ${id}`, message: 'm', type: 'info', read: false, createdAt: '2026-10-29T08:00:00' });

const mount = () => renderHook(() => useNotifications(), { wrapper: NotificationProvider });
const ids = (result) => result.current.notifications.map(n => n.id);

describe('NotificationContext clearing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('Clear all deletes on the server, and the notifications do not come back on the next poll', async () => {
    let cleared = false;
    api.get.mockImplementation(() => Promise.resolve({ data: cleared ? [] : [note(1), note(2)] }));
    api.delete.mockImplementation(() => { cleared = true; return Promise.resolve({}); });
    const { result } = mount();
    await waitFor(() => expect(ids(result)).toEqual([1, 2]));

    await act(async () => { await result.current.clearAll(); });

    expect(api.delete).toHaveBeenCalledWith('/notifications');
    expect(ids(result)).toEqual([]);
    await act(async () => { await result.current.fetchNotifications(); });   // what the 30s poll does
    expect(ids(result)).toEqual([]);
  });

  it('a poll that was already in flight when Clear all was clicked cannot bring the notifications back', async () => {
    let releaseStalePoll;
    api.get
      .mockImplementationOnce(() => new Promise(res => { releaseStalePoll = () => res({ data: [note(1), note(2)] }); }))  // in flight
      .mockImplementation(() => Promise.resolve({ data: [] }));                                                           // after the clear
    api.delete.mockResolvedValue({});
    const { result } = mount();
    await waitFor(() => expect(releaseStalePoll).toBeTypeOf('function'));

    await act(async () => { await result.current.clearAll(); });
    await act(async () => { releaseStalePoll(); });                       // the old answer finally arrives

    expect(ids(result)).toEqual([]);
  });

  it('Clear on one notification deletes just that one on the server', async () => {
    let remaining = [note(1), note(2)];
    api.get.mockImplementation(() => Promise.resolve({ data: remaining }));
    api.delete.mockImplementation((url) => { remaining = remaining.filter(n => url !== `/notifications/${n.id}`); return Promise.resolve({}); });
    const { result } = mount();
    await waitFor(() => expect(ids(result)).toEqual([1, 2]));

    await act(async () => { await result.current.clearNotification(1); });

    expect(api.delete).toHaveBeenCalledWith('/notifications/1');
    expect(ids(result)).toEqual([2]);
  });

  it('tells the user, and shows the notifications again, when the server refuses to clear them', async () => {
    api.get.mockResolvedValue({ data: [note(1), note(2)] });
    api.delete.mockRejectedValue(new Error('403'));
    const { result } = mount();
    await waitFor(() => expect(ids(result)).toEqual([1, 2]));

    await act(async () => { await result.current.clearAll(); });

    expect(toast.error).toHaveBeenCalledWith('Could not clear your notifications. Please try again.');
    await waitFor(() => expect(ids(result)).toEqual([1, 2]));
  });
});
