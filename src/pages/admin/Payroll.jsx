import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { toast } from 'sonner';
import {
    Users, Banknote, Wallet, ReceiptText, AlertTriangle, CalendarDays, CheckCircle2,
    ChevronRight, Clock, Download, History, RefreshCw, Search, ArrowRight, Lock, Mail, Upload,
} from 'lucide-react';
import api from '../../services/api';
import useDispatchProgress, { normStatus, progressLabel } from '../../hooks/useDispatchProgress';
import { CountUp } from '../../components/ui-kit';
import { COMPUTED_PLUS, isFuturePeriod, pickAnchorRunId } from './payroll/runSelection';
import { ConfirmDialog } from './payroll/wizardUi';
import { isBeforePayDate, dayLabel, todayText } from './payroll/runDisplay';
import PayrollImportModal from './components/PayrollImportModal';
import { formatDateTimeIST } from '../../utils/dateTime';
import SalaryRevisedBadge from '../../components/common/SalaryRevisedBadge';
import { REVISED_ROW_BG } from '../../utils/salaryRevised';

/* ══════════════════════════════════════════════════════════════════════════
   Admin · Payroll — run-centric overview ("Aurora Light" theme).

   SINGLE SOURCE OF TRUTH: the v1 payroll-run FSM.
   Every figure on this page comes from ONE place — the selected run and its
   computed register — so the KPI cards, the table and its footer can never
   disagree (the legacy page mixed /admin/payroll month-year aggregates with a
   separate payslip list, producing "₹5.3L disbursed" above a 1-row table).
   Pre-compute stages show honest empty states, never zeros dressed as data.
   ══════════════════════════════════════════════════════════════════════════ */

const DISP = "'Space Grotesk', 'Inter', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const T = {
    canvas: '#F6F7FB', ink: 'var(--color-ink)', mid: 'var(--color-ink-muted)', muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
    border: '#E7EAF2', line: '#EEF1F7', card: '#FFFFFF',
    blue: 'var(--color-primary)', violet: '#6C5CE7', amber: 'var(--color-brand-amber)',
    amberDeep: 'var(--color-brand-amber-deep)', green: 'var(--color-success)', red: 'var(--color-danger)',
};
const AUR = 'linear-gradient(120deg, #6C5CE7 0%, var(--color-primary) 52%, var(--color-brand-amber) 100%)';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const fmtDt = (dt) => formatDateTimeIST(dt) || '—';   // IST with the zone written out (HR-TAX-001)

// ── FSM status → human label + color (never leak raw enums to the screen) ────
const STATUS_META = {
    DRAFT:             { label: 'Draft — syncing attendance', color: T.muted,     bg: 'rgba(100,116,139,0.1)' },
    ATTENDANCE_REVIEW: { label: 'HR reviewing attendance',    color: T.violet,    bg: 'rgba(108,92,231,0.1)' },
    ATTENDANCE_LOCKED: { label: 'Attendance locked',          color: T.amberDeep, bg: 'rgba(245,166,35,0.12)' },
    PROCESSING:        { label: 'Processing',                 color: T.blue,      bg: 'rgba(27,111,194,0.1)' },
    COMPUTED:          { label: 'Computed — verify results',  color: T.blue,      bg: 'rgba(27,111,194,0.1)' },
    MANAGER_REVIEW:    { label: 'Manager approval',           color: T.violet,    bg: 'rgba(108,92,231,0.1)' },
    APPROVED:          { label: 'Approved',                   color: T.green,     bg: 'rgba(15,164,127,0.1)' },
    PAYMENT_INITIATED: { label: 'Payment initiated',          color: T.green,     bg: 'rgba(15,164,127,0.1)' },
    PAID:              { label: 'Paid',                       color: T.green,     bg: 'rgba(15,164,127,0.12)' },
};
const statusMeta = (s) => STATUS_META[s] || STATUS_META.DRAFT;
// A rejected department holds the run at MANAGER_REVIEW rather than bouncing its
// status (see PayrollApprovalService.rejectByManager), so "Manager approval" alone
// reads as still-pending. hasRejectedDepartment/rejectionReason are server-enriched
// on GET /v1/payroll/runs — use them to show the real state (QA bug RUN-016).
// A run an earlier unpaid month holds back (pay months go in order; `heldBy` is server-set on the run list) says so, rather than
// a status it cannot act on.
const runStatusMeta = (run) => run?.heldBy
    ? { label: `On hold — pay ${run.heldBy} first`, color: T.amberDeep, bg: 'rgba(245,166,35,0.12)' }
    : run?.hasRejectedDepartment
        ? { label: 'Rejected — needs fixes', color: T.red, bg: 'rgba(214,69,69,0.1)' }
        : statusMeta(run?.status);

// Per-employee register row status — keyed by the employee's OWN department
// decision (payroll_approvals), not the run's single aggregate FSM status.
const DEPT_STATUS_META = {
    APPROVED: { label: 'Approved', color: T.green, bg: 'rgba(15,164,127,0.1)' },
    REJECTED: { label: 'Rejected', color: T.red, bg: 'rgba(229,72,77,0.1)' },
    PENDING:  { label: 'Manager approval', color: T.violet, bg: 'rgba(108,92,231,0.1)' },
};
// Run statuses past which every department in the register was necessarily let
// through (no path to any of these with a department still REJECTED/PENDING) — a
// department missing its own approval row at this point is a historical data gap,
// not evidence it was skipped. See rowStatusMeta's fuller comment below.
const APPROVAL_INFERRED_STATUSES = new Set(['APPROVED', 'PAYMENT_INITIATED', 'PAID']);

// FSM status → process step index (used for the attendance readout gating).
const STEP_OF = {
    DRAFT: 0, ATTENDANCE_REVIEW: 1, ATTENDANCE_LOCKED: 2, PROCESSING: 2,
    COMPUTED: 3, MANAGER_REVIEW: 4, APPROVED: 5, PAYMENT_INITIATED: 5, PAID: 6,
};

// COMPUTED_PLUS (a run at/after COMPUTED has a real register behind it) and the
// anchor rule live in ./payroll/runSelection so they can be unit-tested.

// Pay model: paid days = CALENDAR days of the cycle − LOP days; deduction days =
// LOP days. Working days play no role in pay, so the facts bar shows calendar days.
const calendarDaysOf = (from, to) => {
    if (!from || !to) return null;
    try { return Math.round((new Date(to) - new Date(from)) / 86400000) + 1; } catch { return null; }
};

const LABEL = { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.faint };
const VALUE = { fontFamily: DISP, fontWeight: 700, color: T.ink, letterSpacing: '-0.02em' };

export default function Payroll() {
    const navigate = useNavigate();

    const [runs, setRuns]           = useState(null);     // null = loading
    const [selectedId, setSelectedId] = useState(null);
    // The period actually due today, straight from the backend's cycle rule —
    // used to keep future runs out of the default anchor and to say so on screen.
    const [duePeriod, setDuePeriod] = useState(null);
    const [register, setRegister]   = useState(null);     // null = loading, [] = none
    const [attCount, setAttCount]   = useState(null);     // attendance rows for pre-compute stages
    // Per-department approval rows for the selected run (MANAGER_REVIEW onward) —
    // the register's Status column must reflect EACH employee's own department
    // decision, not the single run-level FSM status (RUN-016-style bug: Engineering
    // approved and HR rejected both showed "Manager approval").
    const [deptApprovals, setDeptApprovals] = useState(null);
    const [search, setSearch]       = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    // Full salary view: every payslip field (all earnings + all deductions) in
    // one wide, horizontally-scrolling register — toggled beside the search bar.
    const [fullView, setFullView]   = useState(false);
    // Fetch failure ≠ "no runs". Rendering an error as the empty state told
    // testers "No payroll runs yet" while six Paid runs existed (QA RUN-012).
    const [loadError, setLoadError] = useState(false);

    // ── History drill-down: a run inspected in a MODAL, independent of the
    // overview anchor above (clicking "View" must never silently swap the main
    // table's data out from under the user).
    const [detail, setDetail]         = useState(null);   // run being inspected
    const [detailReg, setDetailReg]   = useState(null);   // its register (null = loading)

    // ── Send Payslips — the actual email dispatch, decoupled from the wizard.
    // Real payslip mailing happens at month-end, often well after the run reaches
    // PAID, so it lives here (not inside a forced wizard step) and can be run
    // whenever the admin is ready.
    const [dispatching, setDispatching]       = useState(false);
    const [retrying, setRetrying]             = useState(false);

    // ── Load all runs (newest cycle first); default-select the period that is
    //    actually DUE — never one whose cycle hasn't happened yet ──────────────
    const loadRuns = useCallback(async () => {
        try {
            // The due period is the backend's call, not ours: /initiate-summary is
            // the single source of truth for "which month is being worked on today"
            // (PayrollInitiateService.suggestedPayMonth — pay-date pivot). Deriving
            // it again in JS would be a second implementation of the same rule.
            const [runsRes, summaryRes] = await Promise.all([
                api.get('/v1/payroll/runs'),
                api.get('/v1/payroll/runs/initiate-summary').catch(() => null),
            ]);
            const MONTH_ORDER = {
                january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
                may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9,
                october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12
            };
            const getRunWeight = (r) => {
                if (r?.cycleStart) {
                    const d = new Date(r.cycleStart).getTime();
                    if (!isNaN(d) && d > 0) return d;
                }
                const y = Number(r?.year) || 2026;
                const m = MONTH_ORDER[String(r?.month || '').toLowerCase()] || 0;
                return y * 10000 + m * 100;
            };
            const list = (runsRes.data?.data || runsRes.data || [])
                .slice()
                .sort((a, b) => getRunWeight(b) - getRunWeight(a));
            const summary = summaryRes?.data?.data || summaryRes?.data || null;
            const dueStart = summary?.cycleStart ? String(summary.cycleStart) : null;
            setRuns(list);
            setDuePeriod(summary && dueStart
                ? { label: summary.periodLabel, cycleStart: dueStart, cycleEnd: summary.cycleEnd, payDate: summary.payDate }
                : null);
            setLoadError(false);
            // Anchor = latest run with real data whose cycle has already started
            // (see ./payroll/runSelection). A user's own selection always wins.
            setSelectedId(prev => (prev && list.some(x => x.id === prev))
                ? prev
                : pickAnchorRunId(list, dueStart));
        } catch {
            // Keep whatever was already on screen; flag the failure honestly.
            setLoadError(true);
            setRuns(prev => prev ?? []);
        }
    }, []);

    useEffect(() => { loadRuns(); }, [loadRuns]);

    // Auto-refresh: a run's status changes from OTHER screens (manager approves,
    // payment marked paid), so keep this page current on focus + every 30 s.
    useEffect(() => {
        const onFocus = () => loadRuns();
        window.addEventListener('focus', onFocus);
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') loadRuns();
        }, 30000);
        return () => { window.removeEventListener('focus', onFocus); clearInterval(timer); };
    }, [loadRuns]);

    const run = useMemo(() => (runs || []).find(r => r.id === selectedId) || null, [runs, selectedId]);
    const meta = statusMeta(run?.status);

    // A run whose cycle hasn't started yet is not wrong to exist (the wizard lets
    // any period be run), but it must never be mistaken for the month being paid.
    const isFuture = useCallback(
        (r) => isFuturePeriod(r, duePeriod?.cycleStart),
        [duePeriod]);
    const viewingFuture = isFuture(run);
    // The due period has no run at all — say so here instead of leaving the admin
    // to infer it from a header showing some other month.
    const dueRunMissing = !!duePeriod && (runs || []).length > 0
        && !(runs || []).some(r => String(r.cycleStart || '') === duePeriod.cycleStart);
    const hasRegister = run && COMPUTED_PLUS.includes(run.status);
    const canSendPayslips = run && ['PAYMENT_INITIATED', 'PAID'].includes(run.status);

    // ── Dispatch status for the selected run — only meaningful once payslips exist. ──
    // rows = every dispatch-log row (null until loaded); progress follows the employees the last send/retry covered.
    const { rows: dispatchStatus, progress, track } = useDispatchProgress(run?.id, Boolean(canSendPayslips));
    const sendBusy = Boolean(progress && !progress.done && !progress.timedOut);
    const armedRef = useRef(false);     // true from a click until the toast for that send has shown
    useEffect(() => {
        if (!armedRef.current || !progress?.done) return;
        armedRef.current = false;
        if (progress.failed > 0) toast.error(`${progress.sent} sent, ${progress.failed} failed - see Failure Reason below.`);
        else toast.success(`${progress.sent} payslip${progress.sent === 1 ? '' : 's'} emailed.`);
    }, [progress]);

    // Send everyone not yet sent, or (retry) only the FAILED ones - narrowed to `employeeIds` when given.
    const startSend = async (path, employeeIds, setBusy, fallbackError) => {
        if (!run) return;
        setBusy(true);
        try {
            const r = await api.post(`/v1/payroll/runs/${run.id}/${path}`, employeeIds ? { employeeIds } : undefined);
            const queued = r.data?.data?.queued || [];
            if (queued.length === 0) { toast.info(r.data?.message || 'Nothing to send.'); return; }
            armedRef.current = true;
            track(queued);
        } catch (e) {
            toast.error(e.response?.data?.message || fallbackError);
        } finally {
            setBusy(false);
        }
    };
    // Payslips go out on the last working day of the month (the run's pay date). A run is worked well before that, so a send before
    // it is early: ask once, in words, rather than block it - the Admin may have a reason.
    const [earlySendOpen, setEarlySendOpen] = useState(false);
    const handleSendPayslips = () => {
        if (isBeforePayDate(run)) { setEarlySendOpen(true); return; }
        startSend('dispatch', null, setDispatching, 'Dispatch failed.');
    };
    const sendEarlyAnyway = () => {
        setEarlySendOpen(false);
        startSend('dispatch', null, setDispatching, 'Dispatch failed.');
    };
    const handleRetryFailed  = () => startSend('dispatch/retry', null, setRetrying, 'Retry failed.');
    const handleRetryOne     = (employeeId) => startSend('dispatch/retry', [employeeId], setRetrying, 'Retry failed.');

    // ── Per-run detail: register (when computed) + attendance count (before) ──
    useEffect(() => {
        if (!run) { setRegister(null); setAttCount(null); setDeptApprovals(null); return; }
        let alive = true;
        setRegister(null); setAttCount(null); setDeptApprovals(null);
        if (COMPUTED_PLUS.includes(run.status)) {
            api.get(`/v1/payroll/runs/${run.id}/payroll-register`)
                .then(r => { if (alive) setRegister(r.data?.data || []); })
                .catch(() => { if (alive) setRegister([]); });
        } else {
            setRegister([]);
        }
        // Department approval rows only exist from MANAGER_REVIEW onward (seeded by
        // /submit-for-approval) — asking earlier just costs a guaranteed-empty call.
        if (STEP_OF[run.status] >= STEP_OF.MANAGER_REVIEW) {
            api.get(`/v1/payroll/runs/${run.id}/approvals`)
                .then(r => { if (alive) setDeptApprovals((r.data?.data || r.data)?.approvals || []); })
                .catch(() => { if (alive) setDeptApprovals([]); });
        } else {
            setDeptApprovals([]);
        }
        api.get(`/v1/payroll/runs/${run.id}/attendance`)
            .then(r => { if (alive) setAttCount((r.data?.data || []).filter(a => !a.deleted).length); })
            .catch(() => { if (alive) setAttCount(0); });
        return () => { alive = false; };
    }, [run?.id, run?.status]);   // eslint-disable-line react-hooks/exhaustive-deps

    // department name → approval row, so each register row can look up its OWN
    // department's decision instead of the run's single aggregate status.
    const deptApprovalByName = useMemo(() => {
        const m = new Map();
        (deptApprovals || []).forEach(d => m.set(d.departmentName, d));
        return m;
    }, [deptApprovals]);

    // Per-row status: prefer the employee's OWN department decision; fall back to
    // the run-level label when no department rows exist yet (pre-MANAGER_REVIEW).
    //
    // Found 2026-09-10: a handful of departments across several historical runs
    // (e.g. "Management" on JUN 2026, every department on MAR/APR/MAY 2026 — those
    // three were processed through the old pre-wizard /api/admin/payroll/process
    // path, which never wrote payroll_approvals rows at all) have NO department
    // approval row even though the run itself reached PAID — the money was genuinely
    // disbursed, there's no dispute about that. The old fallback here showed the raw
    // run-level status instead ("Paid"), which sat inconsistently next to every
    // sibling row correctly reading "Approved" and read as a data bug (one employee
    // singled out) rather than the missing-row gap it actually is.
    //
    // Once the run has moved past manager review (APPROVED/PAYMENT_INITIATED/PAID),
    // every department in that register was necessarily let through — there's no path
    // to PAID with a department still sitting REJECTED or PENDING — so "Approved" is
    // the true, non-fabricated status here; only the identity of who approved it is
    // missing, and the title says so honestly rather than inventing a name.
    const rowStatusMeta = useCallback((row) => {
        const dept = deptApprovalByName.get((row.department || 'General').trim());
        if (!dept) {
            if (APPROVAL_INFERRED_STATUSES.has(run?.status)) {
                return { ...DEPT_STATUS_META.APPROVED, title: 'Approved — no separate department record on file' };
            }
            return { ...meta, title: undefined };
        }
        const dm = DEPT_STATUS_META[dept.status] || DEPT_STATUS_META.PENDING;
        const title = dept.status === 'REJECTED' ? `Rejected: "${dept.rejectionReason || ''}"`
            : dept.status === 'APPROVED' ? `Approved by ${dept.approvedBy || 'manager'}`
            : undefined;
        return { ...dm, title };
    }, [deptApprovalByName, meta, run?.status]);

    const refreshAll = async () => {
        setRefreshing(true);
        await loadRuns();
        setRefreshing(false);
    };

    // ── Derived — EVERYTHING below comes from the same register rows ──────────
    const rows = useMemo(() => {
        const src = register || [];
        if (!search.trim()) return src;
        const q = search.toLowerCase();
        return src.filter(r =>
            r.employeeName?.toLowerCase().includes(q)
            || r.employeeId?.toLowerCase().includes(q)
            || r.department?.toLowerCase().includes(q));
    }, [register, search]);

    const totals = useMemo(() => ({
        gross: rows.reduce((s, r) => s + (Number(r.grossEarnings) || 0), 0),
        ded:   rows.reduce((s, r) => s + (Number(r.totalDeductions) || 0), 0),
        net:   rows.reduce((s, r) => s + (Number(r.netPay) || 0), 0),
    }), [rows]);

    const registerLoading = hasRegister && register === null;

    // Honest net-pay sub-label — "disbursed" ONLY when the run is actually PAID.
    const netSub = run?.status === 'PAID' ? 'disbursed'
        : run?.status === 'PAYMENT_INITIATED' ? 'payment in progress'
        : run?.status === 'APPROVED' ? 'approved for payment'
        : hasRegister ? 'computed — pending approval'
        : 'not computed yet';

    // Older PAID runs keep summary totals on the run row but their per-employee
    // register was purged — fall back to those totals with an honest sub-label
    // instead of showing ₹0 as if it were a real figure.
    const registerEmpty = hasRegister && Array.isArray(register) && register.length === 0;
    const runTotalsAvailable = registerEmpty && Number(run?.totalEmployees) > 0;

    const kpis = hasRegister ? (runTotalsAvailable ? [
        { label: 'Employees',        value: Number(run.totalEmployees),  format: (n) => n, sub: 'from run summary',  Icon: Users,       color: T.blue },
        { label: 'Total Gross',      value: Number(run.totalGrossPay),   format: inr, sub: 'from run summary',       Icon: Banknote,    color: T.violet },
        { label: 'Total Deductions', value: Number(run.totalDeductions), format: inr, sub: 'from run summary',       Icon: ReceiptText, color: T.amber },
        { label: 'Net Pay',          value: Number(run.totalNetPay),     format: inr, sub: netSub,                    Icon: Wallet,      color: T.green },
    ] : [
        { label: 'Employees',        value: registerEmpty ? null : (register || []).length, format: (n) => n, sub: registerEmpty ? 'register not available' : 'in computed register', Icon: Users, color: T.blue },
        { label: 'Total Gross',      value: registerEmpty ? null : totals.gross, format: inr, sub: registerEmpty ? 'register not available' : 'computed earnings', Icon: Banknote,    color: T.violet },
        { label: 'Total Deductions', value: registerEmpty ? null : totals.ded,   format: inr, sub: registerEmpty ? 'register not available' : 'PF · PT · TDS · LOP', Icon: ReceiptText, color: T.amber },
        { label: 'Net Pay',          value: registerEmpty ? null : totals.net,   format: inr, sub: registerEmpty ? 'register not available' : netSub, Icon: Wallet, color: T.green },
    ]) : [
        { label: 'Employees',        value: attCount ?? 0, format: (n) => n, sub: attCount ? 'attendance synced' : 'nothing synced yet', Icon: Users, color: T.blue },
        { label: 'Total Gross',      value: null, format: inr, sub: 'not computed yet', Icon: Banknote,    color: T.violet },
        { label: 'Total Deductions', value: null, format: inr, sub: 'not computed yet', Icon: ReceiptText, color: T.amber },
        { label: 'Net Pay',          value: null, format: inr, sub: 'not computed yet', Icon: Wallet,      color: T.green },
    ];

    // Attendance readout in words — derived from run stage + real row count.
    const attendanceReadout = !run ? null
        : run.status === 'ATTENDANCE_REVIEW' ? { text: 'Under HR review', color: T.violet }
        : (STEP_OF[run.status] >= 2)         ? { text: 'Locked ✓', color: T.green }
        : attCount === null                  ? { text: 'Checking…', color: T.muted }
        : attCount > 0                       ? { text: `Synced (${attCount} employees)`, color: T.green }
        :                                      { text: 'Not synced yet', color: T.amberDeep };

    // ── History drill-down actions ────────────────────────────────────────────
    const openDetail = (r) => {
        setDetail(r);
        setDetailReg(null);
        if (COMPUTED_PLUS.includes(r.status)) {
            api.get(`/v1/payroll/runs/${r.id}/payroll-register`)
                .then(res => setDetailReg(res.data?.data || []))
                .catch(() => setDetailReg([]));
        } else {
            setDetailReg([]);
        }
    };
    const closeDetail = () => { setDetail(null); setDetailReg(null); };
    const anchorDetailInOverview = () => {
        if (!detail) return;
        setSelectedId(detail.id);
        closeDetail();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // ── Actions ───────────────────────────────────────────────────────────────
    const openInWizard = () => {
        if (!run) return;
        localStorage.setItem('ofps_active_run_id', run.id);
        navigate('/admin/payroll/run');
    };

    const handleBankDownload = async () => {
        if (!run) return;
        try {
            const res = await api.get(`/v1/payroll/runs/${run.id}/bank-file`, { responseType: 'blob' });
            const url = URL.createObjectURL(new Blob([res.data]));
            const a = document.createElement('a'); a.href = url;
            a.setAttribute('download', `BankTransfer_${(run.periodLabel || 'run').replace(/\s+/g, '_')}.xlsx`);
            document.body.appendChild(a); a.click(); a.remove();
            URL.revokeObjectURL(url);
        } catch { toast.error('Failed to download the bank file.'); }
    };

    const cellTh = { padding: '12px 16px', textAlign: 'left', ...LABEL, fontSize: '0.68rem', whiteSpace: 'nowrap' };
    const cellTd = { padding: '12px 16px', fontSize: '0.86rem', color: T.mid };

    const runsLoading = runs === null;

    return (
        <div style={{ position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem', minHeight: 'calc(100vh - 52px)', background: T.canvas, fontFamily: "'Inter', sans-serif", overflow: 'hidden' }}>
            <style>{`
                @keyframes plSpin { to { transform: rotate(360deg) } }
                @keyframes plPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(27,111,194,0.35) } 50% { box-shadow: 0 0 0 6px rgba(27,111,194,0) } }
                .plSpin { animation: plSpin 0.9s linear infinite; }
                .plRow:hover { background: #FAFBFE; }
            `}</style>

            {/* Aurora backdrop */}
            <div style={{ position: 'absolute', top: -150, left: '10%', width: 480, height: 480, borderRadius: '50%', background: 'radial-gradient(circle, rgba(108,92,231,0.16), transparent 65%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: -110, right: '6%', width: 440, height: 440, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,166,35,0.14), transparent 65%)', filter: 'blur(20px)', pointerEvents: 'none' }} />

            <div style={{ position: 'relative', maxWidth: 1380, margin: '0 auto' }}>

                {/* ── Header ──────────────────────────────────────────────────── */}
                <Motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 99, background: 'rgba(27,111,194,0.1)', color: T.blue, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                                <Wallet size={13} /> Payroll
                            </span>
                            {run && (
                                <span style={{ padding: '4px 12px', borderRadius: 99, fontSize: '0.74rem', fontWeight: 700, background: meta.bg, color: meta.color }}>{meta.label}</span>
                            )}
                        </div>
                        <h1 style={{ ...VALUE, fontSize: '2rem', margin: '12px 0 4px' }}>Payroll Management</h1>
                        <p style={{ color: T.muted, fontSize: '0.9rem', margin: 0 }}>
                            {run
                                ? <>Run <strong style={{ color: T.ink }}>{run.periodLabel}</strong> · cycle {run.cycleStart} → {run.cycleEnd}</>
                                : runsLoading ? 'Loading runs…'
                                : loadError ? <span style={{ color: T.red }}>Couldn't load payroll runs — check your connection and press Refresh.</span>
                                : 'No payroll runs yet — start one from Run Payroll.'}
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button onClick={refreshAll}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 11, border: `1px solid ${T.border}`, background: 'var(--color-surface)', color: T.mid, fontWeight: 600, fontSize: '0.83rem', cursor: 'pointer' }}>
                            <RefreshCw size={14} className={refreshing ? 'plSpin' : ''} /> Refresh
                        </button>
                        {/* Backfill only — the backend rejects any month that isn't already
                            closed (pay date passed), so this can never touch the live
                            FSM-driven cycle above. */}
                        <button onClick={() => setImportOpen(true)}
                            title="Import a closed historical month from Excel — the current payroll cycle is never affected"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 11, border: `1px solid ${T.border}`, background: 'var(--color-surface)', color: T.mid, fontWeight: 600, fontSize: '0.83rem', cursor: 'pointer' }}>
                            <Upload size={14} /> Import History
                        </button>
                        {hasRegister && (
                            <button onClick={handleBankDownload}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 11, border: `1px solid ${T.green}`, background: 'rgba(15,164,127,0.06)', color: T.green, fontWeight: 600, fontSize: '0.83rem', cursor: 'pointer' }}>
                                <Download size={14} /> Bank File
                            </button>
                        )}
                        {/* Only when the register section below is NOT already showing its
                            own Continue button — one control per action, never two. */}
                        {run && run.status !== 'PAID' && hasRegister && (
                            <button onClick={openInWizard}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 11, border: 'none', background: T.blue, color: '#fff', fontWeight: 700, fontSize: '0.83rem', cursor: 'pointer' }}>
                                Continue Payroll Process <ArrowRight size={14} />
                            </button>
                        )}
                    </div>
                </Motion.div>

                {/* ── Run selector + cycle facts ──────────────────────────────── */}
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', background: 'var(--color-surface)', border: `1px solid ${T.border}`, borderRadius: 16, padding: '14px 18px', marginBottom: 18, boxShadow: '0 1px 2px rgba(11,27,51,0.04)' }}>
                    <CalendarDays size={18} color={T.violet} />
                    <select value={selectedId || ''} onChange={e => {
                        if (e.target.value === '__DUE__') {
                            localStorage.removeItem('ofps_active_run_id');
                            navigate('/admin/payroll/run');
                            return;
                        }
                        setSelectedId(e.target.value);
                    }} disabled={runsLoading && (runs || []).length === 0}
                        style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${T.border}`, background: 'var(--color-surface)', color: T.ink, fontSize: '0.86rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', minWidth: 220 }}>
                        {dueRunMissing && duePeriod && (
                            <option value="__DUE__" style={{ color: T.amberDeep, fontWeight: 700 }}>
                                ⏳ {duePeriod.label} — Next Due (Click to Start)
                            </option>
                        )}
                        {(runs || []).length === 0 && !dueRunMissing
                            ? <option value="">{runsLoading ? 'Loading…' : 'No runs yet'}</option>
                            // Months go in order, so there is no later month to jump to: a run whose cycle has not come yet is
                            // not offered (it is listed in the history below, marked on hold, if it exists).
                            : (runs || []).filter(r => !isFuture(r) || r.id === selectedId).map(r => (
                                <option key={r.id} value={r.id}>
                                    {r.periodLabel}{isFuture(r) ? ' (future cycle)' : ''} — {runStatusMeta(r).label}
                                </option>
                            ))}
                    </select>
                    {run && (
                        <>
                            <span style={{ width: 1, height: 22, background: T.border }} />
                            <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', fontSize: '0.82rem', color: T.muted }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><CalendarDays size={13} color={T.faint} /> <strong style={{ color: T.ink }}>{run.cycleStart} → {run.cycleEnd}</strong></span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                    title="Paid days = cycle days − LOP days · Deduction days = LOP days. The days of the cycle are also what LOP is divided by.">
                                    <Clock size={13} color={T.faint} /> {calendarDaysOf(run.cycleStart, run.cycleEnd) ?? '—'}-day cycle
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Banknote size={13} color={T.faint} /> Pay date: {run.payDate || '—'}</span>
                                {attendanceReadout && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        {STEP_OF[run.status] >= 2
                                            ? <Lock size={13} color={attendanceReadout.color} />
                                            : <CheckCircle2 size={13} color={attendanceReadout.color} />} Attendance:
                                        <strong style={{ color: attendanceReadout.color }}>{attendanceReadout.text}</strong>
                                    </span>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* ── Due-period notice ───────────────────────────────────────
                    Two things the run selector alone can't say: that the run on
                    screen is for a cycle that hasn't happened yet, and that the
                    cycle actually being paid has no run at all. Both were true on
                    28 Jul 2026 — an AUG 2026 run sat here looking like the live
                    payroll while JUL 2026 (pay date 31 Jul) had never been started. */}
                {duePeriod && (viewingFuture || dueRunMissing) && (() => {
                    const dueRun = (runs || []).find(r => String(r.cycleStart || '') === duePeriod.cycleStart);
                    return (
                        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', background: 'rgba(245,166,35,0.07)', border: `1px solid rgba(245,166,35,0.35)`, borderRadius: 14, padding: '13px 16px', marginBottom: 18 }}>
                            <AlertTriangle size={17} color={T.amberDeep} style={{ flexShrink: 0, marginTop: 1 }} />
                            <div style={{ flex: 1, minWidth: 260, fontSize: '0.85rem', color: T.mid, lineHeight: 1.55 }}>
                                {viewingFuture && (
                                    <div>
                                        You're viewing <strong style={{ color: T.ink }}>{run.periodLabel}</strong>, whose cycle
                                        ({run.cycleStart} → {run.cycleEnd}) hasn't finished yet — this is not the payroll being paid now.
                                    </div>
                                )}
                                <div>
                                    The cycle currently due is <strong style={{ color: T.ink }}>{duePeriod.label}</strong>
                                    {' '}({duePeriod.cycleStart} → {duePeriod.cycleEnd}, pay date {duePeriod.payDate})
                                    {dueRunMissing ? ' — it has no payroll run yet.' : '.'}
                                </div>
                            </div>
                            <button
                                onClick={() => {
                                    if (dueRun) { setSelectedId(dueRun.id); return; }
                                    localStorage.removeItem('ofps_active_run_id');
                                    navigate('/admin/payroll/run');
                                }}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, border: 'none', background: T.amberDeep, color: '#fff', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                                {dueRun ? `Show ${duePeriod.label}` : `Start ${duePeriod.label}`} <ArrowRight size={14} />
                            </button>
                        </div>
                    );
                })()}

                {/* ── Send Payslips — the real email dispatch, decoupled from the Run Payroll
                    wizard. Payslips already become visible in each employee's portal the
                    moment the run is marked PAID; emailing them is a separate, month-end
                    action an admin triggers here whenever they're actually ready, instead
                    of being forced into the wizard's Paid step. ── */}
                {canSendPayslips && (() => {
                    const rows = dispatchStatus || [];
                    const sent = rows.filter(r => normStatus(r.status) === 'SENT').length;
                    const failed = rows.filter(r => normStatus(r.status) === 'FAILED');
                    const pending = rows.filter(r => normStatus(r.status) === 'PENDING').length;
                    const notStarted = rows.length === 0;
                    return (
                        <div style={{ position: 'relative', background: 'var(--color-surface)', border: `1px solid ${T.border}`, borderRadius: 18, overflow: 'hidden', marginBottom: 18, boxShadow: '0 12px 30px -22px rgba(11,27,51,0.25)' }}>
                            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: AUR }} />
                            <div style={{ padding: '16px 20px', borderBottom: `1px solid ${T.line}`, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: T.ink, fontSize: '0.8rem' }}>
                                    <Mail size={15} color={T.blue} /> Send Payslips {run ? `— ${run.periodLabel}` : ''}
                                </div>
                                <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                                    {!notStarted && (
                                        <span style={{ fontSize: '0.8rem', color: T.muted }}>
                                            <strong style={{ color: T.green }}>{sent}</strong> sent
                                            {failed.length > 0 && <> · <strong style={{ color: T.red }}>{failed.length}</strong> failed</>}
                                            {pending > 0 && <> · <strong style={{ color: T.amberDeep }}>{pending}</strong> pending</>}
                                        </span>
                                    )}
                                    {failed.length > 0 && (
                                        <button onClick={handleRetryFailed} disabled={retrying || sendBusy}
                                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, border: `1px solid ${T.red}`, background: 'rgba(229,72,77,0.06)', color: T.red, fontWeight: 700, fontSize: '0.82rem', cursor: retrying ? 'wait' : 'pointer' }}>
                                            {retrying ? 'Retrying…' : `Retry ${failed.length} Failed`}
                                        </button>
                                    )}
                                    <button onClick={handleSendPayslips} disabled={dispatching || sendBusy}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 10, border: 'none', background: T.blue, color: '#fff', fontWeight: 700, fontSize: '0.83rem', cursor: dispatching ? 'wait' : 'pointer' }}>
                                        <Mail size={14} /> {dispatching ? 'Starting…' : notStarted ? 'Send Payslips' : 'Re-send Payslips'}
                                    </button>
                                </div>
                            </div>
                            {progress && (
                                <div role="status" data-testid="send-progress" style={{ padding: '10px 20px', borderBottom: `1px solid ${T.line}`, background: 'rgba(37,99,235,0.05)', fontSize: '0.82rem', color: T.ink }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontWeight: 600 }}>
                                        <span>{progress.timedOut && !progress.done ? 'Still sending - refresh in a moment.' : progressLabel(progress)}</span>
                                        <span style={{ fontFamily: MONO }}>{progress.sent + progress.failed}/{progress.total}</span>
                                    </div>
                                    <div style={{ height: 6, borderRadius: 99, background: T.border, overflow: 'hidden' }}>
                                        <div style={{ height: '100%', width: `${Math.round(((progress.sent + progress.failed) / Math.max(progress.total, 1)) * 100)}%`, background: progress.failed ? T.amberDeep : T.green, transition: 'width 0.3s' }} />
                                    </div>
                                </div>
                            )}
                            <div style={{ padding: notStarted ? '20px 24px' : 0 }}>
                                {notStarted ? (
                                    <p style={{ margin: 0, fontSize: '0.85rem', color: T.muted }}>
                                        Payslips haven't been emailed for this run yet. Employees can already see
                                        them in their own portal — this only triggers the email copy, typically
                                        done at month-end.
                                    </p>
                                ) : (
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                            <thead>
                                                <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                                                    {['Emp ID', 'Email', 'Status', 'Sent At', 'Failure Reason', ''].map((h, i) => (
                                                        <th key={i} style={cellTh}>{h}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {rows.map(r => (
                                                    <tr key={r.employeeId} style={{ borderBottom: `1px solid ${T.line}` }}>
                                                        <td style={{ ...cellTd, fontFamily: MONO, fontSize: '0.78rem' }}>{r.employeeId}</td>
                                                        <td style={cellTd}>{r.emailAddress || '—'}</td>
                                                        <td style={cellTd}>
                                                            <span style={{
                                                                padding: '3px 10px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700,
                                                                background: normStatus(r.status) === 'SENT' ? 'rgba(15,164,127,0.1)' : normStatus(r.status) === 'FAILED' ? 'rgba(229,72,77,0.1)' : 'rgba(245,166,35,0.12)',
                                                                color: normStatus(r.status) === 'SENT' ? T.green : normStatus(r.status) === 'FAILED' ? T.red : T.amberDeep,
                                                            }}>{normStatus(r.status) === 'PENDING' ? 'Sending…' : normStatus(r.status) === 'SENT' ? 'Sent' : normStatus(r.status) === 'FAILED' ? 'Failed' : r.status}</span>
                                                        </td>
                                                        <td style={{ ...cellTd, fontSize: '0.78rem', color: T.faint }}>{fmtDt(r.sentAt)}</td>
                                                        <td style={{ ...cellTd, fontSize: '0.78rem', color: T.red }}>{r.failureReason || '—'}</td>
                                                        <td style={cellTd}>
                                                            {normStatus(r.status) === 'FAILED' && (
                                                                <button onClick={() => handleRetryOne(r.employeeId)} disabled={retrying || sendBusy}
                                                                    aria-label={`Retry ${r.employeeId}`}
                                                                    style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${T.red}`, background: 'transparent', color: T.red, fontWeight: 700, fontSize: '0.74rem', cursor: retrying || sendBusy ? 'not-allowed' : 'pointer' }}>
                                                                    Retry
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {/* ── KPI cards — same source as the table below, always agree ── */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 18 }}>
                    {kpis.map(c => (
                        <Motion.div key={c.label} whileHover={{ y: -4 }}
                            style={{ position: 'relative', background: 'var(--color-surface)', border: `1px solid ${T.border}`, borderRadius: 18, padding: '20px 22px', overflow: 'hidden', boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 12px 30px -22px rgba(11,27,51,0.25)' }}>
                            <div style={{ position: 'absolute', top: 0, left: 0, width: 3, height: '100%', background: c.color, opacity: 0.85 }} />
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                    <div style={LABEL}>{c.label}</div>
                                    <div style={{ ...VALUE, fontSize: '1.7rem', marginTop: 8, fontFamily: c.format === inr ? MONO : DISP }}>
                                        {registerLoading ? '…' : c.value === null ? '—' : <CountUp value={c.value} format={c.format} />}
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: T.faint, marginTop: 4 }}>{c.sub}</div>
                                </div>
                                <span style={{ display: 'inline-flex', width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', background: `${c.color}15`, color: c.color }}><c.Icon size={19} /></span>
                            </div>
                        </Motion.div>
                    ))}
                </div>

                {/* ── Computed register table ─────────────────────────────────── */}
                <div style={{ position: 'relative', background: 'var(--color-surface)', border: `1px solid ${T.border}`, borderRadius: 18, overflow: 'hidden', marginBottom: 18, boxShadow: '0 12px 30px -22px rgba(11,27,51,0.25)' }}>
                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: AUR }} />
                    <div style={{ padding: '16px 20px', borderBottom: `1px solid ${T.line}`, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: T.ink, fontSize: '0.8rem' }}>
                            <Users size={15} color={T.blue} /> Payroll Register {run ? `— ${run.periodLabel}` : ''}
                        </div>
                        {hasRegister && (
                            <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#F7F8FC', border: `1px solid ${T.border}`, borderRadius: 10, padding: '7px 12px', flex: 1, maxWidth: 320, marginLeft: 'auto' }}>
                                    <Search size={15} color={T.faint} />
                                    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, ID, dept…"
                                        style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: '0.85rem', flex: 1, color: T.ink, fontFamily: 'inherit' }} />
                                </div>
                                <button onClick={() => setFullView(v => !v)}
                                    title="Show every payslip field — all earnings and all deductions per employee"
                                    style={{
                                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10,
                                        border: `1px solid ${fullView ? T.blue : T.border}`,
                                        background: fullView ? T.blue : 'var(--color-surface)',
                                        color: fullView ? '#fff' : T.blue, fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap',
                                    }}>
                                    <ReceiptText size={14} /> {fullView ? 'Summary View' : 'Full Salary View'}
                                </button>
                            </>
                        )}
                    </div>

                    {!run ? (
                        <div style={{ padding: 40, textAlign: 'center', color: loadError ? T.red : T.faint }}>
                            {runsLoading ? 'Loading…'
                                : loadError ? 'Couldn\'t load payroll runs. Press Refresh to try again.'
                                : 'No payroll runs yet.'}
                        </div>
                    ) : !hasRegister ? (
                        /* HONEST empty state — the run simply hasn't been computed. */
                        <div style={{ padding: '40px 24px', textAlign: 'center' }}>
                            <AlertTriangle size={22} color={T.amberDeep} style={{ marginBottom: 8 }} />
                            <div style={{ fontWeight: 700, color: T.ink, fontSize: '0.95rem', marginBottom: 4 }}>
                                This run hasn't been processed yet
                            </div>
                            <div style={{ color: T.muted, fontSize: '0.85rem', marginBottom: 16 }}>
                                {run.periodLabel} is at “{meta.label}”. The register appears after the Process stage
                                computes every employee's pay from the locked attendance.
                            </div>
                            <button onClick={openInWizard}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10, border: 'none', background: T.blue, color: '#fff', fontWeight: 700, fontSize: '0.83rem', cursor: 'pointer' }}>
                                Continue Payroll Process <ArrowRight size={14} />
                            </button>
                        </div>
                    ) : registerLoading ? (
                        <div style={{ padding: 40, textAlign: 'center', color: T.faint }}>Loading register…</div>
                    ) : fullView ? (
                        /* FULL SALARY VIEW — every payslip field, grouped Earnings | Deductions. */
                        (() => {
                            const EARN = [['basic', 'Basic'], ['hra', 'HRA'], ['conveyance', 'Conveyance'], ['medical', 'Medical'],
                                          ['specialAllowance', 'Special'], ['performanceAllowance', 'Performance'], ['bonus', 'Bonus'],
                                          ['arrears', 'Arrears'], ['grossEarnings', 'Gross']];
                            const DED  = [['pf', 'PF'], ['esi', 'ESI'], ['professionalTax', 'Prof. Tax'], ['tds', 'TDS'],
                                          ['lopAmount', 'LOP'], ['totalDeductions', 'Total']];
                            const fmt2 = (n) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                            const sum = (key) => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);
                            // Theme separation carried through the WHOLE table: green-tinted
                            // earnings columns, red-tinted deduction columns, so the two money
                            // families read apart at a glance in every row.
                            const EARN_BG = 'rgba(15,164,127,0.055)';
                            const DED_BG  = 'rgba(229,72,77,0.05)';
                            const NET_BG  = 'rgba(15,164,127,0.10)';
                            const groupTh = { ...cellTh, textAlign: 'center', borderBottom: `1px solid ${T.border}`, color: T.mid };
                            const numTh = { ...cellTh, textAlign: 'right', fontSize: '0.62rem', padding: '12px 8px' };
                            const numTd = { ...cellTd, textAlign: 'right', fontFamily: MONO, fontSize: '0.8rem', whiteSpace: 'nowrap', padding: '12px 8px' };
                            return (
                                <div style={{ overflowX: 'auto', width: '100%' }}>
                                    <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse' }}>
                                        <thead>
                                            <tr>
                                                <th rowSpan={2} style={{ ...cellTh, verticalAlign: 'bottom' }}>Emp ID</th>
                                                <th rowSpan={2} style={{ ...cellTh, verticalAlign: 'bottom' }}>Employee</th>
                                                <th rowSpan={2} style={{ ...cellTh, verticalAlign: 'bottom', textAlign: 'right' }}>LOP<br />Days</th>
                                                <th colSpan={EARN.length} style={{ ...groupTh, background: EARN_BG, color: T.green }}>Earnings (₹)</th>
                                                <th colSpan={DED.length} style={{ ...groupTh, background: DED_BG, color: T.red }}>Deductions (₹)</th>
                                                <th rowSpan={2} style={{ ...cellTh, verticalAlign: 'bottom', textAlign: 'right', background: NET_BG, color: T.green }}>Net Pay</th>
                                            </tr>
                                            <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                                                {EARN.map(([, h]) => <th key={h} style={{ ...numTh, background: EARN_BG }}>{h}</th>)}
                                                {DED.map(([, h]) => <th key={'d' + h} style={{ ...numTh, background: DED_BG }}>{h}</th>)}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.length === 0 ? (
                                                <tr><td colSpan={4 + EARN.length + DED.length} style={{ padding: 32, textAlign: 'center', color: T.faint }}>
                                                    {search.trim() ? 'No employees match your search.' : 'The register is empty for this run.'}
                                                </td></tr>
                                            ) : rows.map(r => (
                                                <tr key={r.employeeId} className="plRow" style={{ borderBottom: `1px solid ${T.line}`, ...(r.salaryRevised ? { background: REVISED_ROW_BG } : null) }}>
                                                    <td style={{ ...cellTd, fontFamily: MONO, fontSize: '0.76rem', color: T.muted }}>{r.employeeId}</td>
                                                    <td style={{ ...cellTd, fontWeight: 700, color: T.ink, whiteSpace: 'nowrap' }}>
                                                        {r.employeeName}
                                                        <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 400, color: T.faint }}>{r.department || ''}</span>
                                                        <SalaryRevisedBadge revised={r.salaryRevised} block />
                                                    </td>
                                                    <td style={{ ...numTd, fontWeight: 700, color: (r.lopDays || 0) > 0 ? T.amberDeep : T.green }}>{r.lopDays ?? 0}</td>
                                                    {EARN.map(([k]) => (
                                                        <td key={k} style={{ ...numTd, background: EARN_BG, fontWeight: k === 'grossEarnings' ? 700 : 400, color: k === 'grossEarnings' ? T.ink : T.mid }}>{fmt2(r[k])}</td>
                                                    ))}
                                                    {DED.map(([k]) => (
                                                        <td key={k} style={{
                                                            ...numTd, background: DED_BG,
                                                            fontWeight: k === 'totalDeductions' ? 700 : 400,
                                                            color: k === 'totalDeductions' ? T.ink : (k === 'lopAmount' && Number(r[k]) > 0) ? T.amberDeep : T.mid,
                                                        }}>{fmt2(r[k])}</td>
                                                    ))}
                                                    <td style={{ ...numTd, background: NET_BG, fontWeight: 800, color: T.green }}>{fmt2(r.netPay)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        {rows.length > 0 && (
                                            <tfoot>
                                                <tr style={{ background: '#F7F8FC', borderTop: `2px solid ${T.border}`, fontWeight: 700 }}>
                                                    <td colSpan={2} style={{ ...cellTd, fontWeight: 700, color: T.muted, fontSize: '0.78rem' }}>
                                                        Totals ({rows.length})
                                                    </td>
                                                    <td style={{ ...numTd, fontWeight: 700 }}>{rows.reduce((s, r) => s + (Number(r.lopDays) || 0), 0)}</td>
                                                    {EARN.map(([k]) => <td key={k} style={{ ...numTd, background: EARN_BG, fontWeight: 700, color: T.ink }}>{fmt2(sum(k))}</td>)}
                                                    {DED.map(([k]) => <td key={k} style={{ ...numTd, background: DED_BG, fontWeight: 700, color: T.ink }}>{fmt2(sum(k))}</td>)}
                                                    <td style={{ ...numTd, background: NET_BG, fontWeight: 800, color: T.green }}>{fmt2(sum('netPay'))}</td>
                                                </tr>
                                            </tfoot>
                                        )}
                                    </table>
                                </div>
                            );
                        })()
                    ) : (
                        <div style={{ overflowX: 'auto', width: '100%' }}>
                            <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                                        {['Emp ID', 'Employee', 'Department', 'LOP', 'Gross', 'Deductions', 'Net Pay', 'Status'].map((h, i) => (
                                            <th key={h} style={{ ...cellTh, textAlign: i >= 4 && i <= 6 ? 'right' : 'left' }}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 ? (
                                        <tr><td colSpan={8} style={{ padding: 32, textAlign: 'center', color: T.faint }}>
                                            {search.trim() ? 'No employees match your search.'
                                                : runTotalsAvailable
                                                    ? 'Per-employee register data is no longer available for this run — only the summary totals above were retained.'
                                                    : 'The register is empty for this run.'}
                                        </td></tr>
                                    ) : rows.map(r => {
                                        const failed = r.computationStatus && /fail/i.test(r.computationStatus);
                                        const rm = rowStatusMeta(r);
                                        return (
                                            <tr key={r.employeeId} className="plRow" style={{ borderBottom: `1px solid ${T.line}`, transition: 'background 0.12s', ...(r.salaryRevised ? { background: REVISED_ROW_BG } : null) }}>
                                                <td style={{ ...cellTd, fontFamily: MONO, fontSize: '0.8rem', color: T.muted }}>{r.employeeId}</td>
                                                <td style={{ ...cellTd, fontWeight: 700, color: T.ink }}>
                                                    {r.employeeName}
                                                    <SalaryRevisedBadge revised={r.salaryRevised} block />
                                                </td>
                                                <td style={cellTd}>{r.department || '—'}</td>
                                                <td style={{ ...cellTd, fontWeight: 700, color: (r.lopDays || 0) > 0 ? T.amberDeep : T.green }}>{r.lopDays ?? 0}</td>
                                                <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 600, color: T.ink }}>{inr(r.grossEarnings)}</td>
                                                <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, color: T.mid }}>{inr(r.totalDeductions)}</td>
                                                <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 700, color: T.green }}>{inr(r.netPay)}</td>
                                                <td style={cellTd}>
                                                    <span title={failed ? (r.failureReason || 'Computation failed') : rm.title} style={{
                                                        padding: '3px 10px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700,
                                                        background: failed ? 'rgba(229,72,77,0.1)' : rm.bg,
                                                        color: failed ? T.red : rm.color,
                                                    }}>
                                                        {failed ? 'Failed' : rm.label}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                {rows.length > 0 && (
                                    <tfoot>
                                        <tr style={{ background: '#F7F8FC', borderTop: `2px solid ${T.border}` }}>
                                            <td colSpan={4} style={{ ...cellTd, fontWeight: 700, color: T.muted, fontSize: '0.8rem' }}>
                                                {rows.length}{search.trim() ? ` of ${(register || []).length} (filtered)` : ''} employees
                                            </td>
                                            <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 800, color: T.ink }}>{inr(totals.gross)}</td>
                                            <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 700, color: T.mid }}>{inr(totals.ded)}</td>
                                            <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 800, color: T.green }}>{inr(totals.net)}</td>
                                            <td />
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    )}
                </div>

                {/* ── Run history — same FSM list, no second source of truth ──── */}
                <div style={{ background: 'var(--color-surface)', border: `1px solid ${T.border}`, borderRadius: 18, overflow: 'hidden', boxShadow: '0 12px 30px -22px rgba(11,27,51,0.25)' }}>
                    <div style={{ padding: '16px 20px', borderBottom: `1px solid ${T.line}`, display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: T.ink, fontSize: '0.8rem' }}>
                        <History size={15} color={T.violet} /> Payroll Run History
                    </div>
                    {runsLoading ? (
                        <div style={{ padding: 32, textAlign: 'center', color: T.faint }}>Loading…</div>
                    ) : (
                        <div style={{ overflowX: 'auto', width: '100%' }}>
                            <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                                        {['Period', 'Status', 'Employees', 'Gross Pay', 'Net Pay', 'Processed By', 'Processed At', ''].map((h, i) => (
                                            <th key={h || i} style={{ ...cellTh, textAlign: i >= 3 && i <= 4 ? 'right' : 'left' }}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {(runs || []).length === 0 ? (
                                        <tr><td colSpan={8} style={{ padding: 32, textAlign: 'center', color: loadError ? T.red : T.faint }}>
                                            {loadError ? 'Couldn\'t load the run history. Press Refresh to try again.' : 'No payroll runs yet.'}
                                        </td></tr>
                                    ) : (runs || []).map(r => {
                                        const rm = runStatusMeta(r);
                                        // A run that was never computed has zero totals — show "—",
                                        // never a fake ₹0 that reads like a real figure.
                                        const computed = COMPUTED_PLUS.includes(r.status) && Number(r.totalEmployees) > 0;
                                        const active = r.id === selectedId;
                                        return (
                                            <tr key={r.id} className="plRow" style={{ borderBottom: `1px solid ${T.line}`, transition: 'background 0.12s', background: active ? 'rgba(27,111,194,0.045)' : undefined }}>
                                                <td style={{ ...cellTd, fontWeight: 700, color: T.ink }}>{r.periodLabel || (r.month && r.year ? `${String(r.month).toUpperCase().slice(0, 3)} ${r.year}` : '—')}</td>
                                                <td style={cellTd}>
                                                    <span title={r.hasRejectedDepartment ? r.rejectionReason : undefined} style={{ padding: '3px 10px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700, background: rm.bg, color: rm.color }}>{rm.label}</span>
                                                </td>
                                                <td style={cellTd}>{computed ? r.totalEmployees : '—'}</td>
                                                <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, color: T.ink }}>{computed ? inr(r.totalGrossPay) : '—'}</td>
                                                <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 700, color: computed ? T.green : T.faint }}>{computed ? inr(r.totalNetPay) : '—'}</td>
                                                <td style={cellTd}>{r.processedBy || '—'}</td>
                                                <td style={{ ...cellTd, color: T.faint, fontSize: '0.78rem' }}>{fmtDt(r.processedAt)}</td>
                                                <td style={cellTd}>
                                                    <button onClick={() => openDetail(r)}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '5px 11px', borderRadius: 8, border: `1px solid ${active ? T.blue : T.border}`, background: 'var(--color-surface)', color: T.blue, fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                                                        View <ChevronRight size={13} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* ── Run detail modal (history drill-down) ───────────────────── */}
                {detail && (() => {
                    const dm = runStatusMeta(detail);
                    const dRows = detailReg || [];
                    const dLoading = detailReg === null;
                    const dHasRows = dRows.length > 0;
                    const dSummary = !dHasRows && Number(detail.totalEmployees) > 0;
                    const dTotals = dHasRows ? {
                        gross: dRows.reduce((s, r) => s + (Number(r.grossEarnings) || 0), 0),
                        ded:   dRows.reduce((s, r) => s + (Number(r.totalDeductions) || 0), 0),
                        net:   dRows.reduce((s, r) => s + (Number(r.netPay) || 0), 0),
                    } : {
                        gross: Number(detail.totalGrossPay) || 0,
                        ded:   Number(detail.totalDeductions) || 0,
                        net:   Number(detail.totalNetPay) || 0,
                    };
                    const dComputed = COMPUTED_PLUS.includes(detail.status);
                    return (
                        <div onClick={closeDetail} style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
                            <div onClick={e => e.stopPropagation()} style={{ background: 'var(--color-surface)', borderRadius: 18, width: '100%', maxWidth: 900, maxHeight: '86vh', display: 'flex', flexDirection: 'column', boxShadow: '0 30px 70px rgba(11,27,51,0.3)', overflow: 'hidden' }}>
                                {/* Header */}
                                <div style={{ padding: '18px 24px', borderBottom: `1px solid ${T.line}`, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                    <h3 style={{ ...VALUE, fontSize: '1.15rem', margin: 0 }}>{detail.periodLabel}</h3>
                                    <span style={{ padding: '4px 12px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700, background: dm.bg, color: dm.color }}>{dm.label}</span>
                                    <span style={{ fontSize: '0.8rem', color: T.muted }}>
                                        {detail.cycleStart} → {detail.cycleEnd} · {calendarDaysOf(detail.cycleStart, detail.cycleEnd) ?? '—'} calendar days · Pay date {detail.payDate || '—'}
                                    </span>
                                    <button onClick={closeDetail} style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: T.muted, fontSize: '1.2rem', cursor: 'pointer', lineHeight: 1 }}>✕</button>
                                </div>

                                {/* Totals strip — same source rules as the overview */}
                                <div style={{ display: 'flex', gap: 12, padding: '14px 24px', borderBottom: `1px solid ${T.line}`, flexWrap: 'wrap' }}>
                                    {[
                                        ['Employees', dHasRows ? dRows.length : (dComputed ? detail.totalEmployees : null), (n) => n],
                                        ['Gross', dComputed ? dTotals.gross : null, inr],
                                        ['Deductions', dComputed ? dTotals.ded : null, inr],
                                        ['Net Pay', dComputed ? dTotals.net : null, inr],
                                    ].map(([label, value, fmt]) => (
                                        <div key={label} style={{ background: '#F7F8FC', border: `1px solid ${T.border}`, borderRadius: 10, padding: '8px 16px', minWidth: 110 }}>
                                            <div style={{ ...LABEL, fontSize: '0.62rem' }}>{label}</div>
                                            <div style={{ fontFamily: MONO, fontWeight: 800, color: T.ink, fontSize: '1.02rem' }}>{dLoading ? '…' : value === null || value === undefined ? '—' : fmt(value)}</div>
                                        </div>
                                    ))}
                                    {dSummary && !dLoading && (
                                        <span style={{ alignSelf: 'center', fontSize: '0.75rem', color: T.faint }}>figures from run summary</span>
                                    )}
                                </div>

                                {/* Body */}
                                <div style={{ overflowY: 'auto', flex: 1 }}>
                                    {dLoading ? (
                                        <div style={{ padding: 32, textAlign: 'center', color: T.faint }}>Loading register…</div>
                                    ) : dHasRows ? (
                                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                            <thead>
                                                <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                                                    {['Emp ID', 'Employee', 'Dept', 'LOP', 'Gross', 'Deductions', 'Net'].map((h, i) => (
                                                        <th key={h} style={{ ...cellTh, textAlign: i >= 4 ? 'right' : 'left', position: 'sticky', top: 0, background: 'var(--color-surface)' }}>{h}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {dRows.map(r => (
                                                    <tr key={r.employeeId} style={{ borderBottom: `1px solid ${T.line}` }}>
                                                        <td style={{ ...cellTd, fontFamily: MONO, fontSize: '0.78rem', color: T.muted }}>{r.employeeId}</td>
                                                        <td style={{ ...cellTd, fontWeight: 700, color: T.ink }}>{r.employeeName}</td>
                                                        <td style={cellTd}>{r.department || '—'}</td>
                                                        <td style={{ ...cellTd, fontWeight: 700, color: (r.lopDays || 0) > 0 ? T.amberDeep : T.green }}>{r.lopDays ?? 0}</td>
                                                        <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO }}>{inr(r.grossEarnings)}</td>
                                                        <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO }}>{inr(r.totalDeductions)}</td>
                                                        <td style={{ ...cellTd, textAlign: 'right', fontFamily: MONO, fontWeight: 700, color: T.green }}>{inr(r.netPay)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    ) : (
                                        <div style={{ padding: '28px 24px', textAlign: 'center', color: T.muted, fontSize: '0.85rem' }}>
                                            {dComputed
                                                ? (dSummary
                                                    ? 'Per-employee register data is no longer available for this run — only the summary totals above were retained.'
                                                    : 'The register is empty for this run.')
                                                : `This run is at “${dm.label}” — payroll hasn't been computed yet.`}
                                        </div>
                                    )}
                                </div>

                                {/* Footer */}
                                <div style={{ padding: '14px 24px', borderTop: `1px solid ${T.line}`, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                                    <button onClick={anchorDetailInOverview}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 10, border: `1px solid ${T.blue}`, background: 'rgba(27,111,194,0.06)', color: T.blue, fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                                        Open in overview <ArrowRight size={14} />
                                    </button>
                                    <button onClick={closeDetail}
                                        style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: T.blue, color: '#fff', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                                        Close
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })()}

            </div>

            {earlySendOpen && run && (
                <ConfirmDialog
                    title="Send the payslips now?" confirmLabel="Send now anyway" cancelLabel="Wait until then"
                    onConfirm={sendEarlyAnyway} onCancel={() => setEarlySendOpen(false)}>
                    <p style={{ margin: '0 0 10px' }}>
                        Payslips are meant to be emailed on the last working day of the month, which for <strong>{run.periodLabel}</strong> is{' '}
                        <strong>{dayLabel(run.payDate)}</strong>. Today is <strong>{dayLabel(todayText())}</strong>.
                    </p>
                    <p style={{ margin: 0 }}>
                        Employees can already see their payslips in their own portal, so nothing is lost by waiting. Send the emails now anyway?
                    </p>
                </ConfirmDialog>
            )}

            <PayrollImportModal
                isOpen={importOpen}
                onClose={() => setImportOpen(false)}
                onSuccess={loadRuns}
            />
        </div>
    );
}
