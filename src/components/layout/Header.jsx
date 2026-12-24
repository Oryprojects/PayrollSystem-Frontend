import React, { useState, useRef, useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useSettings } from '../../context/SettingsContext';
import styles from './Header.module.css';
import { breadcrumbFor } from './routeTitles';
// TaskInspectionModal ("Inspect Tasks" bell-dropdown icon) removed 2026-09-08 —
// no UI anywhere in the app can ever create a Task, so the modal it opened
// could only ever show "No active tasks found." Worse, it treated every
// notification's relatedEntityId as an employeeId regardless of what that
// notification actually was (e.g. a payroll-run UUID for a "Payroll Ready for
// Your Approval" notification), so the lookup was nonsensical even in
// principle. The backend Task CRUD (TaskController/Task/TaskRepository) is
// left in place — it's a real, RBAC-scoped API, not broken itself — only this
// dead frontend entry point into it is gone.
import { Search, Bell, ChevronDown } from 'lucide-react';

function Header({ onMenuClick }) {
    const { user, logout } = useAuth();
    const { notifications, unreadCount, markAllAsRead, clearAll, clearNotification, handleNotificationClick } = useNotifications();
    const { companyName } = useSettings();

    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [showNotifMenu, setShowNotifMenu] = useState(false);

    // Search state
    const [searchTerm, setSearchTerm] = useState('');
    const [showSearchResults, setShowSearchResults] = useState(false);

    const profileRef = useRef(null);
    const notifRef = useRef(null);
    const searchRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();

    // Role-based page index
    const allPages = {
        admin: [
            { name: 'Dashboard', icon: 'dashboard', path: '/admin', panel: 'Admin' },
            { name: 'Employees', icon: 'groups', path: '/admin/employees', panel: 'Admin' },
            { name: 'Payroll', icon: 'payments', path: '/admin/payroll', panel: 'Admin' },
            { name: 'Run Payroll', icon: 'play_circle', path: '/admin/payroll/run', panel: 'Admin' },
            { name: 'Approvals', icon: 'check_circle', path: '/admin/approvals', panel: 'Admin' },
            { name: 'Reports', icon: 'bar_chart', path: '/admin/reports', panel: 'Admin' },
            { name: 'Settings', icon: 'settings', path: '/admin/settings', panel: 'Admin' },
            { name: 'Employee Whitelist', icon: 'playlist_add_check', path: '/admin/employee-whitelist', panel: 'Admin' },
            { name: 'Taxes', icon: 'receipt', path: '/admin/taxes', panel: 'Admin' },
        ],
        hr: [
            { name: 'HR Dashboard', icon: 'dashboard', path: '/hr', panel: 'HR' },
            { name: 'Employees', icon: 'groups', path: '/hr/employees', panel: 'HR' },
            { name: 'Attendance', icon: 'schedule', path: '/hr/attendance', panel: 'HR' },
            { name: 'Attendance Approvals', icon: 'fact_check', path: '/hr/approvals', panel: 'HR' },
            { name: 'Payroll', icon: 'payments', path: '/hr/payroll', panel: 'HR' },
            { name: 'Reports', icon: 'bar_chart', path: '/hr/reports', panel: 'HR' },
        ],
        manager: [
            { name: 'Manager Dashboard', icon: 'dashboard', path: '/manager', panel: 'Manager' },
            { name: 'My Team', icon: 'people', path: '/manager/team', panel: 'Manager' },
            { name: 'Team Attendance', icon: 'schedule', path: '/manager/attendance', panel: 'Manager' },
            { name: 'Payroll Approvals', icon: 'check_circle', path: '/manager/approvals', panel: 'Manager' },
            { name: 'Team Payslips', icon: 'receipt_long', path: '/manager/payslips', panel: 'Manager' },
        ],
        employee: [
            { name: 'My Dashboard', icon: 'dashboard', path: '/employee', panel: 'Employee' },
            { name: 'My Payslips', icon: 'receipt_long', path: '/employee/payslips', panel: 'Employee' },
            { name: 'My Attendance', icon: 'schedule', path: '/employee/attendance', panel: 'Employee' },
            { name: 'Tax Declaration', icon: 'receipt', path: '/employee/tax-declaration', panel: 'Employee' },
            { name: 'Notifications', icon: 'notifications', path: '/employee/notifications', panel: 'Employee' },
            { name: 'My Profile', icon: 'person', path: '/employee/profile', panel: 'Employee' },
            { name: 'Settings', icon: 'settings', path: '/employee/settings', panel: 'Employee' },
            { name: 'Help & Support', icon: 'help', path: '/employee/help', panel: 'Employee' },
        ]
    };

    const role = user?.role || 'employee';
    const pages = allPages[role] || [];
    const searchResults = searchTerm.trim().length > 0
        ? pages.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()))
        : [];

    const handleSearchSelect = (page) => {
        navigate(page.path);
        setSearchTerm('');
        setShowSearchResults(false);
    };

    const handleSearchKeyDown = (e) => {
        if (e.key === 'Escape') {
            setShowSearchResults(false);
            setSearchTerm('');
        }
    };

    const HighlightMatch = ({ text, query }) => {
        if (!query) return <>{text}</>;
        const parts = text.split(new RegExp(`(${query})`, 'gi'));
        return (
            <span>
                {parts.map((part, i) =>
                    part.toLowerCase() === query.toLowerCase()
                        ? <strong key={i} style={{ color: '#3b82f6', fontWeight: 700 }}>{part}</strong>
                        : <span key={i}>{part}</span>
                )}
            </span>
        );
    };

    // Close dropdowns when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (profileRef.current && !profileRef.current.contains(event.target)) {
                setShowProfileMenu(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setShowNotifMenu(false);
            }
            if (searchRef.current && !searchRef.current.contains(event.target)) {
                setShowSearchResults(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = () => {
        logout();
        setShowProfileMenu(false);
        navigate('/auth');
    };

    const toggleNotif = () => {
        setShowNotifMenu(!showNotifMenu);
        setShowProfileMenu(false);
    };

    const toggleProfile = () => {
        setShowProfileMenu(!showProfileMenu);
        setShowNotifMenu(false);
    };

    const crumbs = breadcrumbFor(location.pathname);   // [{label, path}] - parents link back, the last is the current page

    const getIconForType = (type) => {
        switch (type) {
            case 'success': return { icon: 'check_circle', color: '#10b981', bg: '#d1fae5' };
            case 'warning': return { icon: 'warning', color: '#f59e0b', bg: '#fef3c7' };
            case 'error': return { icon: 'error', color: '#ef4444', bg: '#fee2e2' };
            default: return { icon: 'info', color: '#3b82f6', bg: '#dbeafe' };
        }
    };

    const roleDisplay = user?.role === 'admin' ? 'Administrator'
        : user?.role === 'hr' ? 'HR'
        : user?.role === 'manager' ? 'Manager'
        : 'Employee';

    // relative z-[45]: the top bar forms a stacking context ABOVE every page's
    // sticky header (Settings uses z:40) so profile/notification dropdowns are
    // never covered — while staying BELOW the mobile sidebar drawer (z:50).
    return (
        <header className="relative z-[45] h-[52px] bg-[var(--color-surface)] border-b border-[var(--color-hairline)] flex items-center px-5 gap-3 flex-shrink-0">

            {/* Left: hamburger (mobile) + breadcrumb */}
            <div className="flex items-center gap-3">
                <button
                    className="w-8 h-8 rounded-[7px] flex items-center justify-center hover:bg-[var(--color-surface-sunken)] transition-colors lg:hidden"
                    onClick={onMenuClick}
                    aria-label="Toggle navigation menu"
                >
                    <span className="material-icons text-[var(--color-ink-muted)]" style={{ fontSize: '18px' }}>menu</span>
                </button>
                <div className="flex items-center text-[12px]">
                    <span className="text-[var(--color-ink-muted)] font-normal">{companyName}</span>
                    <span className="text-[var(--color-ink-muted)] mx-1.5">/</span>
                    {crumbs.map((c, i) => {
                        const last = i === crumbs.length - 1;
                        return (
                            <React.Fragment key={c.path}>
                                {last
                                    ? <span aria-current="page" className="text-[var(--color-primary)] font-medium">{c.label}</span>
                                    : <>
                                        <Link to={c.path} className="text-[var(--color-ink-muted)] font-normal hover:text-[var(--color-primary)]">{c.label}</Link>
                                        <span className="text-[var(--color-ink-muted)] mx-1.5">/</span>
                                    </>}
                            </React.Fragment>
                        );
                    })}
                </div>
            </div>

            {/* Right side */}
            <div className="ml-auto flex items-center gap-2">

                {/* Smart Navigation Search */}
                <div ref={searchRef} className="relative" style={user?.leaver ? { display: 'none' } : undefined}>
                    <div className={`flex items-center gap-1.5 bg-[var(--color-surface-sunken)] border border-[var(--color-hairline)] rounded-[7px] px-3 py-1.5 cursor-text transition-colors ${showSearchResults ? 'bg-[var(--color-surface)]' : ''}`}>
                        <Search size={12} className="text-[var(--color-ink-muted)] flex-shrink-0" />
                        <input
                            type="text"
                            placeholder={`Search pages...`}
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setShowSearchResults(true);
                            }}
                            onFocus={() => setShowSearchResults(true)}
                            onKeyDown={handleSearchKeyDown}
                            className="bg-transparent text-[11px] text-[var(--color-ink-muted)] placeholder:text-[var(--color-ink-muted)] outline-none w-32"
                        />
                        {searchTerm && (
                            <span
                                className="material-icons cursor-pointer text-[var(--color-ink-muted)]"
                                style={{ fontSize: '14px' }}
                                onClick={() => { setSearchTerm(''); setShowSearchResults(false); }}
                            >close</span>
                        )}
                    </div>

                    {/* Search Dropdown — unchanged */}
                    {showSearchResults && searchTerm.trim().length > 0 && (
                        <div style={{
                            position: 'absolute',
                            top: 'calc(100% + 8px)',
                            left: 0,
                            right: 0,
                            minWidth: '280px',
                            background: '#fff',
                            borderRadius: '12px',
                            boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                            border: '1px solid #e2e8f0',
                            zIndex: 9999,
                            overflow: 'hidden'
                        }}>
                            {searchResults.length === 0 ? (
                                <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
                                    <span className="material-icons" style={{ fontSize: '28px', marginBottom: '8px', display: 'block' }}>search_off</span>
                                    <p style={{ fontSize: '0.875rem' }}>No pages found for "<strong>{searchTerm}</strong>"</p>
                                </div>
                            ) : (
                                <>
                                    <div style={{ padding: '8px 12px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #f1f5f9' }}>
                                        {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
                                    </div>
                                    {searchResults.map((page) => (
                                        <div
                                            key={page.path}
                                            onClick={() => handleSearchSelect(page)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '12px',
                                                padding: '12px 16px',
                                                cursor: 'pointer',
                                                transition: 'background 0.15s',
                                                borderBottom: '1px solid #f8fafc'
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                        >
                                            <div style={{
                                                width: '36px', height: '36px',
                                                borderRadius: '10px',
                                                background: '#eff6ff',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                flexShrink: 0
                                            }}>
                                                <span className="material-icons" style={{ fontSize: '18px', color: '#3b82f6' }}>{page.icon}</span>
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.9rem' }}>
                                                    <HighlightMatch text={page.name} query={searchTerm} />
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{page.panel} Panel · {page.path}</div>
                                            </div>
                                            <span className="material-icons" style={{ fontSize: '16px', color: '#cbd5e1' }}>arrow_forward</span>
                                        </div>
                                    ))}
                                    <div style={{ padding: '8px 12px', fontSize: '0.72rem', color: '#cbd5e1', textAlign: 'center' }}>
                                        Press <kbd style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>Esc</kbd> to close
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Notification Bell */}
                <div className="relative" ref={notifRef} style={user?.leaver ? { display: 'none' } : undefined}>
                    <button
                        className="w-8 h-8 rounded-[7px] bg-[var(--color-surface-sunken)] border border-[var(--color-hairline)] flex items-center justify-center cursor-pointer hover:bg-[var(--color-surface-sunken)] transition-colors relative"
                        onClick={toggleNotif}
                        aria-label="View notifications"
                    >
                        <Bell size={14} className="text-[var(--color-ink-muted)]" />
                        {unreadCount > 0 && (
                            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500 border-[1.5px] border-white" />
                        )}
                    </button>

                    {/* Notification Dropdown — unchanged */}
                    {showNotifMenu && (
                        <div className={styles.dropdown}>
                            <div className={styles.dropdownTitle}>
                                <span>Notifications ({unreadCount})</span>
                                {notifications.length > 0 && (
                                    <button className={styles.clearBtn} onClick={markAllAsRead}>
                                        Mark all read
                                    </button>
                                )}
                            </div>
                            <div className={styles.dropdownContent}>
                                {notifications.length === 0 ? (
                                    <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
                                        <span className="material-icons" style={{ fontSize: '32px', marginBottom: '8px' }}>notifications_off</span>
                                        <p>No notifications</p>
                                    </div>
                                ) : (
                                    notifications.map(notif => {
                                        const style = getIconForType(notif.type);
                                        const isEmergency = notif.title.includes('EMERGENCY') || notif.type === 'warning';
                                        const itemStyle = isEmergency ? {
                                            borderLeft: '4px solid #ef4444',
                                            backgroundColor: '#fff1f2'
                                        } : {};
                                        return (
                                            <div
                                                key={notif.id}
                                                className={`${styles.notificationItem} ${!notif.read ? styles.unread : ''}`}
                                                style={{ ...itemStyle, cursor: 'pointer' }}
                                                onClick={() => {
                                                    // Previously had no handler at all — clicking a notification
                                                    // did nothing (it never marked as read, never navigated).
                                                    handleNotificationClick(notif);
                                                    setShowNotifMenu(false);
                                                }}
                                            >
                                                <div className={styles.notifIcon} style={{ background: isEmergency ? '#fee2e2' : style.bg, color: isEmergency ? '#dc2626' : style.color }}>
                                                    <span className="material-icons" style={{ fontSize: '18px' }}>
                                                        {isEmergency ? 'priority_high' : style.icon}
                                                    </span>
                                                </div>
                                                <div className={styles.notifContent} style={{ flex: 1 }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                                        <h4 style={{ color: isEmergency ? '#b91c1c' : 'inherit' }}>{notif.title}</h4>
                                                        {/* Bug-007: clear this one notification (the click must not also open it) */}
                                                        <button
                                                            type="button"
                                                            aria-label="Clear notification"
                                                            title="Clear"
                                                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0, marginLeft: 8, lineHeight: 1 }}
                                                            onClick={(e) => { e.stopPropagation(); clearNotification(notif.id); }}
                                                        >
                                                            <span className="material-icons" style={{ fontSize: '16px' }}>close</span>
                                                        </button>
                                                    </div>
                                                    <p>{notif.message}</p>
                                                    <span className={styles.notifTime}>{notif.time}</span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                            {notifications.length > 0 && (
                                <div style={{ padding: '8px', borderTop: '1px solid #f1f5f9', textAlign: 'center' }}>
                                    <button
                                        style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '13px', cursor: 'pointer' }}
                                        onClick={clearAll}
                                    >
                                        Clear all notifications
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* User Chip */}
                <div className="relative" ref={profileRef}>
                    <div
                        className={`flex items-center gap-2 px-2.5 py-1.5 bg-[var(--color-surface-sunken)] border border-[var(--color-hairline)] rounded-[7px] cursor-pointer hover:bg-[var(--color-surface-sunken)] transition-colors ${showProfileMenu ? 'bg-[var(--color-surface-sunken)]' : ''}`}
                        onClick={toggleProfile}
                        role="button"
                        aria-label="User profile menu"
                        tabIndex={0}
                    >
                        <div className="w-6 h-6 rounded-[6px] bg-[var(--color-primary)] flex items-center justify-center flex-shrink-0">
                            <span className="text-[10px] font-medium text-white">{user?.name?.charAt(0) || 'U'}</span>
                        </div>
                        <div>
                            <div className="text-[12px] font-medium text-[var(--color-ink)] leading-none">{user?.name || 'User'}</div>
                            <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">{roleDisplay}</div>
                        </div>
                        <ChevronDown
                            size={12}
                            className={`text-[var(--color-ink-muted)] ml-0.5 transition-transform duration-200 ${showProfileMenu ? 'rotate-180' : ''}`}
                        />
                    </div>

                    {/* Profile Dropdown — unchanged */}
                    {showProfileMenu && (
                        <div className={`${styles.dropdown} ${styles.profileDropdown}`}>
                            <div style={{ padding: '16px', borderBottom: '1px solid #f1f5f9', marginBottom: '8px' }}>
                                <div style={{ fontWeight: '600', color: '#1e293b' }}>{user?.name}</div>
                                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{user?.email || 'user@oryfolks.com'}</div>
                            </div>

                            <Link
                                to={
                                    user?.role === 'admin' ? '/admin/profile' :
                                        user?.role === 'hr' ? '/hr/profile' :
                                            user?.role === 'manager' ? '/manager/profile' :
                                                '/employee/profile'
                                }
                                className={styles.profileItem}
                                onClick={() => setShowProfileMenu(false)}
                            >
                                <span className="material-icons">person</span>
                                My Profile
                            </Link>
                            {/* Company-wide Settings is Admin-only (RBAC decision 2026-07-22).
                                HR/Manager already get profile + password change via "My Profile"
                                above — a second link to the same page would just be a duplicate. */}
                            {(user?.role === 'admin' || user?.role === 'employee') && (
                                <Link
                                    to={user?.role === 'admin' ? '/admin/settings' : '/employee/settings'}
                                    className={styles.profileItem}
                                    onClick={() => setShowProfileMenu(false)}
                                >
                                    <span className="material-icons">settings</span>
                                    Account Settings
                                </Link>
                            )}
                            <div style={{ height: '1px', background: '#f1f5f9', margin: '4px 0' }}></div>
                            <button className={`${styles.profileItem} ${styles.logout}`} onClick={handleLogout}>
                                <span className="material-icons">logout</span>
                                Logout
                            </button>
                        </div>
                    )}
                </div>
            </div>

        </header>
    );
}

export default Header;
