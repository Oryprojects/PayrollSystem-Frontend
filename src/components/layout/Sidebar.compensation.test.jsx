import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from './Sidebar';
import api from '../../services/api';
import { announceCompensationQueueChange } from '../../utils/compensation';

let mockRole = 'hr';
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: mockRole, name: 'Test' } }) }));
vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

const show = () => render(<MemoryRouter><Sidebar isOpen={false} onClose={() => {}} /></MemoryRouter>);

// The sidebar polls other badges too (attendance approvals, support tickets), so count only this badge's own endpoint.
const compensationCalls = () => api.get.mock.calls.filter(([url]) => url === '/hr/compensation-requests/pending-count').length;

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: { data: { count: 0 } } });
});

describe('Sidebar — HR compensation badge', () => {
  it('shows how many requests are waiting for a decision', async () => {
    mockRole = 'hr';
    api.get.mockResolvedValue({ data: { data: { count: 3 } } });
    show();

    const link = screen.getByRole('link', { name: /Compensation Requests/ });
    expect(link).toHaveAttribute('href', '/hr/compensation-requests');
    await waitFor(() => expect(link).toHaveTextContent('3'));
    expect(api.get).toHaveBeenCalledWith('/hr/compensation-requests/pending-count');
  });

  it('re-reads the count at once when the queue page announces a decision, instead of waiting for the next minute', async () => {
    mockRole = 'hr';
    api.get.mockResolvedValue({ data: { data: { count: 7 } } });
    show();
    const link = screen.getByRole('link', { name: /Compensation Requests/ });
    await waitFor(() => expect(link).toHaveTextContent('7'));

    api.get.mockResolvedValue({ data: { data: { count: 3 } } });
    announceCompensationQueueChange();

    await waitFor(() => expect(link).toHaveTextContent('3'));
  });

  it('ignores the announcement once the sidebar is gone, and for roles that have no such badge', async () => {
    mockRole = 'hr';
    const { unmount } = show();
    await waitFor(() => expect(compensationCalls()).toBe(1));
    unmount();

    announceCompensationQueueChange();
    await new Promise((r) => setTimeout(r, 20));
    expect(compensationCalls()).toBe(1);

    mockRole = 'manager';
    api.get.mockClear();
    show();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));   // the manager's own approvals count, nothing more
    announceCompensationQueueChange();
    await new Promise((r) => setTimeout(r, 20));
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).not.toHaveBeenCalledWith('/hr/compensation-requests/pending-count');
  });

  it('shows 9+ rather than a wide number', async () => {
    mockRole = 'hr';
    api.get.mockResolvedValue({ data: { data: { count: 14 } } });
    show();
    await waitFor(() => expect(screen.getByRole('link', { name: /Compensation Requests/ })).toHaveTextContent('9+'));
  });

  it('shows no badge when nothing is waiting, or when the count cannot be read', async () => {
    mockRole = 'hr';
    api.get.mockRejectedValue(new Error('offline'));
    show();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Compensation Requests' })).toBeInTheDocument();
  });
});

describe('Sidebar — Admin compensation links', () => {
  it('an Admin gets Compensation, to propose, but no decision queue: HR alone decides, so the Admin never asks for the count', async () => {
    mockRole = 'admin';
    api.get.mockResolvedValue({ data: { data: { count: 4 } } });
    show();

    expect(screen.getByRole('link', { name: 'Compensation' })).toHaveAttribute('href', '/admin/compensation');
    expect(screen.queryByRole('link', { name: /Compensation Requests/ })).not.toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(api.get).not.toHaveBeenCalledWith('/hr/compensation-requests/pending-count');
  });
});

describe('Sidebar — who gets which Compensation link', () => {
  it('a manager gets Compensation (not the HR queue) and never asks for the HR count', async () => {
    mockRole = 'manager';
    show();
    expect(screen.getByRole('link', { name: 'Compensation' })).toHaveAttribute('href', '/manager/compensation');
    expect(screen.queryByRole('link', { name: /Compensation Requests/ })).not.toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/v1/payroll/approvals/waiting-on-me'));
    expect(api.get).not.toHaveBeenCalledWith('/hr/compensation-requests/pending-count');
  });

  it('an employee gets neither, and asks for nothing', () => {
    mockRole = 'employee';
    show();
    expect(screen.queryByRole('link', { name: /Compensation/ })).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  // Owner, 2026-12-15: the manager fills in the probation form, HR decides; the Admin and employees have no such page
  it('a manager and HR get Probation Reviews, each on their own route; the Admin and employees do not', () => {
    mockRole = 'manager';
    const { unmount } = show();
    expect(screen.getByRole('link', { name: 'Probation Reviews' })).toHaveAttribute('href', '/manager/probation');
    unmount();

    mockRole = 'hr';
    const hr = show();
    expect(screen.getByRole('link', { name: 'Probation Reviews' })).toHaveAttribute('href', '/hr/probation');
    hr.unmount();

    for (const role of ['admin', 'employee']) {
      mockRole = role;
      const view = show();
      expect(screen.queryByRole('link', { name: 'Probation Reviews' })).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('HR does not get the manager\'s link', () => {
    mockRole = 'hr';
    show();
    expect(screen.queryByRole('link', { name: 'Compensation' })).not.toBeInTheDocument();
  });
});
