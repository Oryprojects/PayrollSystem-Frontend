import React, { useEffect, useState } from 'react';
import { motion as Motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    XAxis, Tooltip as RTooltip, ResponsiveContainer,
    PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts';
import {
    RefreshCw, Users, Wallet, CalendarCheck, Building2, PlayCircle, UserPlus,
    CheckCircle2, Download, ArrowUpRight, ArrowRight, TrendingUp, TrendingDown, Minus,
    Sparkles, ShieldAlert, GraduationCap, AlertTriangle, ChevronRight,
} from 'lucide-react';
import api from '../../services/api';
import { CountUp, NeuralAccent, GRADIENT, fonts, cssVar, chartColor } from '../../components/ui-kit';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import ForecastExplainer from '../../components/admin/ForecastExplainer';
import DeptAttendanceChart from './DeptAttendanceChart';
import { formatDate } from '../../utils/dateTime';

/* ══════════════════════════════════════════════════════════════════════════
   Admin "Intelligence Console" — Aurora Light
   A deliberately different language from the HR dark Command Center: a light,
   editorial cockpit that leans into the admin-only AI (prediction + anomaly).
   Visual layer only — all data fetching is unchanged.
   ══════════════════════════════════════════════════════════════════════════ */

const DISP = fonts.display;
const MONO = fonts.mono;

const T = {
    canvas: 'var(--color-surface-page)', ink: 'var(--color-ink)', mid: 'var(--color-ink-muted)', muted: 'var(--color-ink-muted)',
    glass: 'rgba(255,255,255,0.74)', card: 'var(--color-surface)', border: 'var(--color-hairline)',
    // Lazy getters: resolved at render-time access (SVG attrs + `${color}AA` alpha
    // concatenation need real computed colors, not 'var()' strings).
    get faint() { return cssVar('--color-ink-muted', 'var(--color-ink-muted)'); },
    get line() { return cssVar('--color-hairline', '#EEF1F7'); },
    get blue() { return cssVar('--color-primary', 'var(--color-primary)'); },
    get blueBright() { return cssVar('--color-primary', 'var(--color-primary)'); },
    get violet() { return cssVar('--color-primary', '#6C5CE7'); },
    get violetBright() { return cssVar('--color-primary-hover', '#8A7BFF'); },
    get amber() { return cssVar('--color-brand-amber', 'var(--color-brand-amber)'); },
    get amberDeep() { return cssVar('--color-brand-amber-deep', 'var(--color-brand-amber-deep)'); },
    get green() { return cssVar('--color-success', 'var(--color-success)'); },
    get red() { return cssVar('--color-danger', 'var(--color-danger)'); },
};
const AUR = GRADIENT;

const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const inrShort = (n) => {
    n = n || 0;
    if (n >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr';
    if (n >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L';
    return '₹' + Math.round(n).toLocaleString('en-IN');
};

// Real PayrollRunStatus values (see backend PayrollRunStatus.java) — 'PROCESSED' and
// 'LOCKED' never existed there; this used to map a status the FSM never emits, so
// every run (including a genuinely PAID one) fell through to the "in progress" color.
const RUN_STATUS_LABEL = {
    DRAFT: 'Draft', ATTENDANCE_REVIEW: 'Attendance Review', ATTENDANCE_LOCKED: 'Attendance Locked',
    PROCESSING: 'Processing', COMPUTED: 'Computed', MANAGER_REVIEW: 'Manager Review',
    APPROVED: 'Approved', PAYMENT_INITIATED: 'Payment Initiated', PAID: 'Paid',
};

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.07 } } };
const rise = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } } };

/* ── Frosted card ─────────────────────────────────────────────────────────── */
const Card = ({ children, hairline, glow, onClick, style = {}, hover = false }) => (
    <Motion.div
        variants={rise}
        whileHover={hover ? { y: -4, boxShadow: '0 22px 50px -16px rgba(11,27,51,0.22)' } : undefined}
        onClick={onClick}
        style={{
            position: 'relative', background: T.card, border: `1px solid ${T.border}`,
            borderRadius: 20, padding: '22px 24px', overflow: 'hidden',
            boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 12px 30px -22px rgba(11,27,51,0.25)',
            cursor: onClick ? 'pointer' : 'default', ...style,
        }}
    >
        {hairline && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: AUR }} />}
        {glow && <div style={{ position: 'absolute', top: -60, right: -60, width: 160, height: 160, borderRadius: '50%', background: glow, filter: 'blur(48px)', opacity: 0.5, pointerEvents: 'none' }} />}
        {children}
    </Motion.div>
);

const Skel = ({ w = '100%', h = 16, r = 8, style }) => (
    <span style={{ display: 'inline-block', width: w, height: h, borderRadius: r, background: 'linear-gradient(90deg,var(--color-surface-sunken) 25%,var(--color-hairline) 37%,var(--color-surface-sunken) 63%)', backgroundSize: '400% 100%', animation: 'acShimmer 1.3s ease infinite', ...style }} />
);

const LABEL = { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: T.faint };
const VALUE = { fontFamily: DISP, fontWeight: 700, color: T.ink, letterSpacing: '-0.02em' };

const TrendChip = ({ trend, children }) => {
    const up = trend === 'UP', down = trend === 'DOWN';
    const c = up ? T.green : down ? T.amberDeep : T.muted;
    const bg = up ? 'rgba(15,164,127,0.1)' : down ? 'rgba(237,123,47,0.1)' : 'rgba(100,116,139,0.1)';
    const Icon = up ? TrendingUp : down ? TrendingDown : Minus;
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 99, background: bg, color: c, fontSize: '0.8rem', fontWeight: 700 }}>
            <Icon size={13} /> {children}
        </span>
    );
};

export default function Dashboard() {
    const navigate = useNavigate();
    const { isMobile, isTablet } = useBreakpoint();

    // World chart palette, resolved inside render (SVG fill attrs can't take 'var()').
    const DONUT = [chartColor(1, 'var(--color-primary)'), chartColor(2, '#6C5CE7'), chartColor(3, 'var(--color-brand-amber)'), chartColor(4, 'var(--color-success)'), chartColor(5, 'var(--color-primary)'), chartColor(6, 'var(--color-brand-amber-deep)')];

    const [loading, setLoading] = useState(true);
    const [refreshTrick, setRefreshTrick] = useState(0);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [lastUpdatedText, setLastUpdatedText] = useState('');

    const [stats, setStats] = useState(null);
    const [attendanceData, setAttendanceData] = useState([]);
    const [departmentData, setDepartmentData] = useState([]);
    const [recentPayRuns, setRecentPayRuns] = useState([]);
    const [payTrend, setPayTrend] = useState([]);

    const [anomalyData, setAnomalyData] = useState(null);
    const [predictionData, setPredictionData] = useState(null);
    const [aiLoading, setAiLoading] = useState(true);
    // "Inside the forecast" proof modal (methodology, waterfall, per-employee math)
    const [showForecastProof, setShowForecastProof] = useState(false);

    useEffect(() => {
        const fetchDashboardData = async () => {
            setLoading(true);
            try {
                const response = await api.get('/admin/dashboard/stats');
                if (response.data) {
                    const {
                        totalEmployees, totalDepartments, monthlyPayroll, monthlyPayrollPeriod, pendingApprovals,
                        recentPayRuns: runs, attendanceSummary, attendance, departmentWiseHeadcount,
                    } = response.data;

                    // attendanceSummary is aggregated over the last SYNCED payroll run (see
                    // DashboardController) — present/absent are day-counts across the run's
                    // cycle, not a literal "today" snapshot; "total" is total working days.
                    let attRate = 0, present = 0, absent = 0, paidLeave = 0, total = 0;
                    if (attendanceSummary && attendanceSummary.total > 0) {
                        total = attendanceSummary.total;
                        present = (attendanceSummary.present || 0) + (attendanceSummary.late || 0);
                        absent = attendanceSummary.absent || 0;
                        // "Absent" (paid leave, status A) — the gap between present+LOP and
                        // total working days that the card previously never showed, so the
                        // numbers looked broken to anyone who tried to add them up by hand
                        // (found 2026-09-01: 130 present + 14 LOP != 161 total, silently
                        // missing 17 paid-leave days).
                        paidLeave = attendanceSummary.paidLeave || 0;
                        attRate = (present / total) * 100;
                    }

                    setStats({
                        totalEmployees: totalEmployees || 0,
                        totalDepartments: totalDepartments || 0,
                        monthlyPayroll: monthlyPayroll || 0,
                        monthlyPayrollPeriod: monthlyPayrollPeriod || null,
                        pendingApprovals: pendingApprovals || 0,
                        attRate, present, absent, paidLeave, total,
                        attendancePeriod: attendanceSummary?.period || null,
                        // QA bug found 2026-08-21 (UAT, Final Phase): this card used to show
                        // an in-progress sync's numbers identically to a confirmed/locked
                        // result — the period label was correct, but nothing said the data
                        // was still being reviewed. See DashboardController's fix.
                        attendanceProvisional: !!attendanceSummary?.provisional,
                        previousAttendanceRate: attendanceSummary?.previousRate ?? null,
                        previousAttendancePeriod: attendanceSummary?.previousPeriod || null,
                        previousPeriodGapMonths: attendanceSummary?.previousPeriodGapMonths ?? 0,
                    });

                    if (attendance) setAttendanceData(attendance);
                    if (departmentWiseHeadcount) setDepartmentData(departmentWiseHeadcount.map(d => ({ name: d.department, value: d.count })));
                    if (runs) {
                        const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
                        const monthIdx = (m) => MONTHS.indexOf(String(m || '').trim().toLowerCase());
                        const formattedRuns = runs.map(r => ({
                            id: r.id,
                            period: `${r.month} ${r.year}`,
                            month: r.month,
                            year: r.year,
                            rawStatus: r.status,
                            status: RUN_STATUS_LABEL[r.status] || r.status,
                            date: r.processedAt ? formatDate(r.processedAt, {}, 'en-GB') : 'Not Processed',
                            amountNum: r.totalNetPay || 0,
                            amount: inr(r.totalNetPay || 0),
                        }));
                        setRecentPayRuns(formattedRuns);
                        // Trend chart: sort strictly by pay period (year, then month) ascending
                        // so the X-axis reads oldest → newest regardless of API order.
                        const trend = [...formattedRuns]
                            .sort((a, b) => (a.year - b.year) || (monthIdx(a.month) - monthIdx(b.month)))
                            .slice(-6)
                            .map(r => ({ name: (r.month || '').slice(0, 3), value: r.amountNum }));
                        setPayTrend(trend);
                    }
                    let nextPayPeriod = response.data.nextPayPeriod;
                    if (!nextPayPeriod && runs && runs.length > 0) {
                        // Fallback: derive from latest paid run
                        const paidRun = runs.find(r => r.status === 'PAID') || runs[0];
                        if (paidRun && paidRun.month && paidRun.year) {
                            const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
                            const idx = MONTHS.indexOf(String(paidRun.month).trim().toLowerCase());
                            if (idx !== -1) {
                                const nextIdx = (idx + 1) % 12;
                                const nextYr = nextIdx === 0 ? paidRun.year + 1 : paidRun.year;
                                const capitalized = MONTHS[nextIdx].charAt(0).toUpperCase() + MONTHS[nextIdx].slice(1);
                                nextPayPeriod = { month: capitalized, year: nextYr };
                            }
                        }
                    }
                    fetchAIData(nextPayPeriod);
                }
            } catch (error) {
                console.error('Failed to fetch dashboard data', error);
                fetchAIData(null);
            } finally {
                setLoading(false);
            }
        };

        const fetchAIData = async (nextPeriod) => {
            setAiLoading(true);
            try {
                let targetMonth, targetYear;
                if (nextPeriod?.month && nextPeriod?.year) {
                    targetMonth = nextPeriod.month;
                    targetYear = nextPeriod.year;
                } else {
                    let nextDate = new Date();
                    nextDate.setMonth(nextDate.getMonth() + 1);
                    targetMonth = nextDate.toLocaleString('default', { month: 'long' });
                    targetYear = nextDate.getFullYear();
                }

                const [anomalies, prediction] = await Promise.all([
                    api.get(`/admin/ai/anomalies?month=${targetMonth}&year=${targetYear}`),
                    api.get(`/admin/ai/predict-payroll?month=${targetMonth}&year=${targetYear}`),
                ]);
                if (anomalies.data) setAnomalyData(anomalies.data);
                if (prediction.data) setPredictionData(prediction.data);
            } catch (error) {
                console.error('Failed to fetch AI data', error);
            } finally {
                setAiLoading(false);
            }
        };

        fetchDashboardData();
        setLastUpdated(new Date());
    }, [refreshTrick]);

    useEffect(() => {
        const interval = setInterval(() => setRefreshTrick(p => p + 1), 60000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (!lastUpdated) return;
        const update = () => {
            const diff = Math.floor((Date.now() - lastUpdated.getTime()) / 1000);
            if (diff < 60) setLastUpdatedText('just now');
            else if (diff < 3600) setLastUpdatedText(`${Math.floor(diff / 60)} min ago`);
            else setLastUpdatedText(`${Math.floor(diff / 3600)}h ago`);
        };
        update();
        const t = setInterval(update, 30000);
        return () => clearInterval(t);
    }, [lastUpdated]);

    const actions = [
        { label: 'Run Payroll', Icon: PlayCircle, color: T.green, to: '/admin/payroll-run' },
        { label: 'Add Employee', Icon: UserPlus, color: T.blue, to: '/employees' },
        { label: 'Approvals', Icon: CheckCircle2, color: T.amber, to: '/approvals' },
        { label: 'Reports', Icon: Download, color: T.violet, to: '/reports' },
    ];

    // Month-over-month attendance trend vs the previous locked/PAID cycle. Only
    // shown against a confirmed current period — a still-syncing run has nothing
    // meaningful to compare yet (see DashboardController's previousRate gating).
    let attendanceTrend = null;
    if (!stats?.attendanceProvisional && stats?.previousAttendanceRate != null) {
        const diff = (stats.attRate ?? 0) - stats.previousAttendanceRate;
        const gap = stats.previousPeriodGapMonths ?? 0;
        // Without this, comparing to whatever locked period happened to have synced
        // attendance (skipping any unsynced months in between) reads exactly like a
        // normal adjacent-month trend — "+4.9pts vs July 2026" looked like standard
        // month-over-month progress even when August had no data at all (found
        // 2026-08-26). Spell out the gap instead of hiding it.
        attendanceTrend = {
            direction: Math.abs(diff) < 0.5 ? 'FLAT' : diff > 0 ? 'UP' : 'DOWN',
            text: `${diff > 0 ? '+' : ''}${diff.toFixed(1)}pts vs ${stats.previousAttendancePeriod}`
                + (gap > 0 ? ` (${gap} month${gap > 1 ? 's' : ''} skipped — no synced data)` : ''),
        };
    }

    const kpis = [
        {
            // Scoped to the same last-synced payroll run as the Attendance card below (see
            // DashboardController) — not today's live roster, so a mid-cycle new joiner
            // doesn't inflate this ahead of what the attendance/payroll figures on this same
            // card actually cover. The period label makes that scope explicit instead of
            // silently reading like a real-time headcount.
            label: 'Total Workforce', value: stats?.totalEmployees ?? 0,
            sub: `${stats?.totalDepartments ?? 0} departments${stats?.attendancePeriod ? ` · ${stats.attendancePeriod}` : ''}`,
            Icon: Users, color: T.blue,
        },
        {
            label: stats?.attendancePeriod
                ? `Attendance · ${stats.attendancePeriod}${stats.attendanceProvisional ? ' (syncing)' : ''}`
                : 'Attendance · Last Payroll Run',
            value: stats?.attRate ?? 0, format: (n) => `${Math.round(n)}%`,
            // present/absent/total are summed ACROSS every employee's working-days for the
            // cycle (e.g. 119 of 126 = 6 employees x ~21 working days each) — not a literal
            // day-count within the month. Spelling out "of {total}" makes that scale explicit
            // instead of reading like an impossible >31-day count for one calendar month
            // (user question 2026-08-26: "why 119 present days for July?").
            sub: stats?.attendanceProvisional
                ? `${stats?.present ?? 0} of ${stats?.total ?? 0} working-days present so far · not yet reviewed`
                : `${stats?.present ?? 0} of ${stats?.total ?? 0} working-days present (team total) · ${stats?.paidLeave ?? 0} absent (paid leave) · ${stats?.absent ?? 0} LOP-days`,
            Icon: CalendarCheck, color: stats?.attendanceProvisional ? T.amber : T.green,
            trend: attendanceTrend,
        },
        { label: 'Pending Approvals', value: stats?.pendingApprovals ?? 0, sub: 'awaiting action', Icon: ShieldAlert, color: T.amber },
    ];

    const pred = predictionData;
    const predTrend = pred?.comparedToLastMonth?.trend;
    const predSignals = pred ? [
        { label: 'Probation ends', count: pred.employeesCompletingProbation?.length ?? 0, Icon: GraduationCap, color: T.violet },
        { label: 'High LOP risk', count: pred.highLopRiskEmployees?.length ?? 0, Icon: AlertTriangle, color: T.amberDeep },
    ] : [];

    return (
        <div style={{ position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem', minHeight: 'calc(100vh - 52px)', background: T.canvas, fontFamily: "'Inter', sans-serif", overflow: 'hidden' }}>
            <style>{`
                @keyframes acShimmer { 0%{background-position:100% 0} 100%{background-position:-100% 0} }
                @keyframes acPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.45;transform:scale(.82)} }
                @keyframes acSpin { to { transform: rotate(360deg) } }
                .acSpin { animation: acSpin 0.9s linear infinite; }
            `}</style>

            {/* Aurora backdrop */}
            <div style={{ position: 'absolute', top: -160, left: '8%', width: 520, height: 520, borderRadius: '50%', background: 'radial-gradient(circle, rgba(108,92,231,0.18), transparent 65%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: -120, right: '4%', width: 480, height: 480, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,166,35,0.16), transparent 65%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: 120, left: '38%', width: 420, height: 420, borderRadius: '50%', background: 'radial-gradient(circle, rgba(27,111,194,0.12), transparent 65%)', filter: 'blur(20px)', pointerEvents: 'none' }} />

            <div style={{ position: 'relative', maxWidth: 1380, margin: '0 auto' }}>

                {/* ── Header ───────────────────────────────────────────────────── */}
                <Motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 99, background: 'rgba(108,92,231,0.1)', color: T.violet, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                                <Sparkles size={13} /> Intelligence Console
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: T.green, fontWeight: 700 }}>
                                <span style={{ width: 8, height: 8, borderRadius: 99, background: T.green, animation: 'acPulse 2s infinite ease-in-out' }} /> Live
                            </span>
                        </div>
                        <h1 style={{ ...VALUE, fontSize: '2.1rem', margin: '12px 0 4px' }}>Admin Dashboard</h1>
                        <p style={{ color: T.muted, fontSize: '0.9rem', margin: 0 }}>
                            Workforce, payroll & predictive oversight.
                            {lastUpdatedText && <span style={{ marginLeft: 10, color: T.faint }}>Updated {lastUpdatedText}</span>}
                        </p>
                    </div>
                    <Motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} onClick={() => setRefreshTrick(p => p + 1)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', borderRadius: 12, border: `1px solid ${T.border}`, background: 'var(--color-surface)', cursor: 'pointer', fontSize: '0.85rem', color: T.mid, fontWeight: 600, boxShadow: '0 1px 4px rgba(11,27,51,0.06)' }}>
                        <RefreshCw size={15} className={loading ? 'acSpin' : ''} /> {loading ? 'Refreshing…' : 'Refresh'}
                    </Motion.button>
                </Motion.header>

                {/* ── Quick actions ────────────────────────────────────────────── */}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
                    {actions.map(a => (
                        <Motion.button key={a.label} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} onClick={() => navigate(a.to)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 16px', borderRadius: 12, border: `1px solid ${T.border}`, background: 'var(--color-surface)', cursor: 'pointer', fontSize: '0.85rem', color: T.ink, fontWeight: 600, boxShadow: '0 1px 3px rgba(11,27,51,0.05)' }}>
                            <span style={{ display: 'inline-flex', width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', background: `${a.color}18`, color: a.color }}><a.Icon size={15} /></span>
                            {a.label}
                        </Motion.button>
                    ))}
                </div>

                <Motion.div variants={stagger} initial="hidden" animate="visible">

                    {/* ── Payroll Command hero ─────────────────────────────────── */}
                    <Card hairline glow="rgba(108,92,231,0.5)" style={{ marginBottom: 18, padding: '26px 30px' }}>
                        <NeuralAccent opacity={0.05} stroke={T.violet} dot={T.amber} />
                        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 30, flexWrap: 'wrap' }}>
                            <div style={{ minWidth: 250 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL }}>
                                    <Wallet size={15} color={T.violet} />
                                    {stats?.monthlyPayrollPeriod ? `Monthly Payroll · ${stats.monthlyPayrollPeriod} (Paid)` : 'Monthly Payroll · No Paid Run Yet'}
                                </div>
                                <div style={{ ...VALUE, fontFamily: MONO, fontSize: '3rem', lineHeight: 1.05, margin: '12px 0 12px' }}>
                                    {loading ? <Skel w={260} h={46} /> : <CountUp value={stats?.monthlyPayroll || 0} duration={1100} format={inr} />}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                    {predTrend && !aiLoading && (
                                        <TrendChip trend={predTrend}>
                                            {predTrend === 'UP' ? 'Up' : predTrend === 'DOWN' ? 'Down' : 'Flat'} {inrShort(pred?.comparedToLastMonth?.difference || 0)} next month
                                        </TrendChip>
                                    )}
                                    <Motion.button whileHover={{ x: 3 }} onClick={() => navigate('/admin/payroll-run')}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 99, background: AUR, color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', boxShadow: '0 8px 20px -6px rgba(108,92,231,0.5)' }}>
                                        Run payroll <ArrowRight size={14} />
                                    </Motion.button>
                                </div>
                            </div>
                            {/* mini payroll trend */}
                            <div style={{ flex: '1 1 280px', maxWidth: 420, height: 96 }}>
                                {loading ? <Skel w="100%" h={90} r={14} /> : payTrend.length > 1 ? (
                                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                                        <AreaChart data={payTrend} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
                                            <defs>
                                                <linearGradient id="acTrend" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor={T.violet} stopOpacity={0.34} />
                                                    <stop offset="100%" stopColor={T.violet} stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <RTooltip formatter={(v) => inr(v)} contentStyle={{ borderRadius: 10, border: `1px solid ${T.border}`, fontSize: 12 }} labelStyle={{ color: T.muted }} />
                                            <Area type="monotone" dataKey="value" stroke={T.violet} strokeWidth={2.4} fill="url(#acTrend)" dot={{ r: 3, fill: T.violet }} />
                                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: T.faint }} />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.faint, fontSize: '0.82rem', border: `1px dashed ${T.border}`, borderRadius: 14 }}>
                                        Trend builds as pay runs accumulate
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>

                    {/* ── KPI rail ─────────────────────────────────────────────── */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 18 }}>
                        {kpis.map(k => (
                            <Card key={k.label} hover hairline={false} style={{ padding: '20px 22px' }}>
                                <div style={{ position: 'absolute', top: 0, left: 0, width: 3, height: '100%', background: k.color, opacity: 0.85 }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <div>
                                        <div style={LABEL}>{k.label}</div>
                                        <div style={{ ...VALUE, fontSize: '2rem', marginTop: 8 }}>
                                            {loading ? <Skel w={70} h={30} /> : <CountUp value={k.value} format={k.format || ((n) => n)} />}
                                        </div>
                                        <div style={{ fontSize: '0.78rem', color: T.faint, marginTop: 4 }}>{k.sub}</div>
                                        {!loading && k.trend && (
                                            <div style={{ marginTop: 8 }}>
                                                <TrendChip trend={k.trend.direction}>{k.trend.text}</TrendChip>
                                            </div>
                                        )}
                                    </div>
                                    <span style={{ display: 'inline-flex', width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', background: `${k.color}15`, color: k.color }}><k.Icon size={19} /></span>
                                </div>
                            </Card>
                        ))}
                    </div>

                    {/* ── Attendance + Department ──────────────────────────────── */}
                    <div style={{ display: 'grid', gridTemplateColumns: (isMobile || isTablet) ? '1fr' : 'minmax(0,2fr) minmax(0,1fr)', gap: 18, marginBottom: 18 }}>
                        <Card hover style={{ display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, marginBottom: 18 }}>
                                <CalendarCheck size={15} color={T.blue} />
                                {stats?.attendancePeriod ? `Attendance by Dept · ${stats.attendancePeriod}` : 'Attendance by Dept · Last Payroll Run'}
                            </div>
                            {loading ? <Skel w="100%" h={300} r={14} /> : attendanceData.length === 0 ? (
                                <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.faint, fontSize: '0.85rem', border: `1px dashed ${T.border}`, borderRadius: 14 }}>
                                    No synced attendance yet for any payroll run
                                </div>
                            ) : (
                                <DeptAttendanceChart
                                    data={attendanceData}
                                    colors={{ blue: T.blue, amber: T.amber, red: T.red, faint: T.faint, mid: T.mid, line: T.line, border: T.border }}
                                />
                            )}
                        </Card>

                        <Card hover>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, marginBottom: 6 }}>
                                <Building2 size={15} color={T.violet} />
                                {stats?.attendancePeriod ? `Headcount by Dept · ${stats.attendancePeriod}` : 'Headcount by Dept · Last Payroll Run'}
                            </div>
                            {loading ? (
                                <div style={{ display: 'flex', justifyContent: 'center', padding: '30px 0' }}><Skel w={150} h={150} r={999} /></div>
                            ) : departmentData.length === 0 ? (
                                <div style={{ textAlign: 'center', color: T.faint, padding: '50px 0' }}>No departments found</div>
                            ) : (
                                <>
                                    <ResponsiveContainer width="100%" height={186} minWidth={0} minHeight={0}>
                                        <PieChart>
                                            <Pie data={departmentData} cx="50%" cy="50%" innerRadius={56} outerRadius={80} paddingAngle={4} dataKey="value" stroke="none">
                                                {departmentData.map((e, i) => <Cell key={e.name} fill={DONUT[i % DONUT.length]} />)}
                                            </Pie>
                                            <RTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${T.border}`, fontSize: 12 }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', justifyContent: 'center', marginTop: 12 }}>
                                        {departmentData.map((d, i) => (
                                            <span key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', color: T.muted }}>
                                                <span style={{ width: 8, height: 8, borderRadius: 99, background: DONUT[i % DONUT.length] }} />
                                                {d.name} <strong style={{ color: T.ink, fontFamily: MONO }}>{d.value}</strong>
                                            </span>
                                        ))}
                                    </div>
                                </>
                            )}
                        </Card>
                    </div>

                    {/* ── AI row: Predictive Intelligence + Anomaly Radar ──────── */}
                    <div style={{ display: 'grid', gridTemplateColumns: (isMobile || isTablet) ? '1fr' : 'minmax(0,1.35fr) minmax(0,1fr)', gap: 18, marginBottom: 18 }}>

                        {/* Predictive */}
                        <Card hairline glow="rgba(27,111,194,0.45)">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, marginBottom: 16 }}>
                                <Sparkles size={15} color={T.violet} /> Predictive Intelligence · Next Cycle
                            </div>
                            {aiLoading ? (
                                <><Skel w={220} h={44} /><div style={{ height: 12 }} /><Skel w="100%" h={60} r={12} /></>
                            ) : !pred ? (
                                <div style={{ textAlign: 'center', color: T.faint, padding: '40px 0' }}>Predictions unavailable.</div>
                            ) : (
                                <>
                                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
                                        <div>
                                            <div style={{ fontSize: '0.76rem', color: T.faint, fontWeight: 600 }}>Forecast · {pred.month} {pred.year}</div>
                                            <div style={{ ...VALUE, fontFamily: MONO, fontSize: '2.3rem', lineHeight: 1.1 }}>
                                                <CountUp value={pred.predictedTotalNetPay || 0} duration={1000} format={inr} />
                                            </div>
                                        </div>
                                        <TrendChip trend={predTrend}>
                                            {predTrend === 'UP' ? 'Higher' : predTrend === 'DOWN' ? 'Lower' : 'Flat'} by {inrShort(pred.comparedToLastMonth?.difference || 0)}
                                        </TrendChip>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2,1fr)', gap: 12 }}>
                                        {predSignals.map(s => (
                                            <div key={s.label} style={{ border: `1px solid ${T.border}`, borderRadius: 14, padding: '14px 12px', background: 'var(--color-surface-sunken)' }}>
                                                <span style={{ display: 'inline-flex', width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', background: `${s.color}16`, color: s.color, marginBottom: 8 }}><s.Icon size={15} /></span>
                                                <div style={{ ...VALUE, fontSize: '1.5rem' }}>{s.count}</div>
                                                <div style={{ fontSize: '0.74rem', color: T.muted, fontWeight: 600 }}>{s.label}</div>
                                            </div>
                                        ))}
                                    </div>
                                    {pred.highLopRiskEmployees?.length > 0 && (
                                        <div style={{ marginTop: 16, borderTop: `1px solid ${T.line}`, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {[...(pred.highLopRiskEmployees || []).slice(0, 2).map(e => ({ name: e.employeeName, note: `${e.avgLopDays} avg LOP days`, amt: e.avgLopDeduction }))]
                                                .map((e, i) => (
                                                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                                                    <span style={{ color: T.ink, fontWeight: 600 }}>{e.name} <span style={{ color: T.faint, fontWeight: 400 }}>· {e.note}</span></span>
                                                    <span style={{ color: T.amberDeep, fontFamily: MONO, fontWeight: 600 }}>−{inrShort(e.amt)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {/* Proof affordance — the skeptic's tap target */}
                                    <button
                                        onClick={() => setShowForecastProof(true)}
                                        style={{ marginTop: 14, width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '10px 14px', borderRadius: 12, border: '1px solid rgba(108,92,231,0.35)', background: 'rgba(108,92,231,0.07)', color: T.violet, fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', fontFamily: 'inherit' }}
                                    >
                                        <Sparkles size={14} /> See how this forecast is computed <ChevronRight size={14} />
                                    </button>
                                </>
                            )}
                        </Card>

                        {/* Anomaly Radar */}
                        <Card hover>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, marginBottom: 16 }}>
                                <ShieldAlert size={15} color={T.red} /> Anomaly Radar · This Month
                            </div>
                            {aiLoading ? (
                                <Skel w="100%" h={120} r={12} />
                            ) : !anomalyData ? (
                                <div style={{ textAlign: 'center', color: T.faint, padding: '40px 0' }}>Detection unavailable.</div>
                            ) : anomalyData.totalAnomalies === 0 ? (
                                <div style={{ textAlign: 'center', padding: '34px 16px', color: T.green, background: 'rgba(15,164,127,0.07)', border: '1px solid rgba(15,164,127,0.2)', borderRadius: 16 }}>
                                    <CheckCircle2 size={38} style={{ marginBottom: 8 }} />
                                    <div style={{ ...VALUE, fontSize: '1.05rem', color: T.green }}>All Clear</div>
                                    <div style={{ fontSize: '0.84rem', marginTop: 2, color: T.muted }}>No anomalies this month.</div>
                                </div>
                            ) : (
                                <>
                                    <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
                                        <div style={{ flex: 1, padding: '12px', borderRadius: 14, background: 'rgba(229,72,77,0.08)', border: '1px solid rgba(229,72,77,0.2)', textAlign: 'center' }}>
                                            <div style={{ ...VALUE, fontSize: '1.7rem', color: T.red }}>{anomalyData.criticalCount}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--color-danger-text)', fontWeight: 700, textTransform: 'uppercase' }}>Critical</div>
                                        </div>
                                        <div style={{ flex: 1, padding: '12px', borderRadius: 14, background: 'rgba(245,166,35,0.1)', border: '1px solid rgba(245,166,35,0.25)', textAlign: 'center' }}>
                                            <div style={{ ...VALUE, fontSize: '1.7rem', color: T.amberDeep }}>{anomalyData.warningCount}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--color-warning-text)', fontWeight: 700, textTransform: 'uppercase' }}>Warnings</div>
                                        </div>
                                    </div>
                                    <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 4 }}>
                                        {anomalyData.anomalies.map((a, i) => (
                                            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, padding: '11px 13px', borderRadius: 12, border: `1px solid ${T.border}`, background: 'var(--color-surface-sunken)' }}>
                                                <div>
                                                    <div style={{ fontWeight: 700, color: T.ink, fontSize: '0.86rem' }}>{a.employeeName}</div>
                                                    <div style={{ fontSize: '0.76rem', color: T.muted, fontWeight: 600 }}>{a.anomalyType}</div>
                                                    <div style={{ fontSize: '0.76rem', color: T.faint, marginTop: 2 }}>{a.description}</div>
                                                </div>
                                                <span style={{ flexShrink: 0, fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.04em', padding: '3px 9px', borderRadius: 99, background: a.severity === 'CRITICAL' ? 'rgba(229,72,77,0.12)' : 'rgba(245,166,35,0.14)', color: a.severity === 'CRITICAL' ? T.red : T.amberDeep }}>
                                                    {a.severity}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </Card>
                    </div>

                    {/* ── Recent pay runs ──────────────────────────────────────── */}
                    <Card hover>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL }}>
                                <Wallet size={15} color={T.blue} /> Recent Pay Runs
                            </div>
                            <button onClick={() => navigate('/payroll')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', color: T.blue, fontWeight: 600, fontSize: '0.82rem' }}>
                                View all <ArrowUpRight size={14} />
                            </button>
                        </div>
                        {loading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{[1, 2, 3].map(i => <Skel key={i} w="100%" h={52} r={12} />)}</div>
                        ) : recentPayRuns.length === 0 ? (
                            <div style={{ textAlign: 'center', color: T.faint, padding: '34px 0' }}>No recent pay runs found.</div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {recentPayRuns.map((run, idx) => {
                                    // PAID is the only terminal/completed state in the real FSM
                                    // (see PayrollRunStatus.java) — everything else is still moving.
                                    const sc = run.rawStatus === 'PAID' ? T.green : T.amberDeep;
                                    return (
                                        <Motion.div key={run.id ?? run.period ?? idx} whileHover={{ x: 3 }} onClick={() => navigate('/payroll')}
                                            style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 13, border: `1px solid ${T.border}`, cursor: 'pointer', background: 'var(--color-surface)' }}>
                                            <span style={{ display: 'inline-flex', width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', background: `${sc}14`, color: sc }}><Wallet size={17} /></span>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontWeight: 700, color: T.ink, fontSize: '0.9rem' }}>Pay Run · {run.period}</div>
                                                <div style={{ fontSize: '0.76rem', color: T.faint }}>{run.date}</div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontFamily: MONO, fontWeight: 700, color: T.ink }}>{run.amount}</div>
                                                <span style={{ display: 'inline-block', marginTop: 3, fontSize: '0.68rem', fontWeight: 700, padding: '2px 9px', borderRadius: 99, background: `${sc}14`, color: sc }}>{run.status}</span>
                                            </div>
                                            <ChevronRight size={16} color={T.faint} />
                                        </Motion.div>
                                    );
                                })}
                            </div>
                        )}
                    </Card>

                </Motion.div>
            </div>

            {/* "Inside the forecast" — full methodology, waterfall & per-employee math */}
            {showForecastProof && pred && (
                <ForecastExplainer pred={pred} onClose={() => setShowForecastProof(false)} />
            )}
        </div>
    );
}
