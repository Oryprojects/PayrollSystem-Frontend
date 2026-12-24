import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { getEmployeeId } from '../../services/signIn';
import { apiErrorMessage } from '../../utils/apiError';
import { useAuth } from '../../context/AuthContext';
import PasswordRuleChecklist from '../auth/PasswordRuleChecklist';
import { firstPasswordError } from '../../utils/passwordPolicy';
import TwoFactorSection from '../../components/security/TwoFactorSection';

import styles from './UserSettings.module.css';
import { StandardSaveBtn } from '../../components/common/ActionBtns';

// Mirrors the categories NotificationPreferenceController actually exposes to employees
// (backend: NotificationPreferenceController.EMPLOYEE_FACING_CATEGORIES). The rest of
// NotificationPreference.Category (PAY_RUN_COMPLETION, ATTENDANCE_SYNCED,
// ATTENDANCE_APPROVED, SYNC_FAILURE, PAYROLL_PROCESSED, DAILY_REMINDERS, GENERAL) either
// has no employee-facing trigger anywhere in the codebase or only ever notifies
// managers/admins — shipping a toggle for those was a control with no effect.
const NOTIFICATION_CATEGORIES = [
    { key: 'APPROVAL_REQUESTS',    label: 'Approval Requests & Decisions',desc: 'Profile-update approvals/rejections.' },
    { key: 'TAX_FILING_REMINDERS', label: 'Tax Filing Reminders',         desc: 'Reminders to review your tax declaration.' },
    { key: 'PAYSLIP_GENERATED',    label: 'Payslip Generated',            desc: 'When a new payslip is ready.' },
];

const UserSettings = () => {
    const { changePassword } = useAuth();

    // Real App State bindings
    const [toggles, setToggles] = useState({
        darkMode: localStorage.getItem('ofps_dark_mode') === 'true'
    });

    const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
    const [changingPw, setChangingPw] = useState(false);
    const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
    const toggleShowPw = (key) => setShowPw((prev) => ({ ...prev, [key]: !prev[key] }));

    const [notifPrefs, setNotifPrefs] = useState({}); // { CATEGORY: boolean }
    const [notifDirty, setNotifDirty] = useState({});  // only changed categories, sent on save
    const [loadingPrefs, setLoadingPrefs] = useState(true);

    const [isSaving, setIsSaving] = useState(false);

    const loadPreferences = useCallback(async () => {
        setLoadingPrefs(true);
        try {
            const { data } = await api.get('/employee/notification-preferences');
            const map = {};
            (data?.data || []).forEach((row) => { map[row.category] = row.enabled; });
            setNotifPrefs(map);
        } catch {
            setNotifPrefs({});
        } finally {
            setLoadingPrefs(false);
        }
    }, []);

    useEffect(() => { loadPreferences(); }, [loadPreferences]);

    // Apply dark mode immediately on mount/change. Both classes are needed:
    // 'dark-theme' drives the brand-matched --color-* tokens (index.css), and
    // 'dark' is what Tailwind's @custom-variant dark actually gates dark:
    // utility classes on — without it every dark:-prefixed class in the app
    // (e.g. components/ui/button.jsx) stayed dead regardless of this toggle.
    useEffect(() => {
        if (toggles.darkMode) {
            document.body.classList.add('dark-theme', 'dark');
            localStorage.setItem('ofps_dark_mode', 'true');
        } else {
            document.body.classList.remove('dark-theme', 'dark');
            localStorage.setItem('ofps_dark_mode', 'false');
        }
    }, [toggles]);

    const handleToggle = (key) => {
        setToggles(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const handleNotifToggle = (category) => {
        setNotifPrefs((prev) => {
            const next = !(prev[category] !== false); // default true when unset
            setNotifDirty((d) => ({ ...d, [category]: next }));
            return { ...prev, [category]: next };
        });
    };

    const Toggle = ({ checked, onChange }) => (
        <label className={styles.toggleSwitch}>
            <input type="checkbox" checked={checked} onChange={onChange} />
            <span className={styles.slider}></span>
        </label>
    );

    const handleSaveSettings = async () => {
        const changed = Object.entries(notifDirty);
        if (changed.length === 0) {
            toast('Nothing to save.');
            return;
        }
        setIsSaving(true);
        try {
            await api.put('/employee/notification-preferences',
                changed.map(([category, enabled]) => ({ category, enabled })));
            setNotifDirty({});
            toast.success('Notification preferences saved.');
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not save your preferences.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleChangePassword = async () => {
        if (!pw.current) { toast.error('Enter your current password'); return; }
        // Enforce the SAME policy the server does (AuthService.validatePasswordStrength)
        // and name the specific unmet rule, rather than letting the server's generic
        // rejection be the first the employee hears of it.
        const pwError = firstPasswordError(pw.next);
        if (pwError) { toast.error(pwError); return; }
        if (pw.next !== pw.confirm) { toast.error('Passwords do not match'); return; }
        setChangingPw(true);
        try {
            await changePassword(pw.current, pw.next);
            toast.success('Password changed successfully', {
                description: 'Any other browser or device signed in to your account has been signed out.',
            });
            setPw({ current: '', next: '', confirm: '' });
        } catch (e) {
            toast.error(apiErrorMessage(e, 'Failed to change password'));
        } finally {
            setChangingPw(false);
        }
    };

    // Helper to load image
    const getBase64Image = (url) => {
        return new Promise((resolve) => {
            const img = new Image();
            img.setAttribute('crossOrigin', 'anonymous');
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                const dataURL = canvas.toDataURL('image/png');
                resolve(dataURL);
            };
            img.onerror = () => resolve(null); // Fallback if image fails
            img.src = url;
        });
    };

    const [downloadingData, setDownloadingData] = useState(false);

    const handleDownloadData = async () => {
        if (downloadingData) return; // guard against rapid re-clicks firing concurrent fetches/generations
        setDownloadingData(true);
        try {
            const employeeId = getEmployeeId();
            if (!employeeId) {
                toast.error('User ID not found.');
                return;
            }

            // Dynamically import jsPDF to avoid load on initial bundle if not needed
            const jsPDF = (await import('jspdf')).default;
            const autoTable = (await import('jspdf-autotable')).default;

            // Fetch Data
            const response = await import('../../services/api').then(m => m.default.get(`/employees/profile/${employeeId}`));
            const profile = response.data;

            // Load Logo
            const logoUrl = '/company_logo_final.png'; // Assuming this exists in public folder
            const logoBase64 = await getBase64Image(logoUrl);

            // Initialize PDF
            const doc = new jsPDF();
            const pageWidth = doc.internal.pageSize.getWidth();

            // --- HEADER ---
            // Logo
            if (logoBase64) {
                doc.addImage(logoBase64, 'PNG', 14, 10, 40, 15); // x, y, w, h
            } else {
                // Fallback Text Logo
                doc.setFontSize(20);
                doc.setTextColor(41, 128, 185); // Blue
                doc.text('ORYFOLKS', 14, 20);
            }

            // Company Name & Slogan (Centered/Right)
            doc.setFontSize(22);
            doc.setTextColor(0, 51, 102); // Dark Blue
            doc.text('ORYFOLKS', pageWidth / 2, 18, { align: 'center' });

            doc.setFontSize(10);
            doc.setTextColor(100);
            doc.text('ASPIRING INTELLIGENCE', pageWidth / 2, 24, { align: 'center' });

            // Address Block
            doc.setFontSize(8); // Small font for address
            doc.setTextColor(80);

            const addressY = 32;
            doc.text('D.No 25/11/123, Savithri Nagar 3rd Street, Vedayapalem, Nellore, AP - 524004, India', pageWidth / 2, addressY, { align: 'center' });
            doc.text('Overseas location: Singapore: #1792, MBFC Tower 3, 12 Marina Blvd, Singapore - 018982', pageWidth / 2, addressY + 4, { align: 'center' });
            doc.text('Japan : Higashi Azabu K building 3F, 3-4-17 Higashi Azabu Minato-ku, Tokyo, Japan 106-0044', pageWidth / 2, addressY + 8, { align: 'center' });


            // Separator Line
            doc.setDrawColor(200);
            doc.line(10, addressY + 12, pageWidth - 10, addressY + 12);

            // Report Title
            doc.setFontSize(14);
            doc.setTextColor(0);
            doc.text('EMPLOYEE DATA REPORT', 14, addressY + 22);

            doc.setFontSize(10);
            doc.text(`Generated On: ${new Date().toLocaleString()}`, 14, addressY + 28);
            doc.text(`Employee ID: ${profile.employeeId || 'N/A'}`, 14, addressY + 33);

            let currentY = addressY + 40;

            // --- SECTIONS ---
            const sections = [
                {
                    title: 'Personal Information',
                    data: [
                        ['First Name', profile.firstName || profile.name || '-'],
                        ['Last Name', profile.lastName || '-'],
                        ['Email Address', profile.email || '-'],
                        ['Phone Number', profile.phone || '-'],
                        ['Gender', profile.gender || '-'],
                        ['Date of Birth', profile.dob || profile.dateOfBirth || '-'],
                        // QA bug found 2026-08-21: Emergency Contact read the legacy
                        // `emergencyContact` field, which no self-service edit flow ever
                        // writes (ProfilePage.jsx only writes emergencyContactName/Phone) —
                        // so this always exported stale/blank data regardless of what the
                        // employee actually has on file. Aadhaar/PAN read wrong property
                        // names entirely (`aadharNumber`/`pan` vs. the DTO's actual
                        // `aadhaarNumber`/`panNumber`), so both were always blank in every
                        // export. Fixed to the real EmployeeDTO field names (confirmed
                        // against EmployeeService.convertToDTO and ProfilePage.jsx, which
                        // already reads these correctly).
                        ['Emergency Contact', profile.emergencyContactName
                            ? `${profile.emergencyContactName}${profile.emergencyContactPhone ? ' — ' + profile.emergencyContactPhone : ''}`
                            : (profile.emergencyContactPhone || (profile.emergencyContact && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(profile.emergencyContact) ? profile.emergencyContact : '-'))],
                        ['Aadhaar Number', profile.aadhaarNumber || '-'],
                        ['PAN Number', profile.panNumber || '-']
                    ]
                },
                {
                    title: 'Professional Details',
                    data: [
                        ['Role', profile.role || '-'],
                        ['Department', profile.department || '-'],
                        ['Status', profile.status || '-'],
                        ['Join Date', profile.joinDate || '-'],
                        ['Work Location', profile.workLocation || '-'],
                        ['Reporting Manager', profile.reportingManager || '-']
                    ]
                },
                {
                    title: 'Banking Information',
                    data: [
                        ['Bank Name', profile.bankName || '-'],
                        // Same field-name bug as above — `bankAccount`/`accountNumber` don't
                        // exist on EmployeeDTO at all; the real field is `bankAccountNumber`.
                        ['Account Number', profile.bankAccountNumber || '-'],
                        ['IFSC Code', profile.ifsc || profile.ifscCode || '-'],
                        ['Salary (Gross)', `INR ${profile.salary ? profile.salary.toLocaleString() : '0.00'}`]
                    ]
                }
            ];

            // Render Tables
            sections.forEach(section => {
                autoTable(doc, {
                    startY: currentY,
                    head: [[{ content: section.title, colSpan: 2, styles: { halign: 'left', fillColor: [41, 128, 185] } }]],
                    body: section.data,
                    theme: 'grid',
                    styles: { fontSize: 10, cellPadding: 4 },
                    headStyles: { textColor: 255, fontStyle: 'bold' },
                    columnStyles: {
                        0: { cellWidth: 60, fontStyle: 'bold', textColor: 50 },
                        1: { cellWidth: 'auto' }
                    },
                    margin: { left: 14, right: 14 }
                });

                currentY = doc.lastAutoTable.finalY + 10; // Space between tables
            });

            // Footer
            const pageHeight = doc.internal.pageSize.getHeight();
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text('CONFIDENTIAL - FOR PERSONAL USE ONLY', pageWidth / 2, pageHeight - 10, { align: 'center' });

            // Save PDF
            doc.save(`OryFolks_${profile.employeeId || 'Data'}.pdf`);
            toast.success('Your data archive has been downloaded.');

            // Fire-and-forget audit trail — unlike every payslip download in this app,
            // this PII export (unmasked Aadhaar/PAN/bank account) never touched the
            // backend beyond the profile GET above, so nothing recorded that it
            // happened. Never block the download UX on this call succeeding.
            import('../../services/api').then(m => m.default.post('/employee/data-export-log')).catch(() => {});

        } catch (error) {
            console.error("Download failed", error);
            toast.error("Failed to download data. Please try again.");
        } finally {
            setDownloadingData(false);
        }
    };

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <h1 className={styles.title}>Settings</h1>
                <p className={styles.subtitle}>Manage your preferences and notifications.</p>
            </div>

            <div className={styles.contentArea}>
                <div className={styles.grid}>
                    {/* Notification Preferences */}
                    <div className={`${styles.card} ${styles.fullWidth}`}>
                        <div className={styles.sectionHeader}>
                            <span className="material-icons" style={{ color: 'var(--color-brand-amber-deep)' }}>rss_feed</span>
                            Notifications
                        </div>

                        {loadingPrefs ? (
                            <div className={styles.settingDesc}>Loading your preferences…</div>
                        ) : (
                            NOTIFICATION_CATEGORIES.map((cat) => (
                                <div className={styles.settingRow} key={cat.key}>
                                    <div className={styles.settingInfo}>
                                        <h4>{cat.label}</h4>
                                        <div className={styles.settingDesc}>{cat.desc}</div>
                                    </div>
                                    <Toggle
                                        checked={notifPrefs[cat.key] !== false}
                                        onChange={() => handleNotifToggle(cat.key)}
                                    />
                                </div>
                            ))
                        )}
                    </div>

                    {/* Change Password — its own card, was previously crammed into one
                        "Security" card together with Two-Factor Auth with no visual
                        separation beyond a row divider. */}
                    <div className={`${styles.card} ${styles.fullWidth}`}>
                        <div className={styles.sectionHeader}>
                            <span className="material-icons" style={{ color: 'var(--color-danger)' }}>lock</span>
                            Change Password
                        </div>

                        <div style={{ maxWidth: 400, display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {[
                                { label: 'Current Password', key: 'current', placeholder: '' },
                                { label: 'New Password',     key: 'next',    placeholder: 'At least 8 characters' },
                                { label: 'Confirm New Password', key: 'confirm', placeholder: '' },
                            ].map(({ label, key, placeholder }) => (
                                <div key={key}>
                                    <label htmlFor={`pw-${key}`} style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 6 }}>{label}</label>
                                    <div style={{ position: 'relative' }}>
                                        <input
                                            id={`pw-${key}`}
                                            type={showPw[key] ? 'text' : 'password'}
                                            value={pw[key]}
                                            onChange={e => setPw(f => ({ ...f, [key]: e.target.value }))}
                                            placeholder={placeholder}
                                            style={{ width: '100%', fontSize: 14, padding: '10px 40px 10px 14px', border: '1px solid var(--color-hairline)', borderRadius: 8, outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit', background: 'var(--color-surface)', color: 'var(--color-ink)' }}
                                        />
                                        <span
                                            className="material-icons"
                                            onClick={() => toggleShowPw(key)}
                                            title={showPw[key] ? 'Hide password' : 'Show password'}
                                            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: 'var(--color-ink-muted)', fontSize: 19, userSelect: 'none' }}
                                        >
                                            {showPw[key] ? 'visibility' : 'visibility_off'}
                                        </span>
                                    </div>
                                    {key === 'next' && pw.next.length > 0 && (
                                        <PasswordRuleChecklist password={pw.next} inApp />
                                    )}
                                </div>
                            ))}
                            <button
                                type="button"
                                onClick={handleChangePassword}
                                disabled={changingPw}
                                style={{ padding: '11px 24px', background: 'var(--color-danger)', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: changingPw ? 0.7 : 1, width: 'fit-content', display: 'flex', alignItems: 'center', gap: 8 }}
                            >
                                <span className="material-icons" style={{ fontSize: 16 }}>lock_reset</span>
                                {changingPw ? 'Changing...' : 'Change Password'}
                            </button>
                        </div>
                    </div>

                    {/* Two-Factor Authentication — own card, sits beside Appearance below. */}
                    <div className={styles.card}>
                        <div className={styles.sectionHeader}>
                            <span className="material-icons" style={{ color: 'var(--color-danger)' }}>security</span>
                            Two-Factor Authentication
                        </div>

                        {/* Same component the Admin / HR / Manager profile uses; the host classes keep this card looking as it always did. */}
                        <TwoFactorSection classes={{ row: styles.settingRow, info: styles.settingInfo, desc: styles.settingDesc }} />
                    </div>

                    {/* Appearance */}
                    <div className={styles.card}>
                        <div className={styles.sectionHeader}>
                            <span className="material-icons" style={{ color: '#a855f7' }}>style</span>
                            Appearance
                        </div>

                        <div className={styles.settingRow}>
                            <div className={styles.settingInfo}>
                                <h4>Dark Mode</h4>
                                <div className={styles.settingDesc}>Use dark theme across the application.</div>
                            </div>
                            <Toggle checked={toggles.darkMode} onChange={() => handleToggle('darkMode')} />
                        </div>
                    </div>

                    {/* Privacy & Data */}
                    <div className={`${styles.card} ${styles.fullWidth}`}>
                        <div className={styles.sectionHeader}>
                            <span className="material-icons" style={{ color: 'var(--color-success)' }}>fingerprint</span>
                            Privacy & Data
                        </div>

                        <div className={styles.privacyGrid}>
                            <button
                                type="button"
                                className={styles.privacyItem}
                                onClick={handleDownloadData}
                                disabled={downloadingData}
                                style={{
                                    cursor: downloadingData ? 'wait' : 'pointer', transition: 'background 0.2s',
                                    textAlign: 'left', border: 'none', font: 'inherit', width: '100%',
                                    opacity: downloadingData ? 0.7 : 1,
                                }}
                                title="Click to download your data"
                            >
                                <div className={styles.privacyTitle} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {downloadingData ? 'Preparing…' : 'Download Data'}
                                    <span className="material-icons" style={{ fontSize: '18px', color: '#0ea5e9' }}>
                                        {downloadingData ? 'autorenew' : 'download'}
                                    </span>
                                </div>
                                <div className={styles.privacyDesc}>Request a copy of your full data archive.</div>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className={styles.footer} style={{display:'flex', justifyContent:'flex-end', paddingTop:'1rem', borderTop:'1px solid var(--color-hairline)', marginTop:'2rem'}}>
                <StandardSaveBtn
                    onClick={handleSaveSettings}
                    disabled={isSaving}
                    label={isSaving ? "Saving..." : "Save Changes"}
                    icon={isSaving ? "autorenew" : "save"}
                />
            </div>
        </div >
    );
};

export default UserSettings;

