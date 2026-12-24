import { formatCalendarDate } from '../../utils/dateTime';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import {
  Users, UserCheck, UserX, Wallet, CalendarCheck, FileBarChart,
  ArrowRight, ArrowUpRight, RefreshCw, Building2, Sparkles, ChevronRight,
  ClipboardList, GraduationCap, UserPlus,
} from 'lucide-react';
import api from '../../services/api';
import { GRADIENT } from '../../components/ui-kit/tokens';
import CountUp from '../../components/ui-kit/CountUp';
import NeuralAccent from '../../components/ui-kit/NeuralAccent';
import { formatINR } from '../../utils/formatINR';

const DISPLAY = "'Space Grotesk', 'Inter', system-ui, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const DONUT = ['var(--color-primary)', 'var(--color-brand-amber)', 'var(--color-success)', 'var(--color-primary)', 'var(--color-brand-amber-deep)', '#8FB3D9', 'var(--color-success)'];

const inr = formatINR;
const fmtDate = (d) => { if (!d) return '—'; try { return formatCalendarDate(d, { day: 'numeric', month: 'short' }, 'en-IN'); } catch { return d; } };
const daysUntil = (d) => { if (!d) return null; return Math.ceil((new Date(d) - new Date()) / 86400000); };
const QUEUE_LABEL = { DRAFT: 'Not yet submitted', ATTENDANCE_REVIEW: 'Awaiting your review' };
const fadeUp = { hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } } };
const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } };

// Real PayrollRunStatus values (see backend PayrollRunStatus.java). PROCESSED/LOCKED
// never existed there, so every actual run — including a truly PAID one — used to
// fall through to the generic gray fallback below.
const IN_PROGRESS = { bg: 'rgba(245,166,35,0.18)', dot: 'var(--color-brand-amber)', text: '#FCD89A' };
const STATUS = {
  PAID:               { label: 'Paid',               bg: 'rgba(15,164,127,0.18)', dot: 'var(--color-success)', text: '#9DF0DA' },
  PAYMENT_INITIATED:  { label: 'Payment Initiated',   bg: 'rgba(58,160,232,0.18)', dot: 'var(--color-primary)', text: '#BFE0FA' },
  APPROVED:           { label: 'Approved',            bg: 'rgba(58,160,232,0.18)', dot: 'var(--color-primary)', text: '#BFE0FA' },
  MANAGER_REVIEW:     { label: 'Manager Review',       ...IN_PROGRESS },
  COMPUTED:           { label: 'Computed',             ...IN_PROGRESS },
  PROCESSING:         { label: 'Processing',           ...IN_PROGRESS },
  ATTENDANCE_LOCKED:  { label: 'Attendance Locked',    ...IN_PROGRESS },
  ATTENDANCE_REVIEW:  { label: 'Attendance Review',    ...IN_PROGRESS },
  DRAFT:              { label: 'Draft',                ...IN_PROGRESS },
};

// Dark "command-center" panel — same family as the payroll hero.
const PANEL = {
  background: 'linear-gradient(145deg, var(--color-sidebar-hover) 0%, var(--color-sidebar) 100%)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 22,
  boxShadow: '0 14px 38px rgba(8,20,40,0.30)',
  position: 'relative',
  overflow: 'hidden',
};
const LABEL = { color: 'rgba(255,255,255,0.58)', fontSize: '0.78rem', fontWeight: 600 };
const VALUE = { fontFamily: MONO, color: '#fff', fontWeight: 700, fontVariantNumeric: 'tabular-nums' };

// ── Animated attendance gauge ──────────────────────────────────────────────────
function Gauge({ value = 0, size = 132, stroke = 12 }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const offset = circ * (1 - pct / 100);
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="gauge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-primary)" /><stop offset="100%" stopColor="var(--color-brand-amber)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth={stroke} />
        <Motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#gauge)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ} initial={{ strokeDashoffset: circ }} animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.3 }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ ...VALUE, fontSize: '1.5rem', lineHeight: 1 }}><CountUp value={pct} format={(n) => `${n}%`} /></div>
        <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.55)', marginTop: 4, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Attendance</div>
      </div>
    </div>
  );
}

function Panel({ children, style, accent = GRADIENT, glow, onClick, neural }) {
  return (
    <Motion.div variants={fadeUp}
      whileHover={{ y: -4, boxShadow: glow || '0 18px 44px rgba(27,111,194,0.22)' }}
      onClick={onClick}
      style={{ ...PANEL, cursor: onClick ? 'pointer' : 'default', ...style }}>
      {neural && <NeuralAccent opacity={0.1} stroke="var(--color-primary)" dot="var(--color-brand-amber)" />}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: accent }} />
      <div style={{ position: 'relative' }}>{children}</div>
    </Motion.div>
  );
}

const Skel = ({ w = '60%', h = 16, r = 8, style }) => (
  <div style={{ width: w, height: h, borderRadius: r, background: 'rgba(255,255,255,0.12)', animation: 'hrpulse 1.4s ease-in-out infinite', ...style }} />
);

export default function HRDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    // Real backend stats only — no demo fabrication. Empty attendance shows as 0s.
    try { const res = await api.get('/hr/dashboard/stats'); setStats(res.data); }
    catch (e) {
      console.error('Error fetching HR dashboard data:', e);
      setError('Failed to load dashboard data.');
    }
    finally { setLoading(false); }
  };
  useEffect(() => {
    load();
    const interval = setInterval(load, 60000);
    return () => clearInterval(interval);
  }, []);

  const pay = stats?.monthlyPayrollStatus;
  const status = STATUS[pay?.status] || { label: pay?.status || '—', bg: 'rgba(255,255,255,0.12)', dot: 'var(--color-ink-muted)', text: 'rgba(255,255,255,0.8)' };
  const depts = stats?.departmentHeadcount || [];
  const present = stats?.presentToday ?? 0;
  const absent = stats?.absentToday ?? 0;
  const paidLeave = stats?.paidLeaveToday ?? 0;
  const attendancePeriod = stats?.attendancePeriod;
  // Uses the backend's own attendanceRate (present / totalWorkingDays) rather than
  // recomputing locally from present+absent alone — that local math silently dropped
  // paidLeave from the denominator, inflating the bar (same bug class as the admin
  // dashboard's KPI card, fixed 2026-09-01).
  const presentPct = stats?.attendanceRate ?? 0;
  const queue = stats?.attendanceReviewQueue || [];
  const probation = stats?.upcomingProbation || [];
  const joiners = stats?.recentJoiners || [];

  const actions = [
    { label: 'Employees',  icon: Users,         to: '/hr/employees',  tint: 'var(--color-primary)' },
    { label: 'Attendance', icon: CalendarCheck, to: '/hr/attendance', tint: 'var(--color-success)' },
    { label: 'Payroll',    icon: Wallet,        to: '/hr/payroll',    tint: 'var(--color-brand-amber)' },
    { label: 'Reports',    icon: FileBarChart,  to: '/hr/reports',    tint: '#8FB3D9' },
  ];

  return (
    <div style={{
      margin: '-2rem -2rem -3rem', padding: '28px 30px 56px', minHeight: 'calc(100vh - 64px)',
      background: 'radial-gradient(900px 440px at 80% -10%, rgba(27,111,194,0.12), transparent 60%), radial-gradient(720px 380px at 4% -4%, rgba(245,166,35,0.07), transparent 55%), linear-gradient(180deg, #E9EEF7 0%, #F3F6FB 60%, #F7F8FB 100%)',
    }}>
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
      <style>{`@keyframes hrpulse { 0%,100% { opacity: 1 } 50% { opacity: 0.4 } } @keyframes hrspin { to { transform: rotate(360deg) } } .spin { animation: hrspin 0.8s linear infinite }`}</style>

      {/* Header */}
      <Motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
            background: GRADIENT, WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: 6 }}>
            <Sparkles size={12} color="var(--color-brand-amber)" /> Aspiring Intelligence
          </div>
          <h1 style={{ margin: 0, fontFamily: DISPLAY, fontSize: '1.9rem', fontWeight: 700, color: 'var(--color-ink)', letterSpacing: '-0.02em' }}>HR Command Center</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-ink-muted)', fontSize: '0.9rem' }}>Workforce, attendance, and payroll — at a glance.</p>
        </div>
        <Motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} onClick={load}
          style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 11, border: '1px solid var(--color-hairline)',
            background: 'var(--color-surface)', cursor: 'pointer', fontSize: '0.83rem', color: 'var(--color-ink-muted)', fontWeight: 600, boxShadow: '0 1px 4px rgba(11,27,51,0.06)' }}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </Motion.button>
      </Motion.header>

      {error && (
        <div style={{
          padding: '12px 16px', background: 'var(--color-danger-light)', border: '1px solid #fca5a5',
          borderRadius: 8, fontSize: 13, color: 'var(--color-danger)', marginBottom: 18,
        }}>
          ✕ {error}
        </div>
      )}

      {/* ── Payroll Cycle Hero ─────────────────────────────────────────────── */}
      <Motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        style={{ position: 'relative', overflow: 'hidden', borderRadius: 24, padding: '30px 32px', marginBottom: 18,
          background: 'linear-gradient(135deg,var(--color-sidebar) 0%, #0E2A52 55%, #123A6B 100%)', boxShadow: '0 18px 50px rgba(12,28,54,0.35)' }}>
        <NeuralAccent opacity={0.16} stroke="var(--color-primary)" dot="var(--color-brand-amber)" />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: GRADIENT }} />
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 260 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(255,255,255,0.6)', fontSize: '0.78rem', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              <Wallet size={15} color="var(--color-brand-amber)" /> Last payroll · {loading ? '…' : `${pay?.month || ''} ${pay?.year || ''}`}
            </div>
            <div style={{ ...VALUE, fontSize: '2.9rem', lineHeight: 1.05, margin: '12px 0 14px' }}>
              {loading ? <Skel w={220} h={44} /> : <CountUp value={pay?.totalNetPay || 0} duration={1100} format={inr} />}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '6px 14px', borderRadius: 99, background: status.bg, color: status.text, fontSize: '0.8rem', fontWeight: 700 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: status.dot }} /> {status.label}
              </span>
              <Motion.button whileHover={{ x: 3 }} onClick={() => navigate('/hr/payroll')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 99, background: GRADIENT, color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', boxShadow: '0 6px 18px rgba(245,166,35,0.3)' }}>
                View payroll records <ArrowRight size={14} />
              </Motion.button>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <Gauge value={loading ? 0 : (stats?.attendanceRate ?? 0)} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[{ Icon: UserCheck, label: 'Present days', val: present, color: 'var(--color-success)' },
                { Icon: UserX, label: 'LOP days', val: absent, color: '#FF7A85' }].map((s) => (
                <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ width: 36, height: 36, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.08)', color: s.color }}><s.Icon size={17} /></span>
                  <div>
                    <div style={{ ...VALUE, fontSize: '1.25rem', lineHeight: 1 }}>{loading ? '—' : <CountUp value={s.val} />}</div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)' }}>{s.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Motion.section>

      {/* ── Bento grid (dark panels, hero family) ──────────────────────────── */}
      <Motion.div variants={stagger} initial="hidden" animate="visible" style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'stretch' }}>

        {/* Workforce + donut */}
        <Panel neural style={{ flex: '1 1 380px', padding: '22px 24px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL }}><Building2 size={15} color="var(--color-primary)" /> Workforce</div>
              <div style={{ ...VALUE, fontSize: '2.1rem', lineHeight: 1.1, marginTop: 4 }}>{loading ? <Skel w={80} h={32} /> : <CountUp value={stats?.totalEmployees ?? 0} />}</div>
              <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.4)' }}>total employees · {stats?.probationCount ?? 0} on probation · {depts.length} departments</div>
            </div>
            <button onClick={() => navigate('/hr/employees')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.78rem' }}>Manage <ArrowUpRight size={13} /></button>
          </div>
          {loading ? (
            <div style={{ margin: 'auto', padding: '30px 0' }}><Skel w={150} h={150} r={999} /></div>
          ) : depts.length === 0 ? (
            <div style={{ margin: 'auto', color: 'rgba(255,255,255,0.4)', padding: '30px 0' }}>No departments found</div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={170}>
                <PieChart>
                  <Pie data={depts} cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={4} dataKey="count" nameKey="department" stroke="none">
                    {depts.map((d, i) => <Cell key={d.department} fill={DONUT[i % DONUT.length]} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', justifyContent: 'center', marginTop: 12 }}>
                {depts.map((d, i) => (
                  <span key={d.department} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'rgba(255,255,255,0.6)' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: DONUT[i % DONUT.length], boxShadow: `0 0 8px ${DONUT[i % DONUT.length]}` }} />
                    {d.department} <strong style={{ color: '#fff', fontFamily: MONO }}>{d.count}</strong>
                  </span>
                ))}
              </div>
            </>
          )}
        </Panel>

        <div style={{ flex: '1.5 1 440px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            {/* Today */}
            <Panel accent="var(--color-success)" style={{ flex: '1 1 230px', padding: '20px 22px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL, marginBottom: 14 }}>
                <CalendarCheck size={15} color="var(--color-success)" /> {attendancePeriod || 'Attendance'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10, gap: 10 }}>
                <div><div style={{ ...VALUE, fontSize: '1.7rem', color: 'var(--color-success)', lineHeight: 1 }}>{loading ? '—' : <CountUp value={present} decimals={1} />}</div><div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)' }}>present-days</div></div>
                <div style={{ textAlign: 'center' }}><div style={{ ...VALUE, fontSize: '1.7rem', color: 'var(--color-brand-amber)', lineHeight: 1 }}>{loading ? '—' : <CountUp value={paidLeave} decimals={1} />}</div><div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)' }} title="Absent = approved paid leave, not LOP">absent (paid leave)</div></div>
                <div style={{ textAlign: 'right' }}><div style={{ ...VALUE, fontSize: '1.7rem', color: '#FF7A85', lineHeight: 1 }}>{loading ? '—' : <CountUp value={absent} decimals={1} />}</div><div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)' }}>LOP-days</div></div>
              </div>
              <div style={{ height: 9, borderRadius: 99, background: 'rgba(255,122,133,0.25)', overflow: 'hidden', display: 'flex' }}>
                <Motion.div initial={{ width: 0 }} animate={{ width: `${presentPct}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
                  style={{ background: 'linear-gradient(90deg,var(--color-success),var(--color-success))', borderRadius: 99, boxShadow: '0 0 12px rgba(52,217,172,0.6)' }} />
              </div>
            </Panel>

            {/* Approvals */}
            <Panel accent="var(--color-brand-amber)" glow="0 18px 44px rgba(245,166,35,0.28)" onClick={() => navigate('/hr/approvals')} style={{ flex: '1 1 200px', padding: '20px 22px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL, marginBottom: 10 }}>
                <span style={{ position: 'relative', display: 'inline-flex' }}>
                  <span style={{ position: 'absolute', inset: -3, borderRadius: 99, background: 'rgba(245,166,35,0.3)', animation: (stats?.pendingApprovals > 0 ? 'hrpulse 1.6s ease-in-out infinite' : 'none') }} />
                  <CalendarCheck size={15} color="var(--color-brand-amber)" style={{ position: 'relative' }} />
                </span>Pending approvals
              </div>
              <div style={{ ...VALUE, fontSize: '2.4rem', lineHeight: 1 }}>{loading ? <Skel w={50} h={34} /> : <CountUp value={stats?.pendingApprovals ?? 0} />}</div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 10, color: 'var(--color-brand-amber)', fontWeight: 600, fontSize: '0.78rem' }}>Review now <ChevronRight size={14} /></div>
            </Panel>
          </div>

          {/* Quick actions */}
          <Panel accent="var(--color-primary)" style={{ flex: 1, padding: '18px 20px' }}>
            <div style={{ ...LABEL, marginBottom: 14 }}>Quick actions</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 12 }}>
              {actions.map((a) => (
                <Motion.button key={a.label} whileHover={{ y: -3, background: 'rgba(255,255,255,0.08)' }} whileTap={{ scale: 0.97 }} onClick={() => navigate(a.to)}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.09)', background: 'rgba(255,255,255,0.05)', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ width: 38, height: 38, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${a.tint}26`, color: a.tint }}><a.icon size={18} /></span>
                  <span style={{ fontWeight: 600, fontSize: '0.86rem', color: '#fff' }}>{a.label}</span>
                </Motion.button>
              ))}
            </div>
          </Panel>
        </div>
      </Motion.div>

      {/* ── HR action items — pre-lock attendance review, probation, onboarding.
             These sit only with HR: admin/manager dashboards don't surface DRAFT/
             ATTENDANCE_REVIEW runs or per-employee probation/join lists. ─────── */}
      <Motion.div variants={stagger} initial="hidden" animate="visible"
        style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'stretch', marginTop: 18 }}>

        {/* Attendance review queue */}
        <Panel accent="var(--color-primary)" onClick={() => navigate('/hr/approvals')} style={{ flex: '1 1 280px', padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL, marginBottom: 14 }}>
            <ClipboardList size={15} color="var(--color-primary)" /> Needs your review
          </div>
          {loading ? <Skel w={140} h={20} /> : (queue.length === 0 ? (
            <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.82rem' }}>No runs waiting on attendance review.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {queue.map((r) => (
                <div key={r.id}
                     onClick={(e) => { e.stopPropagation(); navigate(`/hr/attendance-review/${r.id}`); }}
                     style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                     title="Click to preview and review attendance">
                  <span style={{ ...VALUE, fontSize: '0.9rem' }}>{r.periodLabel}</span>
                  <span style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.55)' }}>{QUEUE_LABEL[r.status] || r.status}</span>
                </div>
              ))}
            </div>
          ))}
        </Panel>

        {/* Probation ending soon */}
        <Panel accent="var(--color-brand-amber)" onClick={() => navigate('/hr/employees')} style={{ flex: '1 1 280px', padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL, marginBottom: 14 }}>
            <GraduationCap size={15} color="var(--color-brand-amber)" /> Probation ending soon
          </div>
          {loading ? <Skel w={140} h={20} /> : (probation.length === 0 ? (
            <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.82rem' }}>No one currently on probation.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {probation.map((p) => {
                const d = daysUntil(p.probationEndDate);
                return (
                  <div key={p.employeeId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ ...VALUE, fontSize: '0.9rem' }}>{p.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)' }}>{p.department}</div>
                    </div>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: d != null && d <= 7 ? 'var(--color-brand-amber)' : 'rgba(255,255,255,0.55)' }}>
                      {fmtDate(p.probationEndDate)}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </Panel>

        {/* Recent joiners */}
        <Panel accent="var(--color-success)" onClick={() => navigate('/hr/employees')} style={{ flex: '1 1 280px', padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL, marginBottom: 14 }}>
            <UserPlus size={15} color="var(--color-success)" /> Recent joiners
          </div>
          {loading ? <Skel w={140} h={20} /> : (joiners.length === 0 ? (
            <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.82rem' }}>No new joiners in the last 30 days.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {joiners.map((j) => (
                <div key={j.employeeId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ ...VALUE, fontSize: '0.9rem' }}>{j.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)' }}>{j.department}</div>
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.55)' }}>{fmtDate(j.joinDate)}</span>
                </div>
              ))}
            </div>
          ))}
        </Panel>
      </Motion.div>
      </div>
    </div>
  );
}
