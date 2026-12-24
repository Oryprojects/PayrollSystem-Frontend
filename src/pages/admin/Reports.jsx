import React, { useState } from 'react';
import { motion as Motion } from 'framer-motion';
import { toast } from 'sonner';
import {
    FileSpreadsheet, Table2, Users, CalendarDays, Landmark, ReceiptText, Gavel,
    Download, Wallet, ShieldCheck,
} from 'lucide-react';
import api from '../../services/api';
import { C, fonts } from '../../components/ui-kit';

const DISP = fonts.display;

// ── Months & Years ────────────────────────────────────────────────────────────
const MONTHS = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December'
];
const currentYear = new Date().getFullYear();
const currentMonthIdx = new Date().getMonth(); // 0-indexed; reports for future months can't exist yet
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - i);

const LABEL = { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.faint };
const VALUE = { fontFamily: DISP, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' };

const selectSx = {
    flex: 1, padding: '8px 10px', borderRadius: 10, border: `1px solid ${C.border}`,
    background: C.white, color: C.text, fontSize: '0.84rem', fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit', outline: 'none',
};

// ── Report Card ───────────────────────────────────────────────────────────────
const ReportCard = ({ Icon, title, description, color, endpoint, needsMonth, needsYear, isNumericMonth }) => {
    const defaultMonth = MONTHS[new Date().getMonth()];
    const defaultYear  = currentYear;

    const [month, setMonth]     = useState(defaultMonth);
    const [year, setYear]       = useState(defaultYear);
    const [loading, setLoading] = useState(false);

    // Reports can't exist for months that haven't happened yet — once the
    // current year is selected, cap the month list at the current month.
    const visibleMonths = year === currentYear ? MONTHS.slice(0, currentMonthIdx + 1) : MONTHS;

    const handleYearChange = (newYear) => {
        setYear(newYear);
        if (newYear === currentYear && MONTHS.indexOf(month) > currentMonthIdx) {
            setMonth(MONTHS[currentMonthIdx]);
        }
    };

    const handleDownload = async () => {
        setLoading(true);
        try {
            const params = {};
            if (needsMonth) params.month = isNumericMonth ? (MONTHS.indexOf(month) + 1) : month;
            if (needsYear)  params.year  = year;

            const response = await api.get(`/admin/reports/${endpoint}`, {
                params,
                responseType: 'blob',
            });

            // Extract filename from header or build default
            const disposition = response.headers['content-disposition'];
            let filename = `${title.replace(/\s+/g, '_')}.xlsx`;
            if (disposition) {
                const match = disposition.match(/filename="?([^"]+)"?/);
                if (match) filename = match[1];
            }

            const url  = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href  = url;
            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            toast.success(`${title} downloaded successfully!`);
        } catch (err) {
            // If backend returned JSON error via blob, parse it
            let msg = 'Download failed. Please try again.';
            try {
                const text = await err.response?.data?.text?.();
                if (text) {
                    const parsed = JSON.parse(text);
                    msg = parsed.message || parsed.error || msg;
                }
            } catch { /* popup already closed */ }
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Motion.div whileHover={{ y: -4, boxShadow: '0 22px 50px -16px rgba(27,111,194,0.22)' }}
            style={{
                position: 'relative', display: 'flex', flexDirection: 'column',
                background: C.white, border: `1px solid ${C.border}`, borderRadius: 16,
                padding: '22px 22px 20px', overflow: 'hidden',
                boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 12px 30px -22px rgba(27,111,194,0.25)',
            }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: color }} />
            <span style={{ display: 'inline-flex', width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', background: `${color}15`, color, marginBottom: 14 }}>
                <Icon size={21} />
            </span>
            <h3 style={{ ...VALUE, fontSize: '1.02rem', margin: '0 0 6px' }}>{title}</h3>
            <p style={{ color: C.muted, fontSize: '0.82rem', lineHeight: 1.5, margin: '0 0 16px', flex: 1 }}>{description}</p>

            {(needsMonth || needsYear) && (
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                    {needsMonth && (
                        <select value={month} onChange={e => setMonth(e.target.value)} style={selectSx}>
                            {visibleMonths.map(m => <option key={m}>{m}</option>)}
                        </select>
                    )}
                    {needsYear && (
                        <select value={year} onChange={e => handleYearChange(Number(e.target.value))} style={selectSx}>
                            {YEARS.map(y => <option key={y}>{y}</option>)}
                        </select>
                    )}
                </div>
            )}

            <button
                onClick={handleDownload}
                disabled={loading}
                style={{
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    padding: '10px 16px', borderRadius: 10, border: 'none',
                    background: C.blue, color: '#fff', fontWeight: 700, fontSize: '0.85rem',
                    cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.75 : 1, fontFamily: 'inherit',
                }}
            >
                {loading ? (
                    <><span style={{ width: 15, height: 15, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', animation: 'rpSpin 0.8s linear infinite', display: 'inline-block' }} /> Generating...</>
                ) : (
                    <><Download size={15} /> Download Excel</>
                )}
            </button>
        </Motion.div>
    );
};

// ── Main Page ─────────────────────────────────────────────────────────────────
const Reports = () => {
    const payrollReports = [
        {
            Icon: Table2,
            title: 'Payroll Summary',
            description: 'Monthly salary breakdown for all employees (Basic, HRA, Deductions, Net Pay).',
            color: C.blue,
            endpoint: 'payroll-summary',
            needsMonth: true,
            needsYear: true,
            isNumericMonth: false,
        },
        {
            Icon: Users,
            title: 'Employee Report',
            description: 'Employee directory as of the selected month — who was on the roster, contact, department, and salary details.',
            color: C.blueBright,
            endpoint: 'employees',
            needsMonth: true,
            needsYear: true,
            isNumericMonth: true,
        },
        {
            Icon: CalendarDays,
            title: 'Attendance Report',
            description: 'Daily attendance records for all employees with colour-coded status.',
            color: C.green,
            endpoint: 'attendance',
            needsMonth: true,
            needsYear: true,
            isNumericMonth: true,
        },
    ];

    const complianceReports = [
        {
            Icon: Landmark,
            title: 'PF Report',
            description: 'Provident Fund deductions (Employee + Employer) for EPFO filing.',
            color: C.amberDeep,
            endpoint: 'pf-report',
            needsMonth: true,
            needsYear: true,
            isNumericMonth: false,
        },
        {
            Icon: ReceiptText,
            title: 'Professional Tax Report',
            description: 'State-wise Professional Tax deductions for government compliance.',
            color: C.red,
            endpoint: 'pt-report',
            needsMonth: true,
            needsYear: true,
            isNumericMonth: false,
        },
        {
            Icon: Gavel,
            title: 'TDS Report',
            description: 'Income Tax deductions with PAN numbers for IT Department filing.',
            color: C.blueStrong,
            endpoint: 'tds-report',
            needsMonth: true,
            needsYear: true,
            isNumericMonth: false,
        },
    ];

    return (
        <div style={{ position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem', minHeight: 'calc(100vh - 52px)', background: C.bg, fontFamily: "'Inter', sans-serif" }}>
            <style>{`@keyframes rpSpin { to { transform: rotate(360deg) } }`}</style>

            <div style={{ position: 'relative', maxWidth: 1180, margin: '0 auto' }}>

                {/* ── Page Header ─────────────────────────────────────────────── */}
                <Motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
                    <div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 99, background: C.blueL, color: C.blue, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                            <FileSpreadsheet size={13} /> Reports &amp; Compliance
                        </span>
                        <h1 style={{ ...VALUE, fontSize: '2rem', margin: '12px 0 4px' }}>Reports &amp; Compliance</h1>
                        <p style={{ color: C.muted, fontSize: '0.9rem', margin: 0 }}>
                            Download Excel reports for payroll, compliance, and statutory filings
                        </p>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 99, background: C.greenL, color: 'var(--color-success-text)', fontSize: '0.78rem', fontWeight: 700 }}>
                        <ShieldCheck size={15} /> Excel Format
                    </span>
                </Motion.div>

                {/* ── Section 1 — Payroll Reports ─────────────────────────────── */}
                <section style={{ marginBottom: 28 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: C.text, fontSize: '0.8rem', marginBottom: 14 }}>
                        <Wallet size={15} color={C.blue} />
                        Payroll Reports
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                        {payrollReports.map(r => (
                            <ReportCard key={r.endpoint} {...r} />
                        ))}
                    </div>
                </section>

                {/* ── Section 2 — Compliance Reports ──────────────────────────── */}
                <section>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: C.text, fontSize: '0.8rem', marginBottom: 14 }}>
                        <Gavel size={15} color={C.amberDeep} />
                        Compliance Reports
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                        {complianceReports.map(r => (
                            <ReportCard key={r.endpoint} {...r} />
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
};

export default Reports;
