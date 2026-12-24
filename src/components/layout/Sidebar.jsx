import { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
    LayoutDashboard, Users, Wallet, PlayCircle,
    CheckSquare, BarChart2, Settings,
    Receipt, Clock, FileText, User,
    HelpCircle, ReceiptText, Route, Bell,
    CalendarDays, Repeat, TrendingUp, Layers,
    FileCheck, ShieldCheck, LifeBuoy, BadgeIndianRupee,
    ClipboardCheck,
} from 'lucide-react';
import NeuralAccent from '../ui-kit/NeuralAccent';
import { COMPENSATION_QUEUE_CHANGED } from '../../utils/compensation';

function Sidebar({ isOpen, onClose }) {
    const { user } = useAuth();
    const role = (user?.role || 'guest').toLowerCase();

    const [approvalBadge, setApprovalBadge] = useState(0);
    const [compensationBadge, setCompensationBadge] = useState(0);
    const [hrApprovalBadge, setHrApprovalBadge] = useState(0);
    const [supportTicketBadge, setSupportTicketBadge] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const fetchCount = async () => {
            try {
                if (role === 'manager') {
                    // What still waits on this login's own approval: their reports' pay, not every run in review (2026-12-08).
                    // Its own try, so a failure here never hides the ticket count below.
                    try {
                        const r = await api.get('/v1/payroll/approvals/waiting-on-me');
                        const waiting = r.data?.data || [];
                        if (!cancelled) setApprovalBadge(Array.isArray(waiting) ? waiting.length : 0);
                    } catch {
                        // badge stays as it was
                    }
                }
                if (role === 'hr') {
                    const r = await api.get('/v1/payroll/runs/awaiting-review');
                    const runs = r.data?.data || [];
                    if (!cancelled) setHrApprovalBadge(Array.isArray(runs) ? runs.length : 0);
                }

                if (role === 'admin' || role === 'hr') {
                    const ticketUrl = role === 'admin' ? '/admin/support-tickets' : '/hr/support-tickets';
                    const tr = await api.get(ticketUrl, { params: { status: 'OPEN' } });
                    const tickets = tr.data?.data || [];
                    if (!cancelled) setSupportTicketBadge(Array.isArray(tickets) ? tickets.length : 0);
                }
            } catch {
                // silently ignore — badge just stays at 0
            }
        };
        fetchCount();
        const id = setInterval(fetchCount, 30_000);
        const onTicketUpdate = () => { fetchCount(); };
        window.addEventListener('ticket-updated', onTicketUpdate);
        window.addEventListener('focus', onTicketUpdate);
        return () => {
            cancelled = true;
            clearInterval(id);
            window.removeEventListener('ticket-updated', onTicketUpdate);
            window.removeEventListener('focus', onTicketUpdate);
        };
    }, [role]);

    // HR: how many compensation requests are waiting for a decision. HR alone decides them (the Admin proposes, so it has no queue).
    useEffect(() => {
        if (role !== 'hr') return;
        let cancelled = false;
        const fetchCount = async () => {
            try {
                const r = await api.get('/hr/compensation-requests/pending-count');
                if (!cancelled) setCompensationBadge(Number(r.data?.data?.count) || 0);
            } catch {
                // silently ignore — badge just stays at 0
            }
        };
        fetchCount();
        const id = setInterval(fetchCount, 60_000);
        // The queue page announces each decision, so the badge moves when it does instead of up to a minute later.
        window.addEventListener(COMPENSATION_QUEUE_CHANGED, fetchCount);
        return () => { cancelled = true; clearInterval(id); window.removeEventListener(COMPENSATION_QUEUE_CHANGED, fetchCount); };
    }, [role]);

    const adminItems = [
        { path: '/admin',                    label: 'Dashboard',            Icon: LayoutDashboard, section: 'Overview' },
        { path: '/admin/employees',          label: 'Employees',            Icon: Users,           section: 'Management' },
        { path: '/admin/payroll',            label: 'Payroll',              Icon: Wallet },
        { path: '/admin/payroll/run',        label: 'Run Payroll',          Icon: PlayCircle },
        { path: '/admin/approvals',          label: 'Approvals',            Icon: CheckSquare },
        { path: '/admin/compensation',       label: 'Compensation',         Icon: TrendingUp },
        { path: '/admin/support-tickets',    label: 'Support Tickets',      Icon: LifeBuoy, badge: supportTicketBadge },
        { path: '/admin/taxes',              label: 'Taxes',                Icon: Receipt },
        { path: '/admin/reports',            label: 'Reports & Compliance', Icon: BarChart2,       section: 'Analytics' },
        { path: '/admin/settings',           label: 'Settings',             Icon: Settings },
    ].filter(item => !item.hidden);

    const employeeItems = [
        { path: '/employee',                 label: 'My Dashboard',    Icon: LayoutDashboard, section: 'Overview' },
        { path: '/employee/payslips',        label: 'My Payslips',     Icon: Receipt,         section: 'Payroll' },
        { path: '/employee/pay-updates', label: 'Pay Updates', Icon: TrendingUp },
        { path: '/employee/attendance',      label: 'My Attendance',   Icon: Clock },
        { path: '/employee/holidays',        label: 'Holiday Calendar',Icon: CalendarDays },
        { path: '/employee/tax-declaration', label: 'Tax Declaration', Icon: FileText },
        { path: '/employee/notifications',   label: 'Notifications',   Icon: Bell,            section: 'Account' },
        { path: '/employee/profile',         label: 'My Profile',      Icon: User },
        { path: '/employee/settings',        label: 'Settings',        Icon: Settings },
    ].filter(item => !item.hidden && !user?.leaver);
    // someone who has left has one read-only page
    if (user?.leaver) employeeItems.push({ path: '/employee', label: 'My Documents', Icon: FileText, section: 'Overview' });

    const hrItems = [
        { path: '/hr',               label: 'HR Dashboard',        Icon: LayoutDashboard, section: 'Overview' },
        { path: '/hr/employees',     label: 'Employees',           Icon: Users,           section: 'Management' },
        { path: '/hr/probation',     label: 'Probation Reviews',   Icon: ClipboardCheck },
        { path: '/hr/attendance',    label: 'Attendance',          Icon: Clock },
        { path: '/hr/approvals',     label: 'Attendance Approvals', Icon: CheckSquare, badge: hrApprovalBadge },
        { path: '/hr/tax-regime-changes', label: 'Tax Regime Changes', Icon: Repeat },
        { path: '/hr/compensation-requests', label: 'Compensation Requests', Icon: BadgeIndianRupee, badge: compensationBadge },
        // Hidden 2026-09-03 at product request — not needed right now, keep the routes/
        // pages/backend intact and re-show later by dropping `hidden: true`, not by
        // re-adding these rows from scratch.
        { path: '/hr/salary-structure-requests', label: 'Salary Structure Requests', Icon: Layers,     hidden: true },
        { path: '/hr/investment-proofs', label: 'Investment Proofs', Icon: ShieldCheck,                hidden: true },
        { path: '/hr/employee-documents', label: 'Document Verification', Icon: FileCheck,             hidden: true },
        { path: '/hr/support-tickets', label: 'Support Tickets',    Icon: LifeBuoy, badge: supportTicketBadge },
        { path: '/hr/payroll',       label: 'Payroll Records',     Icon: Wallet,          section: 'Payroll' },
        { path: '/hr/reports',       label: 'Reports & Compliance',Icon: BarChart2,       section: 'Analytics' },
    ].filter(item => !item.hidden);

    const managerItems = [
        { path: '/manager',            label: 'Dashboard',        Icon: LayoutDashboard, section: 'Overview' },
        { path: '/manager/team',       label: 'My Team',          Icon: Users,           section: 'Team' },
        { path: '/manager/attendance', label: 'Attendance',       Icon: Clock },
        { path: '/manager/approvals',  label: 'Payroll Approvals', Icon: CheckSquare,    badge: approvalBadge },
        { path: '/manager/compensation', label: 'Compensation',  Icon: BadgeIndianRupee },
        { path: '/manager/probation', label: 'Probation Reviews', Icon: ClipboardCheck },
        { path: '/manager/payroll-summary',  label: 'Payroll Summary',  Icon: BarChart2 },
        { path: '/manager/payslips',   label: 'Team Payslips',    Icon: ReceiptText },
    ];

    let menuItems = [];
    if (role === 'admin')   menuItems = adminItems;
    else if (role === 'hr') menuItems = hrItems;
    else if (role === 'manager') menuItems = managerItems;
    else menuItems = employeeItems;

    // World nameplate — each role's portal carries its world identity
    let roleLabel = 'My Workspace · Employee';
    if (role === 'admin')   roleLabel = 'Command Center · Admin';
    if (role === 'hr')      roleLabel = 'People First · HR';
    if (role === 'manager') roleLabel = 'Operations Deck · Manager';

    const endRoutes = ['/admin', '/employee', '/hr', '/manager', '/admin/payroll'];

    const navItemBase =
        'flex items-center gap-2.5 px-3 py-2 rounded-[10px] cursor-pointer ' +
        'text-[12px] font-medium transition-all duration-150 mb-0.5 border';
    const navItemIdle   = 'text-white/55 border-transparent hover:bg-white/[0.06] hover:text-white/85';
    const navItemActive = 'bg-[var(--color-sidebar-active-bg)] text-white border-y-transparent border-r-transparent border-l-[3px] border-l-[var(--color-sidebar-active-bd)]';

    return (
        <>
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/30 z-40 lg:hidden"
                    onClick={onClose}
                />
            )}
            <aside className={[
                'w-[220px] bg-[var(--color-sidebar)] flex flex-col h-screen flex-shrink-0 relative overflow-hidden',
                'max-lg:fixed max-lg:top-0 max-lg:left-0 max-lg:z-50',
                'max-lg:transition-transform max-lg:duration-200',
                isOpen ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full',
            ].join(' ')}>

                {/* Brand — website logo (neural-heads favicon) + wordmark */}
                <div className="px-4 py-[16px] border-b border-white/[0.06] flex flex-col gap-2 flex-shrink-0 relative">
                    <NeuralAccent opacity={0.14} stroke="var(--color-primary)" dot="var(--color-brand-amber)" />
                    <div className="relative flex items-center gap-2.5">
                        <span className="flex items-center justify-center w-9 h-9 rounded-[10px] bg-white shadow-sm flex-shrink-0">
                            <img src="/favicon-96.png" alt="Ory Folks" className="w-7 h-7 object-contain" />
                        </span>
                        <span
                            className="text-white font-semibold text-[15px] tracking-[0.01em]"
                            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                            Ory Folks
                        </span>
                    </div>
                    <div className="text-[10px] text-white/40 font-medium relative tracking-[0.06em] uppercase">{roleLabel}</div>
                    {/* World signature — each role's gradient hairline */}
                    <div
                        className="absolute bottom-0 left-0 right-0 h-[2px]"
                        style={{ background: 'var(--gradient-brand)' }}
                    />
                </div>

                {/* Nav */}
                <nav className="flex-1 px-2 py-3 overflow-y-auto">
                    {menuItems.map((item) => (
                        <div key={item.path}>
                            {item.section && (
                                <div className="px-3 pt-4 pb-1 text-[10px] font-medium text-white/45 uppercase tracking-[0.8px]">
                                    {item.section}
                                </div>
                            )}
                            <NavLink
                                to={item.path}
                                className={({ isActive }) =>
                                    `${navItemBase} ${isActive ? navItemActive : navItemIdle}`
                                }
                                onClick={onClose}
                                end={endRoutes.includes(item.path)}
                                title={item.label}
                            >
                                {({ isActive }) => (
                                    <>
                                        <span className={`w-[18px] flex-shrink-0 flex justify-center ${isActive ? 'text-[#3AA0E8]' : ''}`}>
                                            <item.Icon size={15} />
                                        </span>
                                        {item.label}
                                        {item.badge > 0 && (
                                            <span className="ml-auto text-[9px] font-medium px-1.5 py-0.5 rounded-[6px] bg-rose-500/20 text-rose-300 border border-rose-500/25">
                                                {item.badge > 9 ? '9+' : item.badge}
                                            </span>
                                        )}
                                    </>
                                )}
                            </NavLink>
                        </div>
                    ))}
                </nav>

                {/* Footer */}
                <div className="p-3 border-t border-white/[0.05] flex-shrink-0">
                    {role === 'employee' && !user?.leaver && (
                        <NavLink
                            to="/employee/help"
                            className={({ isActive }) =>
                                `${navItemBase} ${isActive ? navItemActive : navItemIdle} mb-2`
                            }
                            onClick={onClose}
                        >
                            <span className="w-[18px] flex-shrink-0 flex justify-center">
                                <HelpCircle size={15} />
                            </span>
                            Help &amp; Support
                        </NavLink>
                    )}
                    {/* No fake status chips here — the old "HRMS Sync Active" pill
                        claimed a sync state that nothing measured. Real provider
                        health belongs on the attendance/sync screens, from the API. */}
                </div>
            </aside>
        </>
    );
}

export default Sidebar;
