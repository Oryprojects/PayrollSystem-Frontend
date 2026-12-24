import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from 'recharts';
import {
  TrendingUp, CheckCircle, Clock, CreditCard, ArrowUpRight, RefreshCw,
  Eye, EyeOff,
} from 'lucide-react';
import api from '../../services/api';

// ── Brand tokens ─────────────────────────────────────────────────────────────
import { C, fonts, cssVar } from '../../components/ui-kit/tokens';
import CountUp from '../../components/ui-kit/CountUp';
import { formatINR } from '../../utils/formatINR';
import { canonMonth } from '../../utils/monthName';
import { joinMonths } from '../../utils/compensation';
import { buildNetPayChart } from '../../utils/payChart';
import AbsentNote from '../../components/AbsentNote';

const fmt = formatINR;

// ── Animation helpers ────────────────────────────────────────────────────────
const fadeUp = { hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: 'easeOut' } } };
const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.07 } } };

// ── Skeleton ─────────────────────────────────────────────────────────────────
function Sk({ h = 80, r = 12 }) {
  return <div style={{ height: h, borderRadius: r, background: C.sunken, animation: 'sk 1.5s ease-in-out infinite alternate' }} />;
}

// Click + Enter/Space for a clickable card, so it is reachable without a mouse.
const clickable = (onClick) => onClick ? {
  role: 'link', tabIndex: 0, onClick,
  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } },
} : {};

// ── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, icon, color, onClick }) {
  return (
    <Motion.div
      variants={fadeUp}
      whileHover={{ y: -4, boxShadow: '0 18px 48px rgba(0,0,0,0.11)' }}
      whileTap={onClick ? { scale: 0.975 } : {}}
      {...clickable(onClick)}
      aria-label={onClick ? `${label}: ${sub || ''} - open details` : undefined}
      style={{
        flex: '1 1 165px', minWidth: 155,
        background: C.white, borderRadius: 16, padding: '20px 20px 16px',
        border: `1px solid ${C.border}`, position: 'relative', overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default', boxShadow: '0 2px 10px rgba(0,0,0,0.05)',
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: color }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: C.text, lineHeight: 1.1, fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
          <div style={{ fontSize: '0.79rem', color: C.muted, marginTop: 6, fontWeight: 500 }}>{label}</div>
          {sub && <div style={{ fontSize: '0.71rem', color: C.faint, marginTop: 3 }}>{sub}</div>}
        </div>
        <div style={{
          width: 40, height: 40, borderRadius: 11, flexShrink: 0, marginLeft: 10,
          background: `color-mix(in srgb, ${color} 8%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {icon}
        </div>
      </div>
      {onClick && (
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 4, color, fontSize: '0.72rem', fontWeight: 600 }}>
          View details <ArrowUpRight size={10} />
        </div>
      )}
    </Motion.div>
  );
}

// ── Recharts tooltip ──────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  if (payload[0]?.payload?.missing) {
    return (
      <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 16px', fontSize: '0.8rem', boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}>
        <div style={{ fontWeight: 700, color: C.text, marginBottom: 4 }}>{label}</div>
        <div style={{ color: C.muted }}>No payslip for this month</div>
      </div>
    );
  }
  return (
    <div style={{
      background: C.white, border: `1px solid ${C.border}`, borderRadius: 10,
      padding: '10px 16px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', fontSize: '0.8rem',
    }}>
      <div style={{ fontWeight: 700, color: C.text, marginBottom: 6 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
          <div style={{ width: 8, height: 8, borderRadius: 3, background: p.fill }} />
          <span style={{ color: C.muted }}>{p.name}:</span>
          <span style={{ fontWeight: 600, color: C.text }}>{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
// Deep link into My Attendance for a given cycle ("August", 2026) — same month/year the row shows.
const attendancePathFor = (monthName, year) => {
  const m = monthName ? new Date(`${monthName} 1, 2000`).getMonth() + 1 : NaN;
  return m && year ? `/employee/attendance?month=${m}&year=${year}` : '/employee/attendance';
};

// Payslip detail route for a Recent Payslips row (BUG-001); falls back to the list if the period is unreadable.
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const payslipPathFor = (monthName, year) => {
  const m = MONTH_NAMES.indexOf(canonMonth(monthName)) + 1;
  return m && year ? `/employee/payslips/${year}/${m}` : '/employee/payslips';
};

export default function UserDashboard() {
  const navigate      = useNavigate();
  const [stats,       setStats]       = useState(null);
  const [period,      setPeriod]      = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [showSalary,  setShowSalary]  = useState(false);

  const today = new Date();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/employee/dashboard/stats');
      setStats(data);
      // Previously called GET /attendance/period directly — that endpoint is class-gated
      // HR/ADMIN-only (AttendanceSyncController) with no employee-facing override, so this
      // 403'd for every real employee and was silently swallowed by the .catch below,
      // leaving the Salary Day / Pay Period card permanently blank. The stats response
      // above already carries the exact same data (payPeriodInfo — same field names:
      // periodLabel, workingDaysInPeriod, salaryDayFormatted, daysUntilSalary) computed
      // by the same PayPeriodCalculator, and isn't RBAC-blocked. Fixed 2026-08-21.
      setPeriod(data.payPeriodInfo || null);
    } catch {
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 60000);
    return () => clearInterval(interval);
  }, [load]);

  const hour     = today.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const salaryUrgencyColor = (days) => days <= 3 ? C.red : days <= 7 ? C.amber : C.green;

  // BUG-012: the KPI cards share one period (the latest payslip month and that month's attendance); older
  // responses without kpiAttendance fall back to the latest attendance month.
  const att    = stats?.kpiAttendance && Object.keys(stats.kpiAttendance).length ? stats.kpiAttendance : stats?.attendanceThisMonth;
  // Open My Attendance on the same cycle the cards show, not the current calendar month.
  const attPath = attendancePathFor(att?.month, att?.year);
  // The Net Pay card shows the latest payslip's amount, so it opens that payslip (BUG-001); an estimate has no payslip to open.
  const latestSlip = stats?.recentPayslips?.[0];
  const netPayPath = !stats?.netPayPeriod?.estimated && latestSlip ? payslipPathFor(latestSlip.month, latestSlip.year) : '/employee/payslips';
  const netPayLabel = stats?.netPayPeriod?.estimated ? 'estimate' : latestSlip ? `${latestSlip.month} ${latestSlip.year}` : 'latest payslip';
  const attLabel = att?.month && att?.year ? `${att.month} ${att.year}` : 'This month';
  // Denominator must include lopDays too, not just presentDays+paidLeaveDays — omitting
  // it inflated attPct whenever any LOP existed (same bug class found and fixed
  // 2026-09-01 on the admin/HR/manager dashboards).
  // Backend-computed (same helper as My Attendance) — do not recompute here (BUG-001).
  // "Next Salary Day": the oldest pay month still owed when payroll is behind (the cards show the latest payslip, so a calendar date
  // months on would contradict them), otherwise the pay day of the cycle we are in. A date already behind us is overdue.
  const owedMonths = Array.isArray(period?.pendingPayMonths) ? period.pendingPayMonths : [];
  const behind = owedMonths.length > 0 && period?.nextSalaryDayFormatted != null;
  const salaryDayText = behind ? period.nextSalaryDayFormatted : (period?.salaryDayFormatted || period?.salaryDay);
  const salaryDaysUntil = behind ? Number(period.daysUntilNextSalaryDay) : Number(period?.daysUntilSalary);
  const attPct = att?.attendancePercentage != null
    ? Number(att.attendancePercentage).toFixed(1)
    : null;

  // QA bug found 2026-08-21 (UAT, Final Phase): `att` is really "the latest LOCKED
  // cycle" — on day one of a brand-new pay period, that's still last month's fully-
  // present data. The "Current Pay Period" card below labels itself with THIS period
  // but used to show att's present/paid-leave counts unconditionally, showing a full
  // present-day count for a period that had just started and had nothing synced yet.
  // Only treat att's figures as belonging to the current period when its month/year
  // actually match — otherwise the current period genuinely has no synced data, same
  // as the real Attendance page correctly shows.
  const attIsForCurrentPeriod = !!(period && att?.month && att?.year
    && String(att.month) === String(period.month) && String(att.year) === String(period.year));

  // The last six calendar months up to the latest payslip, a month with no payslip kept as an empty slot (see utils/payChart).
  const chartData = buildNetPayChart(stats?.recentPayslips, stats?.grossSalary).map((d) => ({
    ...d,
    missing: d.kind === 'missing',
    barColor: d.kind === 'deductions' ? C.amber : d.kind === 'missing' ? C.border : C.blue,
  }));

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ───────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ marginBottom: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700, color: C.text, fontFamily: fonts.display, letterSpacing: '-0.01em' }}>
            {greeting}{stats?.employeeName ? `, ${stats.employeeName.split(' ')[0]}` : ''} 👋
          </h1>
          <p style={{ margin: '5px 0 0', color: C.muted, fontSize: '0.87rem' }}>
            {loading ? 'Loading your workspace…' : (stats ? `${stats.designation || '—'} · ${stats.department || '—'}` : 'Could not load profile — contact support.')}
          </p>
        </div>
        <Motion.button
          whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
          onClick={load}
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '9px 18px', borderRadius: 10, border: `1px solid ${C.border}`,
            background: C.white, cursor: 'pointer', fontSize: '0.83rem', color: C.muted,
            fontWeight: 500, boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
          }}
        >
          <RefreshCw size={14} /> Refresh
        </Motion.button>
      </Motion.div>

      {/* ── KPI Cards ────────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 28 }}>
          {[1,2,3,4].map(i => <div key={i} style={{ flex: '1 1 165px' }}><Sk h={104} /></div>)}
        </div>
      ) : (
        <Motion.div variants={stagger} initial="hidden" animate="visible"
          style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 28 }}>
          <KpiCard
            label="Present Days" value={att?.presentDays != null
              // a half day makes this 22.5, and the attendance page shows 22.5: keep one decimal then, none for whole days
              ? <CountUp value={att.presentDays} decimals={Number.isInteger(Number(att.presentDays)) ? 0 : 1} /> : '—'}
            sub={attLabel} color={C.green}
            icon={<CheckCircle size={18} color={C.green} />}
            onClick={() => navigate(attPath)}
          />
          <KpiCard
            label="Absent" value={att?.paidLeaveDays ?? '—'}
            sub={att?.lopDays ? `LOP: ${att.lopDays} day${att.lopDays === 1 ? '' : 's'}` : attLabel}
            color={C.violet}
            icon={<Clock size={18} color={C.violet} />}
            onClick={() => navigate(attPath)}
          />
          <KpiCard
            label="Attendance %" value={attPct != null ? `${attPct}%` : '—'}
            sub={attLabel} color={C.blue}
            icon={<TrendingUp size={18} color={C.blue} />}
            onClick={() => navigate(attPath)}
          />

          {/* Net Pay — masked by default for privacy */}
          <Motion.div
            variants={fadeUp}
            whileHover={{ y: -4, boxShadow: '0 18px 48px rgba(0,0,0,0.11)' }}
            style={{
              flex: '1 1 165px', minWidth: 155,
              background: C.white, borderRadius: 16, padding: '20px 20px 16px',
              border: `1px solid ${C.border}`, position: 'relative', overflow: 'hidden',
              boxShadow: '0 2px 10px rgba(0,0,0,0.05)', cursor: 'pointer',
            }}
            {...clickable(() => navigate(netPayPath))}
            aria-label={`Net Pay: ${netPayLabel} - ${stats?.netPayPeriod?.estimated || !latestSlip ? 'view payslips' : 'open this payslip'}`}
          >
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: C.cyan }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: C.text, lineHeight: 1.1, letterSpacing: showSalary ? '-0.02em' : '0.1em' }}>
                  {showSalary ? fmt(stats?.netSalary) : '₹ ••••••'}
                </div>
                <div style={{ fontSize: '0.79rem', color: C.muted, marginTop: 6, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                  Net Pay
                  <button
                    onClick={e => { e.stopPropagation(); setShowSalary(v => !v); }}
                    title={showSalary ? 'Hide salary' : 'Show salary'}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 1, color: C.faint, display: 'flex' }}
                  >
                    {showSalary ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                </div>
                <div style={{ fontSize: '0.71rem', color: C.faint, marginTop: 3 }}>
                  {stats?.netPayPeriod?.estimated
                    ? 'Estimate — no payslip yet'
                    : stats?.recentPayslips?.[0] ? `${stats.recentPayslips[0].month} ${stats.recentPayslips[0].year}` : 'Latest payslip'}
                </div>
              </div>
              <div style={{
                width: 40, height: 40, borderRadius: 11, flexShrink: 0, marginLeft: 10,
                background: `color-mix(in srgb, ${C.cyan} 8%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <CreditCard size={18} color={C.cyan} />
              </div>
            </div>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 4, color: C.cyan, fontSize: '0.72rem', fontWeight: 600 }}>
              {!stats?.netPayPeriod?.estimated && latestSlip ? 'View this payslip' : 'View payslips'} <ArrowUpRight size={10} />
            </div>
          </Motion.div>
        </Motion.div>
      )}

      {/* ── Salary Day + Pay Period ───────────────────── */}
      {!loading && period && (
        <Motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.38 }}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(270px,1fr))', gap: 20, marginBottom: 28 }}
        >
          {/* Salary day countdown */}
          <div style={{
            background: C.navy,
            borderRadius: 16, padding: '22px 26px', color: 'rgba(255,255,255,0.95)', position: 'relative', overflow: 'hidden',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          }}>
            <div style={{ position: 'absolute', top: -10, right: -10, fontSize: '5rem', opacity: 0.05 }}>💰</div>
            <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.65)', fontWeight: 600, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Next Salary Day
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: 14 }} data-testid="next-salary-day">
              {salaryDayText}
            </div>
            {salaryDaysUntil < 0 ? (
              <span data-testid="salary-overdue" style={{
                background: `color-mix(in srgb, ${C.red} 16%, transparent)`, color: C.red,
                padding: '5px 14px', borderRadius: 24, fontWeight: 700, fontSize: '0.88rem',
                border: `1px solid color-mix(in srgb, ${C.red} 30%, transparent)`,
              }}>
                ⚠ {-salaryDaysUntil} day{salaryDaysUntil === -1 ? '' : 's'} overdue
              </span>
            ) : salaryDaysUntil > 0 ? (
              <span style={{
                background: `color-mix(in srgb, ${salaryUrgencyColor(salaryDaysUntil)} 13%, transparent)`,
                color: salaryUrgencyColor(salaryDaysUntil),
                padding: '5px 14px', borderRadius: 24, fontWeight: 700, fontSize: '0.88rem',
                border: `1px solid color-mix(in srgb, ${salaryUrgencyColor(salaryDaysUntil)} 27%, transparent)`,
              }}>
                ⏳ {salaryDaysUntil} day{salaryDaysUntil === 1 ? '' : 's'} to go
              </span>
            ) : (
              <span style={{ background: `color-mix(in srgb, ${C.green} 20%, transparent)`, color: C.green, padding: '5px 14px', borderRadius: 24, fontWeight: 700 }}>
                🎉 Salary day is today!
              </span>
            )}
            {/* Payroll behind: the cards above show the latest payslip, so say which months have none yet and why. */}
            {Array.isArray(period.pendingPayMonths) && period.pendingPayMonths.length > 0 && (
              <div data-testid="payroll-behind" style={{
                marginTop: 14, padding: '10px 14px', borderRadius: 12, fontSize: '0.84rem', lineHeight: 1.45,
                background: `color-mix(in srgb, ${C.amber} 16%, transparent)`, color: C.amber,
                border: `1px solid color-mix(in srgb, ${C.amber} 35%, transparent)`,
              }}>
                Salary for <b>{joinMonths(period.pendingPayMonths)}</b> hasn&apos;t been processed yet, so
                {latestSlip ? <> your latest payslip is {latestSlip.month} {latestSlip.year}.</> : <> there is no payslip for {period.pendingPayMonths.length === 1 ? 'it' : 'them'} yet.</>}
              </div>
            )}
          </div>

          {/* Pay period stats */}
          <div style={{
            background: C.greenL,
            borderRadius: 16, padding: '22px 26px', border: `1px solid var(--color-success-border)`,
            boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
          }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--color-success-text)', fontWeight: 600, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Current Pay Period
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: C.text, marginBottom: 16 }}>{period.periodLabel}</div>
            <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
              {[
                { label: 'Working Days', value: period.workingDaysInPeriod, color: 'var(--color-success-text)' },
                { label: 'Present So Far', value: attIsForCurrentPeriod ? (stats?.attendanceThisMonth?.presentDays || 0) : '—', color: C.cyan },
                { label: 'Absent', value: attIsForCurrentPeriod ? (stats?.attendanceThisMonth?.paidLeaveDays || 0) : '—', color: C.violet },
              ].map(f => (
                <div key={f.label}>
                  <div style={{ fontSize: '1.8rem', fontWeight: 800, color: f.color }}>{f.value}</div>
                  <div style={{ fontSize: '0.74rem', color: C.muted, marginTop: 2, fontWeight: 500 }}>{f.label}</div>
                </div>
              ))}
            </div>
            <AbsentNote style={{ marginTop: 10 }} />
            {!attIsForCurrentPeriod && (
              <div style={{ fontSize: '0.71rem', color: C.faint, marginTop: 10 }}>
                Attendance for this period hasn't synced yet.
              </div>
            )}
          </div>
        </Motion.div>
      )}

      {/* ── Main two-column layout ────────────────────── */}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>

        {/* Left: Salary overview */}
        <div style={{ flex: '1 1 560px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22, duration: 0.42 }}
            style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', overflow: 'hidden' }}
          >
            <div style={{ padding: '20px 24px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${C.border}` }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: C.text }}>Salary Overview</h3>
              <button onClick={() => navigate('/employee/payslips')}
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.79rem', color: C.blue, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                View payslips <ArrowUpRight size={12} />
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[1,2,3].map(i => <Sk key={i} h={44} />)}
              </div>
            ) : (
              <>
                {/* Gross / Net hero row — masked by the same showSalary toggle as the
                    Net Pay KPI card above, so scrolling past that card doesn't expose
                    the same figures unmasked here. */}
                <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, borderBottom: `1px solid ${C.border}` }}>
                  <div>
                    <div style={{ fontSize: '0.81rem', color: C.muted, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                      Estimated Net Pay
                      <button
                        onClick={() => setShowSalary(v => !v)}
                        title={showSalary ? 'Hide salary' : 'Show salary'}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: C.faint, display: 'flex' }}
                      >
                        {showSalary ? <EyeOff size={12} /> : <Eye size={12} />}
                      </button>
                    </div>
                    <div style={{ fontSize: '2.2rem', fontWeight: 900, color: C.text, letterSpacing: showSalary ? '-0.02em' : '0.06em' }}>
                      {showSalary ? fmt(stats?.netSalary) : '₹ ••••••'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.81rem', color: C.muted, fontWeight: 500 }}>Gross Salary</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: C.textMid, letterSpacing: showSalary ? 'normal' : '0.06em' }}>
                      {showSalary ? fmt(stats?.grossSalary) : '₹ ••••••'}
                    </div>
                  </div>
                </div>

                {/* 6-month net pay chart */}
                {chartData.length > 0 && (
                  <div style={{ padding: '18px 24px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                      <div style={{ fontSize: '0.79rem', color: C.muted, fontWeight: 600 }}>
                        Last {chartData.length} Months Net Pay
                      </div>
                      <div style={{ display: 'flex', gap: 14 }}>
                        {[{ color: C.blue, label: 'Normal' }, { color: C.amber, label: 'Deductions' }].map(l => (
                          <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.72rem', color: C.muted }}>
                            <div style={{ width: 10, height: 10, borderRadius: 3, background: l.color }} />
                            {l.label}
                          </div>
                        ))}
                      </div>
                    </div>
                    <ResponsiveContainer width="100%" height={160}>
                      <BarChart data={chartData} barCategoryGap="35%">
                        <CartesianGrid strokeDasharray="3 3" stroke={cssVar('--color-hairline')} vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: cssVar('--color-ink-muted') }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: cssVar('--color-ink-muted') }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} width={42} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="Net" radius={[4, 4, 0, 0]} maxBarSize={40}>
                          {chartData.map((entry, i) => (
                            <Cell key={`cell-${i}`} fill={entry.barColor} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Recent payslips list */}
                <div style={{ padding: '4px 24px 22px' }}>
                  <div style={{ fontSize: '0.79rem', color: C.muted, fontWeight: 600, marginBottom: 12 }}>Recent Payslips</div>
                  {stats?.recentPayslips?.length > 0 ? (
                    stats.recentPayslips.map((slip, idx) => (
                      <Motion.div key={idx} whileHover={{ x: 4 }}
                        role="link" tabIndex={0} aria-label={`View ${slip.month} ${slip.year} payslip`}
                        onClick={() => navigate(payslipPathFor(slip.month, slip.year))}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(payslipPathFor(slip.month, slip.year)); } }}
                        style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: idx < stats.recentPayslips.length - 1 ? `1px solid ${C.border}` : 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div style={{ width: 36, height: 36, borderRadius: 9, background: C.blueL, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <CreditCard size={15} color={C.blue} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: C.text, fontSize: '0.87rem' }}>{slip.month} {slip.year}</div>
                            <div style={{ fontSize: '0.72rem', color: C.faint }}>{slip.status}</div>
                          </div>
                        </div>
                        <div style={{ fontWeight: 700, color: C.green, fontSize: '0.92rem' }}>{fmt(slip.netSalary)}</div>
                      </Motion.div>
                    ))
                  ) : (
                    <div style={{ color: C.faint, fontSize: '0.84rem', fontStyle: 'italic' }}>No payslips generated yet.</div>
                  )}
                </div>
              </>
            )}
          </Motion.div>
        </div>

        {/* Right: Quick access + Recent attendance */}
        <div style={{ flex: '0 0 304px', minWidth: 268, display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Quick navigation */}
          <Motion.div
            initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.28, duration: 0.38 }}
            style={{ background: C.white, borderRadius: 16, padding: '20px 22px', border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
          >
            <h3 style={{ margin: '0 0 16px', fontSize: '0.92rem', fontWeight: 700, color: C.text }}>Quick Access</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: 'My Payslips',      icon: 'receipt_long', path: '/employee/payslips',       color: C.blue   },
                { label: 'Attendance Logs',  icon: 'fact_check',   path: '/employee/attendance',     color: C.green  },
                { label: 'Tax Declaration',  icon: 'calculate',    path: '/employee/tax-declaration', color: C.violet },
                { label: 'Settings',         icon: 'settings',     path: '/employee/settings',       color: C.cyan   },
              ].map(a => (
                <Motion.button key={a.path} whileHover={{ x: 4 }} whileTap={{ scale: 0.98 }}
                  onClick={() => navigate(a.path)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 11,
                    border: `1px solid ${C.border}`, background: C.bg, cursor: 'pointer',
                    color: C.text, fontWeight: 500, fontSize: '0.85rem', textAlign: 'left',
                  }}
                >
                  <span className="material-icons" style={{ fontSize: '1rem', color: a.color }}>{a.icon}</span>
                  {a.label}
                  <ArrowUpRight size={12} color={C.faint} style={{ marginLeft: 'auto' }} />
                </Motion.button>
              ))}
            </div>
          </Motion.div>

          {/* Recent attendance — cycle summaries */}
          <Motion.div
            initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.36, duration: 0.38 }}
            style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', overflow: 'hidden' }}
          >
            <div style={{ padding: '20px 22px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: C.text }}>Attendance History</h3>
              <button onClick={() => navigate('/employee/attendance')}
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.77rem', color: C.blue, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                All logs <ArrowUpRight size={11} />
              </button>
            </div>
            {loading ? (
              <div style={{ padding: '0 22px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[1,2,3].map(i => <Sk key={i} h={52} />)}
              </div>
            ) : stats?.recentAttendance?.length > 0 ? (
              stats.recentAttendance.map((rec, idx) => (
                <div key={idx} onClick={() => navigate(attendancePathFor(rec.month, rec.year))}
                  style={{ padding: '13px 22px', borderTop: `1px solid ${C.border}`, cursor: 'pointer' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div style={{ fontWeight: 600, color: C.text, fontSize: '0.85rem' }}>{rec.month} {rec.year}</div>
                    {rec.lopDays > 0 && (
                      <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700, background: C.amberL, color: C.amber }}>
                        LOP: {rec.lopDays}d
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 18 }}>
                    {[
                      { label: 'Present', value: rec.presentDays ?? '—', color: C.green },
                      { label: 'Absent',  value: rec.paidLeaveDays  ?? '—', color: C.violet },
                      { label: 'Attendance', value: rec.attendancePercentage != null ? `${Number(rec.attendancePercentage).toFixed(1)}%` : '—', color: C.blue },
                    ].map(f => (
                      <div key={f.label}>
                        <div style={{ fontSize: '1.1rem', fontWeight: 800, color: f.color }}>{f.value}</div>
                        <div style={{ fontSize: '0.68rem', color: C.faint, fontWeight: 500 }}>{f.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ padding: '32px 22px', textAlign: 'center', color: C.faint, fontSize: '0.84rem' }}>
                No attendance records found.
              </div>
            )}
          </Motion.div>
        </div>
      </div>

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
