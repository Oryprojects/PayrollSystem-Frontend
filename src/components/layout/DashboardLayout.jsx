import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import AIChatWidget from '../ai/AIChatWidget';
import { useAuth } from '../../context/AuthContext';
import styles from './DashboardLayout.module.css';

const WORLD_ROLES = ['admin', 'hr', 'manager', 'employee'];

const DashboardLayout = () => {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const { user } = useAuth();

    // The Four Worlds: scope every theme token to the logged-in user's role.
    // Set on <html> so portaled UI (modals, toasts, popovers) inherits the
    // world too — not just the layout subtree.
    const role = (user?.role || '').toLowerCase();
    useEffect(() => {
        if (WORLD_ROLES.includes(role)) {
            document.documentElement.dataset.role = role;
        } else {
            delete document.documentElement.dataset.role;
        }
        return () => { delete document.documentElement.dataset.role; };
    }, [role]);

    const toggleMobileMenu = () => setMobileMenuOpen(!mobileMenuOpen);
    const closeMobileMenu = () => setMobileMenuOpen(false);

    // Full-bleed routes manage their own padding AND contain sticky headers.
    // The scroller's padding must be REMOVED for them (not negative-margined
    // away): a sticky element can never rest above the scrollport's padding
    // edge, so any padding here reappears as a gap under the top bar. The
    // payroll wizard has the same sticky-stepper-bar shape as Settings and hit
    // the identical gap (QA: "gap btw the payroll path and top of the screen").
    const { pathname } = useLocation();
    const fullBleed = pathname.startsWith('/admin/settings') || pathname.startsWith('/admin/payroll/run')
        || pathname === '/hr/attendance' || pathname === '/hr/attendance/';

    return (
        <div className={styles.layoutContainer}>
            <Sidebar isOpen={mobileMenuOpen} onClose={closeMobileMenu} />
            <div className={styles.mainWrapper}>
                <Header onMenuClick={toggleMobileMenu} />
                <main className={`${styles.mainContent} ${fullBleed ? styles.mainContentFullBleed : ''}`}>
                    <Outlet />
                </main>
                {/* OFPS Assistant — on every employee page (endpoint is EMPLOYEE-gated) */}
                {role === 'employee' && !user?.leaver && <AIChatWidget />}
            </div>
        </div>
    );
};

export default DashboardLayout;
