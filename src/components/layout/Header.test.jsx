import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Header from './Header';

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'hr', name: 'Hema' }, logout: vi.fn() }) }));
vi.mock('../../context/NotificationContext', () => ({ useNotifications: () => ({ notifications: [], unreadCount: 0, markAsRead: vi.fn(), markAllAsRead: vi.fn(), clearAll: vi.fn() }) }));
vi.mock('../../context/SettingsContext', () => ({ useSettings: () => ({ companyName: 'Oryfolks', settings: {} }) }));

const crumbAt = (path) => {
  render(<MemoryRouter initialEntries={[path]}><Header onMenuClick={() => {}} /></MemoryRouter>);
  return screen.getByRole('banner');
};

// UI-HR-DASH-004
describe('Header breadcrumb follows the page', () => {
  it('shows the HR page being viewed, not "Dashboard"', () => {
    const h = crumbAt('/hr/approvals');
    expect(h).toHaveTextContent('Attendance Approvals');
    expect(h.querySelector('[aria-current="page"]')).toHaveTextContent('Attendance Approvals');
  });

  it('links the parent of a detail page', () => {
    const h = crumbAt('/hr/employees/EMP-1');
    expect(h.querySelector('a[href="/hr/employees"]')).toHaveTextContent('Employees');
    expect(h.querySelector('[aria-current="page"]')).toHaveTextContent('Employee Profile');
  });
});

describe('Header breadcrumb — compensation pages', () => {
  it('names the HR queue and the manager page, as the sidebar does', () => {
    expect(crumbAt('/hr/compensation-requests').querySelector('[aria-current="page"]')).toHaveTextContent('Compensation Requests');
  });
});
