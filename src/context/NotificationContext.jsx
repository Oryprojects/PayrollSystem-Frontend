import React, { createContext, useContext, useState } from 'react';
import { toast } from 'sonner';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { resolveNavTarget, resolveHrNavTarget, resolveManagerNavTarget, resolveAdminNavTarget, fmtNotificationTime } from '../utils/notificationNav';

const NotificationContext = createContext();

export const useNotifications = () => useContext(NotificationContext);

/** The signed-in panels. Everywhere else (home, sign-in, book a demo, support) looks signed out to whoever is there. */
const PANEL_PATH = /^\/(admin|hr|manager|employee)(\/|$)/;

export const NotificationProvider = ({ children }) => {
    const [notifications, setNotifications] = useState([]);
    const { user } = useAuth();
    const navigate = useNavigate();
    // Bumped by every Clear, see fetchNotifications.
    const clearEpoch = React.useRef(0);

    // Notifications are fetched and shown only inside a panel. A browser can still hold a sign-in while a public page is open,
    // and that page looks signed out, so nothing private may appear on it (Bug-011). The refs hold the current values, for an
    // answer that arrives after the person has signed out or left the panel.
    const { pathname } = useLocation();
    const inPanel = PANEL_PATH.test(pathname);
    const inPanelRef = React.useRef(inPanel);
    const emailRef = React.useRef(user?.email);
    React.useLayoutEffect(() => { inPanelRef.current = inPanel; emailRef.current = user?.email; });
    const openPopUps = React.useRef(new Set());

    // Scoped per-account: this key used to be a single global name shared by every
    // login in the browser, so switching accounts (common in this multi-role app)
    // could leak one user's read-state onto another's notifications. Falls back to
    // a generic key only when no user is loaded yet.
    const readIdsStorageKey = `readNotificationIds:${user?.email || 'anon'}`;

    // Load read IDs from local storage to ensure persistence
    const [readNotificationIds, setReadNotificationIds] = useState(() => {
        const saved = localStorage.getItem(readIdsStorageKey);
        return saved ? new Set(JSON.parse(saved)) : new Set();
    });

    // Re-load read IDs when the logged-in account changes.
    React.useEffect(() => {
        const saved = localStorage.getItem(readIdsStorageKey);
        setReadNotificationIds(saved ? new Set(JSON.parse(saved)) : new Set());
    }, [readIdsStorageKey]);

    // Save read IDs whenever they change
    React.useEffect(() => {
        localStorage.setItem(readIdsStorageKey, JSON.stringify([...readNotificationIds]));
    }, [readNotificationIds, readIdsStorageKey]);

    // Set on every render, so a pop-up's "Open" always runs the current click handler.
    const clickRef = React.useRef(null);

    // The bell's red dot is easy to miss, so every new notification also pops up, in every panel (owner, 2026-12-15). Each
    // pops once per account in this browser: ids only grow, so the highest one already shown is all that is remembered.
    const popUpNewNotices = React.useCallback((list) => {
        // a tab nobody is looking at leaves it for the moment they come back
        if (!user || list.length === 0 || document.visibilityState === 'hidden') return;
        const key = `poppedNotificationsUpTo:${user.email || 'anon'}`;
        const shownUpTo = Number(localStorage.getItem(key)) || 0;
        const fresh = list.filter(n => !n.read && n.id > shownUpTo);
        localStorage.setItem(key, String(Math.max(shownUpTo, ...list.map(n => n.id))));
        if (fresh.length === 0) return;
        const latest = fresh.reduce((a, b) => (b.id > a.id ? b : a));
        openPopUps.current.add(`notice-${latest.id}`);
        const many = shownUpTo ? `${fresh.length} new notifications` : `You have ${fresh.length} unread notifications`;
        toast.info(fresh.length === 1 ? latest.title : many, {
            id: `notice-${latest.id}`,
            description: fresh.length === 1 ? latest.message : `Latest: ${latest.title}`,
            duration: 10000,
            action: { label: 'Open', onClick: () => clickRef.current?.(latest) },
        });
        // A ticket screen that is already open shows the new message straight away.
        if (fresh.some(n => n.type === 'ticket')) window.dispatchEvent(new CustomEvent('ticket-updated'));
    }, [user]);

    // Fetch notifications from Backend. Wrapped in useCallback (deps: user,
    // readNotificationIds) so the 30s poll below always calls a fresh closure —
    // previously a plain function re-created every render but captured once into
    // setInterval, so the poll kept reading whatever readNotificationIds was at
    // mount. If a mark-as-read PUT ever failed, the next poll merged backend data
    // (still unread there too) against that stale, id-missing Set and silently
    // flipped the optimistically-read notification back to unread (found 2026-09-08).
    const fetchNotifications = React.useCallback(async () => {
        try {
            if (!user || user.leaver) return; // not signed in, or a read-only leaver who has no notifications
            if (!inPanelRef.current) return;

            const epoch = clearEpoch.current;
            const response = await api.get('/notifications');
            // Cleared while this request was in flight: it carries the list from before the clear and must not
            // put the cleared notifications back on screen (Bug-007). The fetch after the clear shows what is left.
            if (epoch !== clearEpoch.current) return;
            // signed out, switched account or left the panel while this was on its way
            if (!inPanelRef.current || emailRef.current !== user.email) return;
            if (response.data) {
                // Merge backend data with local read state. `time` used to be left
                // unset for every real (backend-sourced) notification — only the dead
                // addNotification() helper ever populated it — so the dropdown always
                // rendered a blank timestamp. Compute it the same way the full
                // Notifications page does (found 2026-08-21).
                const mergedNotifications = response.data.map(n => ({
                    ...n,
                    read: n.read || readNotificationIds.has(n.id),
                    time: fmtNotificationTime(n.createdAt),
                }));
                setNotifications(mergedNotifications);
                popUpNewNotices(mergedNotifications);
            }
        } catch (error) {
            console.error("Failed to load notifications", error);
        }
    }, [user, readNotificationIds, popUpNewNotices]);

    React.useEffect(() => {
        if (user && inPanel) {
            fetchNotifications();
            // Poll every 30s, and at once when the person comes back to this window
            const interval = setInterval(fetchNotifications, 30000);
            window.addEventListener('focus', fetchNotifications);
            window.addEventListener('notifications-updated', fetchNotifications);
            return () => {
                clearInterval(interval);
                window.removeEventListener('focus', fetchNotifications);
                window.removeEventListener('notifications-updated', fetchNotifications);
            };
        }
    }, [user, inPanel, fetchNotifications]);

    // Signing out, or leaving for a public page, takes any pop-up still on screen with it.
    React.useEffect(() => {
        if (user && inPanel) return;
        openPopUps.current.forEach(id => toast.dismiss(id));
        openPopUps.current.clear();
    }, [user, inPanel]);

    // the next person at this browser never sees the last one's list
    React.useEffect(() => { if (!user) setNotifications([]); }, [user]);

    const unreadCount = notifications.filter(n => !n.read).length;

    const markAsRead = (id) => {
        setReadNotificationIds(prev => new Set(prev).add(id)); // Save to local storage
        setNotifications(prev => prev.map(n =>
            n.id === id ? { ...n, read: true } : n
        ));
    };

    const handleNotificationClick = async (notification) => {
        // 1. Mark as read in backend
        if (!notification.read) {
            try {
                // Optimistic update
                markAsRead(notification.id);

                await api.put(`/notifications/${notification.id}/read`);

                // Refetch to sync (ensure persistence)
                fetchNotifications();
            } catch (err) {
                console.error("Failed to mark read", err);
            }
        }

        // 2. Redirect based on Role
        if (!user || !user.role) return;

        const role = user.role.toLowerCase();

        // Trigger ticket refresh in case user is already on the ticket page
        window.dispatchEvent(new CustomEvent('ticket-updated'));
        try {
            localStorage.setItem('ofps_ticket_updated', Date.now().toString());
        } catch {
            /* ignore storage error */
        }

        if (role === 'hr') {
            // Content-sniff instead of always landing on Attendance regardless of
            // what the notification was actually about (found 2026-09-07: an HR
            // account's own "Payslip available" notification always redirected to
            // Attendance instead of Payroll Records). Same fix shape as the
            // employee branch below.
            navigate(resolveHrNavTarget(notification) || '/hr/attendance');
        } else if (role === 'manager') {
            // Content-sniff instead of always landing on Attendance regardless of
            // what the notification was actually about — same bug shape as the HR
            // branch above, just never fixed here (found 2026-09-08: a manager's
            // own "Payslip available" / "Payroll Ready for Your Approval"
            // notifications both always redirected to Attendance).
            navigate(resolveManagerNavTarget(notification) || '/manager/attendance');
        } else if (role === 'admin') {
            navigate(resolveAdminNavTarget(notification) || '/admin/approvals');
        } else {
            // Employee — content-sniff the notification (same resolver the full
            // Notifications page uses) instead of always landing on Attendance
            // regardless of what the notification was actually about (found
            // 2026-08-21: a payslip/tax notification clicked here always sent
            // the employee to Attendance). Falls back to Attendance when nothing
            // matches, preserving the prior default for the categories that were
            // never mis-routed in the first place.
            navigate(resolveNavTarget(notification) || '/employee/attendance');
        }
    };

    React.useEffect(() => { clickRef.current = handleNotificationClick; });

    const addNotification = (notification) => {
        setNotifications(prev => [
            { id: Date.now(), time: 'Just now', read: false, ...notification },
            ...prev
        ]);
    };

    const markAllAsRead = async () => {
        const unreadIds = notifications.filter(n => !n.read).map(n => n.id);

        // Optimistic update first — the UI shouldn't wait on N round-trips.
        setReadNotificationIds(prev => {
            const newSet = new Set(prev);
            unreadIds.forEach(id => newSet.add(id));
            return newSet;
        });
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));

        // Previously this only touched local state/localStorage and never told the
        // backend, so the DB's `read` column stayed false — a different browser,
        // device, or a cleared localStorage showed everything unread again. There's
        // no bulk endpoint, so persist each one individually; failures are logged,
        // not surfaced, since the optimistic UI update already happened.
        try {
            await Promise.all(unreadIds.map(id => api.put(`/notifications/${id}/read`)));
        } catch (err) {
            console.error('Failed to persist mark-all-read for some notifications', err);
        }
    };

    // Bug-007: "Clear all" only emptied local state, so the next 30s poll brought every
    // notification back. It now deletes the caller's own notifications server-side, and
    // then asks the server what is left (a notification that arrived meanwhile is real).
    // If the delete fails the list is restored from the server and the user is told, instead
    // of the notifications silently reappearing.
    const clearAll = async () => {
        clearEpoch.current += 1;
        setNotifications([]);
        try {
            await api.delete('/notifications');
        } catch (err) {
            console.error('Failed to clear notifications', err);
            toast.error('Could not clear your notifications. Please try again.');
        }
        fetchNotifications();
    };

    // Bug-007: "Clear" on a single notification, same rules as clearAll.
    const clearNotification = async (id) => {
        clearEpoch.current += 1;
        setNotifications(prev => prev.filter(n => n.id !== id));
        try {
            await api.delete(`/notifications/${id}`);
        } catch (err) {
            console.error('Failed to clear notification', err);
            toast.error('Could not clear that notification. Please try again.');
        }
        fetchNotifications();
    };

    return (
        <NotificationContext.Provider value={{
            notifications,
            unreadCount,
            handleNotificationClick,
            addNotification,
            markAsRead,
            markAllAsRead,
            clearAll,
            clearNotification,
            fetchNotifications
        }}>
            {children}
        </NotificationContext.Provider>
    );
};
