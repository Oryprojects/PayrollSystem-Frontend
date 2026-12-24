import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { motion as Motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import {
  Users, TrendingUp, AlertCircle, CreditCard, CloudOff,
  ChevronRight, CheckCircle, Star, ArrowUpRight, RefreshCw,
} from 'lucide-react';
import api from '../../services/api';
import { C, fonts } from '../../components/ui-kit/tokens';
import CountUp from '../../components/ui-kit/CountUp';
import { formatINR, formatIN } from '../../utils/formatINR';
import AbsentNote from '../../components/AbsentNote';

// ── Formatters ───────────────────────────────────────────────────────────────
const fmt    = formatIN;
const pct    = (n) => (n == null ? '—' : `${Number(n).toFixed(1)}%`);
// Team Net Pay is compared with Team Payslips, which shows paise: show the same precision here.
const moneyPaise = (n) => formatINR(n, { paise: true });
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Animation helpers ────────────────────────────────────────────────────────
const fadeUp   = { hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: 'easeOut' } } };
const stagger  = { hidden: {}, visible: { transition: { staggerChildren: 0.07 } } };
const slideIn  = (d = 0) => ({ initial: { opacity: 0, x: 20 }, animate: { opacity: 1, x: 0 }, transition: { delay: d, duration: 0.42 } });

// ── Skeleton ─────────────────────────────────────────────────────────────────
function Sk({ h = 80, r = 12 }) {
  return <div style={{ height: h, borderRadius: r, background: 'var(--color-hairline)', animation: 'sk 1.5s ease-in-out infinite alternate' }} />;
}

// ── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, icon, color, onClick }) {
  return (
    <Motion.div
      variants={fadeUp}
      whileHover={{ y: -4, boxShadow: '0 18px 48px rgba(0,0,0,0.11)' }}
      whileTap={onClick ? { scale: 0.975 } : {}}
      onClick={onClick}
      style={{
        flex: '1 1 175px', minWidth: 170,
        background: C.white, borderRadius: 16, padding: '22px 22px 18px',
        border: `1px solid ${C.border}`, position: 'relative', overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default', boxShadow: '0 2px 10px rgba(0,0,0,0.05)',
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: color }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '1.7rem', fontWeight: 700, color: C.text, lineHeight: 1.1, fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
          <div style={{ fontSize: '0.79rem', color: C.muted, marginTop: 6, fontWeight: 500 }}>{label}</div>
          {sub && <div style={{ fontSize: '0.71rem', color: C.faint, marginTop: 3, lineHeight: 1.35 }}>{sub}</div>}
        </div>
        <div style={{
          width: 44, height: 44, borderRadius: 12, flexShrink: 0, marginLeft: 12,
          background: `${color}14`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {icon}
        </div>
      </div>
      {onClick && (
        <div style={{ marginTop: 11, display: 'flex', alignItems: 'center', gap: 4, color, fontSize: '0.73rem', fontWeight: 600 }}>
          View details <ArrowUpRight size={11} />
        </div>
      )}
    </Motion.div>
  );
}

// ── Recharts custom tooltip ───────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  // The axis tick is a short, disambiguated label (see chartData below) — the
  // tooltip shows the real full name (and department, if two people still
  // share it) so hovering is never ambiguous even when the axis label is.
  const row = payload[0]?.payload;
  return (
    <div style={{
      background: C.white, border: `1px solid ${C.border}`, borderRadius: 10,
      padding: '8px 14px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', fontSize: '0.8rem',
    }}>
      <div style={{ fontWeight: 700, color: C.text, marginBottom: 1 }}>{row?.fullName || label}</div>
      {row?.department && (
        <div style={{ color: C.faint, fontSize: '0.72rem', marginBottom: 4 }}>{row.department}</div>
      )}
      {payload.map(p => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <div style={{ width: 8, height: 8, borderRadius: 3, background: p.fill }} />
          <span style={{ color: C.muted }}>{p.name}:</span>
          <span style={{ fontWeight: 600, color: C.text }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ManagerDashboard() {
    const { isMobile } = useBreakpoint();
  const navigate      = useNavigate();
  const [stats, setStats]     = useState(null);
  const [attend, setAttend]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const s = await api.get('/manager/dashboard/stats');
      setStats(s.data);

      // /manager/team/attendance defaults to the CURRENT calendar month when called
      // without params — which, under the 21st-20th pay-cycle convention, is always
      // the still-in-progress period (found 2026-09-01: this showed a September
      // table on 1 Sep, 19 days before that cycle even closes, the moment anything
      // external synced data into it). Pass the SAME last-complete period
      // /manager/dashboard/stats already resolved (its attendanceSummary/attendance
      // fields are built from a cycle-end-guarded run list), so both widgets always
      // agree and neither shows a period before its cycle has actually finished.
      const period = s.data?.attendancePeriod; // e.g. "August 2026"
      let params = {};
      if (period) {
        const [monthName, yearStr] = period.split(' ');
        const monthIdx = MONTH_NAMES.indexOf(monthName);
        if (monthIdx >= 0 && yearStr) params = { month: monthIdx + 1, year: Number(yearStr) };
      }
      const a = await api.get('/manager/team/attendance', { params });
      setAttend(a.data);
    } catch {
      setError('Failed to load your dashboard. Please try again.');
      toast.error('Failed to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Passing `load` directly (like the button below used to) would hand setInterval's
    // callback zero args, which is fine — but staying explicit here mirrors the
    // ManagerApprovals fix and keeps this call site safe if load() ever gains new params.
    const interval = setInterval(() => load(true), 60000);
    return () => clearInterval(interval);
  }, [load]);

  const topPerformers = [...attend]
    .filter(e => e.hasData)
    .sort((a, b) => b.attendanceRate - a.attendanceRate)
    .slice(0, 5);

  const needsAttention = attend
    .filter(e => e.hasData && e.lopDays > 0) // paid leave is allocated leave, never a reason to flag
    .slice(0, 6);

  // BuG-001: the Present / Absent / LOP cards add up the very rows the table below lists, like the Attendance page
  // does. They used to come from /manager/dashboard/stats, a second reading of the run that could drift from the table
  // (a payroll-record fallback row listed in the table but not in that sum, a duplicated record counted twice), so the
  // manager's own addition of the table never matched the cards. While the rows failed to load the cards show "—".
  const teamTotals = attend.reduce((t, e) => (e.hasData ? {
    present: Math.round((t.present + (Number(e.presentDays) || 0)) * 10) / 10,
    absent:  Math.round((t.absent  + (Number(e.absentDays)  || 0)) * 10) / 10,   // no absentDays on a payroll-record fallback row: unknown, not 0 days of leave
    lop:     Math.round((t.lop     + (Number(e.lopDays)     || 0)) * 10) / 10,
  } : t), { present: 0, absent: 0, lop: 0 });
  const cardTotal = (n) => (error ? null : n);

  // Every team member with data gets a bar — this used to hard-cap at 8 and
  // label bars by first name only, which silently hid the rest of the team
  // (invisible with no "+N more" hint) and, independently, showed two
  // identically-labelled "Demo"/"Rahul" bars whenever two direct reports
  // shared a first name (found 2026-09-07). Growing headcount doesn't blow
  // this up: `attend` is already scoped to this manager's own direct reports
  // by the backend (getTeam), not the whole company, and the chart itself
  // scrolls horizontally (see the wrapping div below) rather than squeezing
  // an unbounded number of bars into a fixed width.
  const chartData = (() => {
    const base = attend.filter(e => e.hasData).sort((a, b) => b.presentDays - a.presentDays);
    const firstNameCounts = {};
    base.forEach(e => {
      const first = e.name.trim().split(/\s+/)[0];
      firstNameCounts[first] = (firstNameCounts[first] || 0) + 1;
    });
    const usedLabels = new Set();
    return base.map(e => {
      const parts = e.name.trim().split(/\s+/);
      const first = parts[0];
      const label = (firstNameCounts[first] > 1 && parts.length > 1)
        ? `${first} ${parts[parts.length - 1][0]}.`
        : first;
      // Last-resort dedup (e.g. two "Rahul R."s) — every bar must stay
      // individually identifiable no matter how large the team gets.
      let unique = label, n = 2;
      while (usedLabels.has(unique)) unique = `${label} (${n++})`;
      usedLabels.add(unique);
      return {
        name: unique,
        fullName: e.name,
        department: e.department,
        Present: e.presentDays,
        'Absent': e.absentDays,   // absentDays = allocated paid leave
        LOP: e.lopDays,
      };
    });
  })();

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const rateColor = (r) => r >= 90 ? C.green : r >= 75 ? C.amber : C.red;

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Page header ──────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38 }}
        style={{ marginBottom: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700, color: C.text, fontFamily: fonts.display, letterSpacing: '-0.01em' }}>
            {greeting} 👋
          </h1>
          <p style={{ margin: '5px 0 0', color: C.muted, fontSize: '0.87rem' }}>
            {loading ? 'Loading your workspace…' : `${stats?.currentMonth} overview · ${stats?.teamSize ?? 0} direct reports`}
          </p>
        </div>
        <Motion.button
          whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
          onClick={() => load()}
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '9px 18px', borderRadius: 10, border: `1px solid ${C.border}`,
            background: C.white, cursor: 'pointer', fontSize: '0.83rem', color: C.muted,
            fontWeight: 500, boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
          }}
        >
          <RefreshCw size={14} />
          Refresh
        </Motion.button>
      </Motion.div>

      {/* ── Error banner ─────────────────────────────── */}
      {error && !loading && (
        <Motion.div
          initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          style={{
            marginBottom: 20, padding: '12px 18px', borderRadius: 12,
            display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.85rem',
            background: C.redL, color: C.red, border: `1px solid ${C.red}40`,
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{error}</span>
          <button onClick={load}
            style={{ border: 'none', background: 'none', color: C.red, fontWeight: 700, cursor: 'pointer', fontSize: '0.82rem' }}>
            Retry
          </button>
        </Motion.div>
      )}

      {/* ── KPI Cards ────────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 28 }}>
          {[1, 2, 3, 4].map(i => <div key={i} style={{ flex: '1 1 175px' }}><Sk h={108} /></div>)}
        </div>
      ) : (
        <Motion.div variants={stagger} initial="hidden" animate="visible"
          style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 28 }}>
          <KpiCard label="Team Size"       value={<CountUp value={stats?.teamSize} format={fmt} />}  sub="Direct reports"                  icon={<Users size={20} color={C.blue} />}      color={C.blue}  onClick={() => navigate('/manager/team')} />
          <KpiCard label="Attendance Rate" value={pct(stats?.attendanceRate)}            sub={`${fmt(cardTotal(teamTotals.present))} present days${stats?.attendancePeriod ? ` · ${stats.attendancePeriod}` : ''}`}   icon={<TrendingUp size={20} color={C.green} />} color={C.green} />
          <KpiCard label="Total Absent" value={fmt(cardTotal(teamTotals.absent))}             sub={stats?.attendancePeriod ? `Across team · ${stats.attendancePeriod}` : 'Across team'}  icon={<CloudOff size={20} color={C.amber} />}   color={C.amber}   />
          <KpiCard label="Total LOP Days"  value={fmt(cardTotal(teamTotals.lop))}                sub={stats?.attendancePeriod ? `Across team · ${stats.attendancePeriod}` : 'Across team'}  icon={<AlertCircle size={20} color={C.red} />}   color={C.red}   />
          <KpiCard label="Team Net Pay"    value={<CountUp value={stats?.totalNetPay} decimals={2} format={moneyPaise} />}  sub={`${stats?.payslipsFound ?? 0} payslips${stats?.netPayPeriod ? ` · ${stats.netPayPeriod}` : ''}`}        icon={<CreditCard size={20} color={C.amber} />}  color={C.amber}  onClick={() => navigate('/manager/payslips')} />
          {stats?.pendingSync > 0 && (
            <KpiCard label="Pending Sync"  value={stats.pendingSync}                    sub="Missing attendance data"          icon={<CloudOff size={20} color={C.amber} />}   color={C.amber} />
          )}
        </Motion.div>
      )}

      {/* ── Quick Actions ─────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22, duration: 0.38 }}
        style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 28 }}
      >
        {[
          { label: 'My Team',    icon: 'groups',       path: '/manager/team',       color: C.blue  },
          { label: 'Attendance', icon: 'fact_check',   path: '/manager/attendance',  color: C.green },
          { label: 'Payslips',   icon: 'receipt_long', path: '/manager/payslips',    color: C.cyan  },
        ].map(a => (
          <Motion.button key={a.path} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
            onClick={() => navigate(a.path)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', borderRadius: 11,
              border: `1.5px solid ${a.color}30`, background: `${a.color}08`,
              color: a.color, fontWeight: 600, fontSize: '0.86rem', cursor: 'pointer',
            }}
          >
            <span className="material-icons" style={{ fontSize: '1.05rem' }}>{a.icon}</span>
            {a.label}
            <ArrowUpRight size={13} />
          </Motion.button>
        ))}
      </Motion.div>

      {/* ── Main two-column layout ────────────────────── */}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>

        {/* Left column: chart + table */}
        <div style={{ flex: '1 1 600px', display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Attendance bar chart */}
          {!loading && chartData.length > 0 && (
            <Motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.42 }}
              style={{ background: C.white, borderRadius: 16, padding: '22px 24px',
                border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: C.text }}>Attendance Overview</h3>
                  <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: C.muted }}>{stats?.currentMonth} · days breakdown by team member</p>
                </div>
                <div style={{ display: 'flex', gap: 14, fontSize: '0.73rem', color: C.muted, flexWrap: 'wrap' }}>
                  {[{ color: C.green, label: 'Present' }, { color: 'var(--color-primary)', label: 'Absent' }, { color: C.amber, label: 'LOP' }].map(l => (
                    <span key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <div style={{ width: 10, height: 10, borderRadius: 3, background: l.color }} />
                      {l.label}
                    </span>
                  ))}
                </div>
              </div>
              {/* Scrolls horizontally instead of squeezing bars — a fixed-width chart
                  either hides people (the old slice(0,8)) or crushes every bar
                  unreadably thin once a team has more than a handful of members. */}
              <div style={{ overflowX: 'auto' }}>
                <div style={{ minWidth: Math.max(520, chartData.length * 72) }}>
                  <ResponsiveContainer width="100%" height={195}>
                    <BarChart data={chartData} barGap={2} barCategoryGap="28%">
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} interval={0} />
                      <YAxis tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="Present" fill={C.green} radius={[4, 4, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="Absent" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="LOP"     fill={C.amber} radius={[4, 4, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Motion.div>
          )}

          {/* Team attendance table */}
          <Motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.36, duration: 0.42 }}
            style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`,
              boxShadow: '0 2px 10px rgba(0,0,0,0.05)', overflow: 'hidden' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px 14px' }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: C.text }}>
                Team This Month — {stats?.currentMonth}
              </h3>
              <button onClick={() => navigate('/manager/attendance')}
                style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.79rem', color: C.blue,
                  fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                Full view <ChevronRight size={13} />
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '16px 24px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[1,2,3,4].map(i => <Sk key={i} h={42} />)}
              </div>
            ) : error ? (
              <div style={{ padding: '44px', textAlign: 'center', color: C.red }}>
                <AlertCircle size={30} style={{ marginBottom: 8, opacity: 0.6 }} />
                <div style={{ fontSize: '0.86rem' }}>Couldn't load team attendance.</div>
              </div>
            ) : attend.length === 0 ? (
              <div style={{ padding: '44px', textAlign: 'center', color: C.faint }}>
                <Users size={30} style={{ marginBottom: 8, opacity: 0.35 }} />
                <div style={{ fontSize: '0.86rem' }}>No team members found.</div>
              </div>
            ) : (
              <>
              <AbsentNote style={{ padding: '0 16px 8px' }} />
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ background: C.bg, borderBottom: `2px solid ${C.border}` }}>
                      {['Employee', 'Dept', 'Present', 'Absent', 'LOP', 'Rate', 'Status'].map(h => (
                        <th key={h} style={{ padding: '10px 16px', textAlign: 'left', color: C.muted, fontWeight: 600, whiteSpace: 'nowrap', fontSize: '0.77rem', letterSpacing: '0.02em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {attend.map(emp => (
                      <tr key={emp.employeeId}
                        onClick={() => navigate(`/manager/team/${emp.employeeId}`)}
                        style={{ borderBottom: `1px solid ${C.border}`, cursor: 'pointer', transition: 'background 0.12s' }}
                        onMouseEnter={e => e.currentTarget.style.background = C.bg}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <td style={{ padding: '11px 16px' }}>
                          <div style={{ fontWeight: 600, color: C.text }}>{emp.name}</div>
                          <div style={{ fontSize: '0.7rem', color: C.faint }}>{emp.employeeId}</div>
                        </td>
                        <td style={{ padding: '11px 16px', color: C.textMid, fontSize: '0.82rem' }}>{emp.department || '—'}</td>
                        <td style={{ padding: '11px 16px', fontWeight: 700, color: C.green }}>{emp.presentDays}</td>
                        <td style={{ padding: '11px 16px', fontWeight: 700, color: emp.absentDays > 0 ? 'var(--color-primary)' : C.faint }}>{emp.absentDays}</td>
                        <td style={{ padding: '11px 16px', fontWeight: 700, color: emp.lopDays > 0 ? C.amber : C.faint }}>{emp.lopDays}</td>
                        <td style={{ padding: '11px 16px', minWidth: 110 }}>
                          {emp.hasData ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontWeight: 700, color: rateColor(emp.attendanceRate), fontSize: '0.88rem', minWidth: 42 }}>
                                {pct(emp.attendanceRate)}
                              </span>
                              <div style={{ flex: 1, height: 4, background: C.border, borderRadius: 4, overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${Math.min(100, emp.attendanceRate)}%`, borderRadius: 4, background: rateColor(emp.attendanceRate), transition: 'width 0.5s' }} />
                              </div>
                            </div>
                          ) : <span style={{ color: C.faint }}>—</span>}
                        </td>
                        <td style={{ padding: '11px 16px' }}>
                          <span style={{
                            padding: '3px 10px', borderRadius: 20, fontSize: '0.71rem', fontWeight: 600,
                            background: (emp.status === 'Approved' || emp.status === 'Paid') ? C.greenL : emp.status === 'Pending' ? C.amberL : '#f1f5f9',
                            color:      (emp.status === 'Approved' || emp.status === 'Paid') ? C.green  : emp.status === 'Pending' ? C.amber  : C.faint,
                          }}>
                            {emp.status || 'No Data'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </Motion.div>
        </div>

        {/* Right column */}
        <div style={{ flex: '0 0 320px', minWidth: 280, display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Month summary gradient card */}
          {!loading && stats && (
            <Motion.div {...slideIn(0.56)}
              style={{
                background: 'linear-gradient(135deg,var(--color-primary) 0%,var(--color-primary-hover) 100%)',
                borderRadius: 16, padding: '20px 22px', color: '#fff',
                boxShadow: '0 8px 24px rgba(59,130,246,0.28)',
              }}
            >
              <div style={{ fontSize: '0.79rem', opacity: 0.82, marginBottom: 12, fontWeight: 600 }}>
                {stats.currentMonth} Team Summary
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '14px 0' }}>
                {[
                  { label: 'Present Days', value: fmt(cardTotal(teamTotals.present)) },
                  { label: 'Absent Days', value: fmt(cardTotal(teamTotals.absent))  },
                  { label: 'LOP Days',     value: fmt(cardTotal(teamTotals.lop))     },
                  { label: 'Payslips',     value: `${stats.payslipsFound} / ${stats.teamSize}` },
                ].map(s => (
                  <div key={s.label}>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{s.value}</div>
                    <div style={{ fontSize: '0.7rem', opacity: 0.72, marginTop: 2 }}>{s.label}</div>
                  </div>
                ))}
              </div>
            </Motion.div>
          )}
        </div>
      </div>

      {/* Top Attendance / Needs Attention — side by side, not stacked (the narrow
          320px right rail above only had room to stack them one over the other). */}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>

        {/* Top performers */}
        <Motion.div {...slideIn(0.36)}
          style={{ flex: '1 1 320px', background: C.white, borderRadius: 16, padding: '20px 22px',
            border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 16 }}>
            <div style={{ width: 32, height: 32, borderRadius: 9, background: `${C.green}12`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Star size={15} color={C.green} />
            </div>
            <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: C.text }}>Top Attendance</h3>
          </div>
          {loading
            ? [1,2,3].map(i => <div key={i} style={{ marginBottom: 10 }}><Sk h={40} /></div>)
            : topPerformers.length === 0
              ? <div style={{ color: C.faint, fontSize: '0.82rem' }}>No data yet.</div>
              : topPerformers.map((e, i) => (
                  <Motion.div key={e.employeeId} whileHover={{ x: 4 }}
                    onClick={() => navigate(`/manager/team/${e.employeeId}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0',
                      borderBottom: i < topPerformers.length - 1 ? `1px solid ${C.border}` : 'none', cursor: 'pointer' }}
                  >
                    <div style={{
                      width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                      background: i === 0 ? 'var(--color-brand-amber)' : i === 1 ? 'var(--color-ink-muted)' : i === 2 ? '#cd7c2f' : `${C.blue}20`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: i < 3 ? '#fff' : C.blue, fontSize: '0.68rem', fontWeight: 800,
                    }}>
                      {i + 1}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: C.text, fontSize: '0.83rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</div>
                      <div style={{ fontSize: '0.7rem', color: C.faint }}>{e.department}</div>
                    </div>
                    <span style={{ fontWeight: 800, color: C.green, fontSize: '0.86rem', flexShrink: 0 }}>{pct(e.attendanceRate)}</span>
                  </Motion.div>
                ))
          }
        </Motion.div>

        {/* Needs attention */}
        <Motion.div {...slideIn(0.46)}
          style={{ flex: '1 1 320px', background: C.white, borderRadius: 16, padding: '20px 22px',
            border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 16 }}>
            <div style={{ width: 32, height: 32, borderRadius: 9, background: `${C.red}12`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertCircle size={15} color={C.red} />
            </div>
            <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: C.text }}>Needs Attention</h3>
            {!loading && needsAttention.length > 0 && (
              <span style={{ marginLeft: 'auto', background: C.redL, color: C.red, padding: '2px 8px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700 }}>
                {needsAttention.length}
              </span>
            )}
          </div>
          {loading
            ? [1,2,3].map(i => <div key={i} style={{ marginBottom: 10 }}><Sk h={40} /></div>)
            : needsAttention.length === 0
              ? <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: C.green, fontSize: '0.84rem' }}>
                  <CheckCircle size={15} /> Team is doing great!
                </div>
              : needsAttention.map((e, i) => (
                  <Motion.div key={e.employeeId} whileHover={{ x: 4 }}
                    onClick={() => navigate(`/manager/team/${e.employeeId}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0',
                      borderBottom: i < needsAttention.length - 1 ? `1px solid var(--color-danger-light)` : 'none', cursor: 'pointer' }}
                  >
                    <AlertCircle size={14} color={C.red} style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: C.text, fontSize: '0.83rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</div>
                      <div style={{ fontSize: '0.7rem', color: C.faint }}>{e.absentDays} absent · {e.lopDays} LOP</div>
                    </div>
                    <span style={{ fontWeight: 700, color: C.red, fontSize: '0.84rem', flexShrink: 0 }}>{pct(e.attendanceRate)}</span>
                  </Motion.div>
                ))
          }
        </Motion.div>
      </div>

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
