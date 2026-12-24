import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Header from './Header';

const clearNotification = vi.fn();
const clearAll = vi.fn();
const handleNotificationClick = vi.fn();
const notifications = [
  { id: 11, title: 'Attendance flagged', message: 'Check Asha', type: 'info', read: false, time: 'Just now' },
  { id: 12, title: 'Payroll ready', message: 'August run', type: 'info', read: true, time: '1h ago' },
];

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'hr', name: 'Hema' }, logout: vi.fn() }) }));
vi.mock('../../context/NotificationContext', () => ({
  useNotifications: () => ({ notifications, unreadCount: 1, markAsRead: vi.fn(), markAllAsRead: vi.fn(), clearAll, clearNotification, handleNotificationClick }),
}));
vi.mock('../../context/SettingsContext', () => ({ useSettings: () => ({ companyName: 'Oryfolks', settings: {} }) }));

// Bug-007: "Clear" on a notification, and "Clear all notifications", both have to be there and both have to act.
describe('Header notification clearing', () => {
  const openMenu = () => {
    render(<MemoryRouter><Header onMenuClick={() => {}} /></MemoryRouter>);
    const bell = document.querySelector('button .lucide-bell')?.closest('button');
    fireEvent.click(bell);
  };

  it('has a Clear button on every notification that clears just that one and does not open it', () => {
    openMenu();

    const buttons = screen.getAllByRole('button', { name: 'Clear notification' });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]);

    expect(clearNotification).toHaveBeenCalledWith(11);
    expect(handleNotificationClick).not.toHaveBeenCalled();
  });

  it('clears everything with "Clear all notifications"', () => {
    openMenu();

    fireEvent.click(screen.getByText('Clear all notifications'));

    expect(clearAll).toHaveBeenCalled();
  });
});
