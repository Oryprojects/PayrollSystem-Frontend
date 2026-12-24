import { formatDateTimeIST } from '../../utils/dateTime';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion as Motion } from 'framer-motion';
import { toast } from 'sonner';
import { Users, Banknote, Wallet, Hourglass, Mail } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import useDispatchProgress, { normStatus, progressLabel } from '../../hooks/useDispatchProgress';
import { C, fonts, Badge } from '../../components/ui-kit';
import { CalendarDays, CheckCircle2, Clock, FileText, Inbox, RefreshCw, Search } from 'lucide-react';

const MONTHS = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December',
];

// money arrives as a string, which toLocaleString would leave ungrouped
const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const DISP = fonts.display;
const MONO = fonts.mono;

// Real FSM states (PayrollRunStatus) — the old 3-value map (LOCKED/PROCESSED/
// DRAFT) predates the 9-state wizard, so every current run status except a
// literal "DRAFT" silently fell through to the "Draft" badge (a PAID run's
// badge read "Draft").
const STATUS_META = {
    DRAFT:              { tone: 'neutral', label: 'Draft' },
    ATTENDANCE_REVIEW:  { tone: 'warning', label: 'Attendance Review' },
    ATTENDANCE_LOCKED:  { tone: 'warning', label: 'Attendance Locked' },
    PROCESSING:         { tone: 'warning', label: 'Processing' },
    COMPUTED:           { tone: 'success', label: 'Computed' },
    MANAGER_REVIEW:     { tone: 'warning', label: 'Manager Review' },
    APPROVED:           { tone: 'success', label: 'Approved' },
    PAYMENT_INITIATED:  { tone: 'success', label: 'Payment Initiated' },
    PAID:               { tone: 'success', label: 'Paid' },
};

const LABEL = { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.faint };
const VALUE = { fontFamily: DISP, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' };

const th = {
    padding: '11px 14px', textAlign: 'left', fontSize: '0.7rem',
    fontWeight: 700, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.06em',
    background: 'var(--color-surface-page)', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap',
};
const td = { padding: '12px 14px', color: C.textMid, verticalAlign: 'middle', fontSize: '0.86rem' };

export default function PayRunDetails() {
    const { user } = useAuth();
    const isHr = user?.role?.toLowerCase() === 'hr';

    const today    = new Date();
    const curMonth = today.getMonth() + 1;
    const curYear  = today.getFullYear();

    const [selMonth, setSelMonth] = useState(curMonth === 1 ? 12 : curMonth - 1);
    const [selYear,  setSelYear]  = useState(curMonth === 1 ? curYear - 1 : curYear);

    const selMonthName = MONTHS[selMonth - 1];

    // ── Data ─────────────────────────────────────────────────────────────────
    const [runStatus,   setRunStatus]   = useState(null);
    const [payslipData, setPayslipData] = useState(null);   // { employees, generated, total }
    const [loading,     setLoading]     = useState(false);

    // ── Search / filter ───────────────────────────────────────────────────────
    const [search, setSearch] = useState('');

    // ── Row selection + "Send Payslips via Email" (UI-HR-PAY-003) ───────────────
    const [selected,   setSelected]   = useState(() => new Set());   // employeeIds
    const [sending,    setSending]    = useState(false);

    // ── Fetch ──────────────────────────────────────────────────────────────────
    const fetchAll = useCallback(async () => {
        setLoading(true);
        try {
            const [statusRes, payslipRes] = await Promise.all([
                api.get(`/admin/payroll/run-status?month=${selMonthName}&year=${selYear}`),
                api.get(`/admin/payroll/payslip-status?month=${selMonthName}&year=${selYear}`),
            ]);
            setRunStatus(statusRes.data);
            setPayslipData(payslipRes.data);
            setSelected(new Set());                 // a different period / a refresh starts with nothing ticked
        } catch {
            toast.error('Failed to load payroll data.');
            setRunStatus(null);
            setPayslipData(null);
        } finally {
            setLoading(false);
        }
    }, [selMonthName, selYear]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // ── Derived ───────────────────────────────────────────────────────────────
    const status      = runStatus?.status || 'DRAFT';
    const sc          = STATUS_META[status] || STATUS_META.DRAFT;
    const runExists   = runStatus?.exists;

    // Mail can go out only once payment is initiated, and only for employees with a computed record in the run.
    const canSend    = ['PAYMENT_INITIATED', 'PAID'].includes(status) && Boolean(runStatus?.runId);
    const { rows: dispatchRows, progress, track } = useDispatchProgress(runStatus?.runId, canSend);
    const dispatch   = useMemo(() => Object.fromEntries((dispatchRows || []).map(l => [l.employeeId, normStatus(l.status)])), [dispatchRows]);
    const dispatchLog = useMemo(() => Object.fromEntries((dispatchRows || []).map(l => [l.employeeId, l])), [dispatchRows]);
    const busy       = Boolean(progress && !progress.done && !progress.timedOut);
    const isSelectable = (e) => canSend && e.inRun;

    const employees = useMemo(() => {
        const list = payslipData?.employees || [];
        if (!search.trim()) return list;
        const q = search.toLowerCase();
        return list.filter(e =>
            e.name?.toLowerCase().includes(q) ||
            e.employeeId?.toLowerCase().includes(q) ||
            e.department?.toLowerCase().includes(q)
        );
    }, [payslipData, search]);

    // Money fields arrive as strings (BigDecimal serialised to string, CLAUDE.md
    // §6.4) — summing with the raw value did `0 + "95000.00"` and JS silently fell
    // back to string concatenation for the rest of the reduce, turning the footer
    // total into every row's figure glued together instead of their sum.
    const totals = useMemo(() => ({
        gross: employees.reduce((s, e) => s + (Number(e.grossPay) || 0), 0),
        net:   employees.reduce((s, e) => s + (Number(e.netPay)   || 0), 0),
    }), [employees]);

    const selectableIds = employees.filter(isSelectable).map(e => e.employeeId);
    const allSelected   = selectableIds.length > 0 && selectableIds.every(id => selected.has(id));
    const toggleOne = (id) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const toggleAll = () => setSelected(prev => {
        const n = new Set(prev);
        if (allSelected) selectableIds.forEach(id => n.delete(id)); else selectableIds.forEach(id => n.add(id));
        return n;
    });

    const armed = React.useRef(false);      // true from the click until the toast for that send has shown
    const handleSendSelected = async () => {
        const ids = [...selected];
        if (!ids.length || !runStatus?.runId) return;
        const resend = ids.filter(id => dispatch[id] === 'SENT').length;
        const msg = `Email payslips to ${ids.length} selected employee${ids.length === 1 ? '' : 's'}?`
            + (resend ? `\n\n${resend} of them already received this payslip and will get it again.` : '');
        if (!window.confirm(msg)) return;
        setSending(true);
        try {
            const r = await api.post(`/v1/payroll/runs/${runStatus.runId}/dispatch`, { employeeIds: ids });
            setSelected(new Set());
            armed.current = true;
            track(r.data?.data?.queued || ids);           // follow these employees until each is SENT or FAILED
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not send the payslips.');
        } finally {
            setSending(false);
        }
    };

    // One toast when the send we started settles, naming failures.
    useEffect(() => {
        if (!armed.current || !progress?.done) return;
        armed.current = false;
        if (progress.failed > 0) toast.error(`${progress.sent} sent, ${progress.failed} failed - see the Email column.`);
        else toast.success(`${progress.sent} payslip${progress.sent === 1 ? '' : 's'} emailed.`);
    }, [progress]);

    const summaryCards = [
        { label: 'Employees',   value: payslipData?.generated || 0,  Icon: Users,    color: C.blue,  money: false },
        { label: 'Total Gross', value: fmt(runStatus?.totalGrossPay), Icon: Banknote, color: C.green, money: true },
        { label: 'Net Payable', value: fmt(runStatus?.totalNetPay),   Icon: Wallet,   color: C.amber, money: true },
        { label: 'Pending',     value: (payslipData?.total || 0) - (payslipData?.generated || 0), Icon: Hourglass, color: C.amberDeep, money: false },
    ];

    const selectSx = {
        padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`,
        background: C.white, color: C.text, fontSize: '0.86rem', fontWeight: 600,
        cursor: 'pointer', fontFamily: 'inherit', outline: 'none',
    };

    // ─────────────────────────────────────────────────────────────────────────
    return (
        <div style={{ position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem', minHeight: 'calc(100vh - 52px)', background: C.bg, fontFamily: "'Inter', sans-serif" }}>
            <style>{`
                @keyframes prSpin { to { transform: rotate(360deg) } }
                .prSpin { animation: prSpin 0.9s linear infinite; }
                .prRow:hover { background: ${C.blueL}; }
            `}</style>

            <div style={{ position: 'relative', maxWidth: 1180, margin: '0 auto' }}>

                {/* ── Header ────────────────────────────────────────────────── */}
                <Motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 99, background: C.blueL, color: C.blue, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                                <Wallet size={13} /> Payroll Records
                            </span>
                            <Badge tone={sc.tone}>{sc.label}</Badge>
                        </div>
                        <h1 style={{ ...VALUE, fontSize: '2rem', margin: '12px 0 4px' }}>Pay Run Details</h1>
                        <p style={{ color: C.muted, fontSize: '0.9rem', margin: 0 }}>View processed payslips for each pay period</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select value={selMonth} onChange={e => setSelMonth(Number(e.target.value))} style={selectSx}>
                            {MONTHS.map((m, i) => (i + 1 > curMonth && selYear >= curYear) ? null : <option key={m} value={i + 1}>{m}</option>)}
                        </select>
                        <select
                            value={selYear}
                            onChange={e => {
                                const y = Number(e.target.value);
                                setSelYear(y);
                                // Selecting the current year while parked on a future month
                                // (from a prior year's December, say) would land on a period
                                // that hasn't happened — pull the month back to the latest one
                                // that actually has.
                                if (y === curYear && selMonth > curMonth) setSelMonth(curMonth);
                            }}
                            style={selectSx}
                        >
                            {[curYear - 2, curYear - 1, curYear].map(y => <option key={y}>{y}</option>)}
                        </select>
                        <button
                            onClick={fetchAll}
                            disabled={loading}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 11, border: `1px solid ${C.border}`, background: C.white, color: C.textMid, fontWeight: 600, fontSize: '0.83rem', cursor: loading ? 'wait' : 'pointer', fontFamily: 'inherit' }}
                        >
                            <RefreshCw size={14} className={loading ? 'prSpin' : ''} /> Refresh
                        </button>
                    </div>
                </Motion.div>

                {/* ── Period info bar ───────────────────────────────────────── */}
                {runStatus && (
                    <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', background: C.white, border: `1px solid ${C.border}`, borderRadius: 16, padding: '14px 18px', marginBottom: 18, boxShadow: '0 1px 2px rgba(11,27,51,0.04)', fontSize: '0.82rem', color: C.muted }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><CalendarDays size={13} color={C.faint} /> <strong style={{ color: C.text }}>{runStatus.periodLabel}</strong></span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Clock size={13} color={C.faint} /> <strong style={{ color: C.text }}>{runStatus.workingDays}</strong> working days</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Banknote size={13} color={C.faint} /> Salary day: <strong style={{ color: C.text }}>{runStatus.salaryDay}</strong></span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <CheckCircle2 size={13} color={runStatus.attendanceApproved ? C.green : C.red} /> Attendance:
                            <strong style={{ color: runStatus.attendanceApproved ? C.green : C.red }}>{runStatus.attendanceStatus}</strong>
                        </span>
                        {runStatus.processedBy && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Users size={13} color={C.faint} /> By: <strong style={{ color: C.text }}>{runStatus.processedBy}</strong></span>
                        )}
                    </div>
                )}

                {/* ── Summary Cards ─────────────────────────────────────────── */}
                {runExists && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 16, marginBottom: 18 }}>
                        {summaryCards.map(c => (
                            <Motion.div key={c.label} whileHover={{ y: -4 }}
                                style={{ position: 'relative', background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, padding: '18px 20px', overflow: 'hidden', boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 12px 30px -22px rgba(27,111,194,0.25)' }}>
                                <div style={{ position: 'absolute', top: 0, left: 0, width: 3, height: '100%', background: c.color, opacity: 0.85 }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={LABEL}>{c.label}</div>
                                        <div style={{ ...VALUE, fontSize: '1.45rem', marginTop: 8, fontFamily: c.money ? MONO : DISP, fontVariantNumeric: 'tabular-nums' }}>{c.value}</div>
                                    </div>
                                    <span style={{ display: 'inline-flex', width: 40, height: 40, borderRadius: 12, flexShrink: 0, alignItems: 'center', justifyContent: 'center', background: `${c.color}15`, color: c.color }}><c.Icon size={19} /></span>
                                </div>
                            </Motion.div>
                        ))}
                    </div>
                )}

                {/* ── No-run state ──────────────────────────────────────────── */}
                {!runExists && !loading && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: C.amberL, border: `1px solid ${C.amber}55`, borderRadius: 12, padding: '14px 18px', marginBottom: 18, fontSize: '0.88rem', color: 'var(--color-warning-text)' }}>
                        <FileText size={17} color={C.amberDeep} style={{ flexShrink: 0 }} />
                        <span>
                            No payroll run found for <strong>{selMonthName} {selYear}</strong>.
                            {isHr
                                ? ' Contact an admin to start one, or review pending attendance from the Approvals page.'
                                : ' Complete the Payroll Cycle wizard to process payroll for this period.'}
                        </span>
                    </div>
                )}

                {/* ── Run exists (even PAID) but no per-employee records survive ──
                    A run can carry real summary totals (totalGrossPay/totalNetPay,
                    stamped when it was processed) while its per-employee snapshot
                    rows are missing — the table below would otherwise be a wall of
                    "—" that reads as "nothing happened," when the run genuinely was
                    processed and paid. Say so plainly instead of implying it wasn't. */}
                {runExists && !loading && payslipData?.generated === 0 && Number(runStatus?.totalNetPay) > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: C.blueL, border: `1px solid ${C.blue}40`, borderRadius: 12, padding: '14px 18px', marginBottom: 18, fontSize: '0.88rem', color: C.text }}>
                        <FileText size={17} color={C.blue} style={{ flexShrink: 0 }} />
                        <span>
                            This run was processed and shows real totals above, but per-employee
                            payslip records aren't available for <strong>{selMonthName} {selYear}</strong> —
                            only the run-level summary could be recovered. The table below reflects that gap.
                        </span>
                    </div>
                )}

                {/* ── Payslip Table ─────────────────────────────────────────── */}
                <div style={{ position: 'relative', background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 12px 30px -22px rgba(27,111,194,0.25)' }}>
                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-brand-amber) 100%)' }} />
                    {/* Table header */}
                    <div style={{ padding: '16px 20px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...LABEL, color: C.text, fontSize: '0.8rem' }}>
                            <Users size={15} color={C.blue} /> Employee Payslips
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: '7px 12px', flex: 1, maxWidth: 320 }}>
                            <Search size={15} color={C.faint} />
                            <input
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Search name, ID, department…"
                                style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: '0.85rem', flex: 1, color: C.text, fontFamily: 'inherit' }}
                            />
                        </div>
                        {canSend && (
                            <button
                                onClick={handleSendSelected}
                                disabled={selected.size === 0 || sending || busy}
                                style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, border: 'none',
                                    background: selected.size === 0 || sending || busy ? C.border : C.blue, color: selected.size === 0 || sending || busy ? C.faint : '#fff',
                                    fontWeight: 700, fontSize: '0.82rem', fontFamily: 'inherit', cursor: selected.size === 0 || sending || busy ? 'not-allowed' : 'pointer' }}
                            >
                                <Mail size={14} /> {sending ? 'Sending…' : `Send Payslips via Email${selected.size ? ` (${selected.size})` : ''}`}
                            </button>
                        )}
                        {runExists && (
                            <span style={{ marginLeft: canSend ? 0 : 'auto', fontSize: '0.8rem', color: C.muted, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>
                                {employees.filter(e => e.generated).length}/{employees.length} generated
                            </span>
                        )}
                    </div>

                    {progress && (
                        <div role="status" data-testid="send-progress" style={{ padding: '10px 20px', borderBottom: `1px solid ${C.border}`, background: C.blueL, fontSize: '0.82rem', color: C.text }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontWeight: 600 }}>
                                <span>{progress.timedOut && !progress.done ? 'Still sending - check the Email column shortly.' : progressLabel(progress)}</span>
                                <span style={{ fontFamily: MONO }}>{progress.sent + progress.failed}/{progress.total}</span>
                            </div>
                            <div style={{ height: 6, borderRadius: 99, background: C.border, overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${Math.round(((progress.sent + progress.failed) / Math.max(progress.total, 1)) * 100)}%`, background: progress.failed ? C.amberDeep : C.green, transition: 'width 0.3s' }} />
                            </div>
                        </div>
                    )}

                    {loading ? (
                        <div style={{ padding: 56, textAlign: 'center', color: C.faint, fontSize: '0.88rem' }}>Loading payroll data…</div>
                    ) : !runExists ? (
                        <div style={{ padding: '48px 20px', textAlign: 'center' }}>
                            <Inbox size={36} color={C.faint} style={{ marginBottom: 8 }} />
                            <p style={{ color: C.muted, fontSize: '0.88rem', margin: 0 }}>No payroll data for this period.</p>
                        </div>
                    ) : (
                        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                        <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                            <thead>
                                <tr>
                                    <th style={{ ...th, width: 36 }}>
                                        <input type="checkbox" aria-label="Select all employees" checked={allSelected}
                                            disabled={selectableIds.length === 0} onChange={toggleAll} />
                                    </th>
                                    {['Emp ID','Employee','Department','LOP Days','Gross Pay','Net Pay','Status','Email'].map((h, i) => (
                                        <th key={h} style={{ ...th, textAlign: i >= 4 && i <= 5 ? 'right' : 'left' }}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {employees.length === 0 ? (
                                    <tr><td colSpan={9} style={{ ...td, textAlign: 'center', color: C.faint, padding: 32 }}>No records match your search.</td></tr>
                                ) : employees.map(emp => (
                                    <tr key={emp.employeeId} className="prRow" style={{ borderBottom: `1px solid ${C.border}`, transition: 'background 0.12s' }}>
                                        <td style={td}>
                                            <input type="checkbox" aria-label={`Select ${emp.name || emp.employeeId}`}
                                                checked={selected.has(emp.employeeId)} disabled={!isSelectable(emp)}
                                                title={isSelectable(emp) ? undefined
                                                    : !canSend ? 'Payslips can be emailed once payment is initiated.'
                                                    : 'No payslip has been generated for this employee.'}
                                                onChange={() => toggleOne(emp.employeeId)} />
                                        </td>
                                        <td style={{ ...td, fontFamily: MONO, fontSize: '0.78rem', color: C.muted }}>{emp.employeeId}</td>
                                        <td style={{ ...td, fontWeight: 700, color: C.text, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={emp.name}>{emp.name}</td>
                                        <td style={{ ...td, color: C.muted }}>{emp.department || '—'}</td>
                                        <td style={{ ...td, fontWeight: 700, color: emp.lopDays > 0 ? C.amberDeep : C.green }}>
                                            {emp.generated ? (emp.lopDays ?? '—') : '—'}
                                        </td>
                                        <td style={{ ...td, textAlign: 'right', fontFamily: MONO, fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: C.text }}>
                                            {emp.generated ? fmt(emp.grossPay) : <span style={{ color: C.faint }}>—</span>}
                                        </td>
                                        <td style={{ ...td, textAlign: 'right', fontFamily: MONO, fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: C.green }}>
                                            {emp.generated ? fmt(emp.netPay) : <span style={{ color: C.faint }}>—</span>}
                                        </td>
                                        <td style={td}>
                                            <Badge tone={emp.generated ? 'success' : 'neutral'} style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                                {emp.generated ? (emp.status || 'GENERATED') : 'PENDING'}
                                            </Badge>
                                        </td>
                                        <td style={td}>
                                            {dispatch[emp.employeeId]
                                                ? <Badge tone={dispatch[emp.employeeId] === 'SENT' ? 'success' : dispatch[emp.employeeId] === 'FAILED' ? 'danger' : 'warning'}
                                                    style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>{dispatch[emp.employeeId] === 'PENDING' ? 'SENDING' : dispatch[emp.employeeId]}</Badge>
                                                : <span style={{ color: C.faint }}>—</span>}
                                            {/* When it went out (IST, zone written out); a failure shows why. */}
                                            {dispatch[emp.employeeId] === 'SENT' && dispatchLog[emp.employeeId]?.sentAt && (
                                                <div data-testid="email-sent-at" style={{ fontSize: '0.7rem', color: C.faint, marginTop: 3, whiteSpace: 'nowrap' }}>
                                                    {formatDateTimeIST(dispatchLog[emp.employeeId].sentAt)}
                                                </div>
                                            )}
                                            {dispatch[emp.employeeId] === 'FAILED' && dispatchLog[emp.employeeId]?.failureReason && (
                                                <div style={{ fontSize: '0.7rem', color: C.red, marginTop: 3, maxWidth: 220, overflowWrap: 'anywhere' }}>
                                                    {dispatchLog[emp.employeeId].failureReason}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            {employees.length > 0 && (
                                <tfoot>
                                    <tr style={{ background: 'var(--color-surface-page)', borderTop: `2px solid ${C.border}`, fontWeight: 700 }}>
                                        <td colSpan={5} style={{ ...td, color: C.muted, fontSize: '0.8rem', fontWeight: 700 }}>
                                            Total ({employees.filter(e => e.generated).length} generated)
                                        </td>
                                        <td style={{ ...td, textAlign: 'right', fontFamily: MONO, fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: C.text }}>{fmt(totals.gross)}</td>
                                        <td style={{ ...td, textAlign: 'right', fontFamily: MONO, fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: C.green }}>{fmt(totals.net)}</td>
                                        <td colSpan={2} />
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                        </div>
                    )}
                </div>
            </div>

        </div>
    );
}
