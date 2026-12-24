import { formatCalendarDate } from '../../utils/dateTime';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Search, Users, MapPin, Briefcase, Mail, Calendar, ChevronRight, X, CalendarCheck, AlertCircle } from 'lucide-react';
import api from '../../services/api';

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Color tokens ─────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const DEPT_PALETTE = {
  Engineering: 'var(--color-primary)', Design: '#8B5CF6', Marketing: '#06B6D4',
  Sales: 'var(--color-success)', Finance: 'var(--color-brand-amber-deep)', HR: 'var(--color-danger)',
  Operations: 'var(--color-ink-muted)', Product: '#A855F7', Legal: '#0891B2',
  IT: 'var(--color-primary-hover)', Admin: 'var(--color-primary)',
};
const deptColor = (d) => DEPT_PALETTE[d] || 'var(--color-ink-muted)';

// Matches AddEmployeeWizard.jsx's create-time department options — see the
// departments filter below for why this list exists here too.
const DEPARTMENT_OPTIONS = ['Engineering', 'Sales', 'Marketing', 'Human Resources', 'Finance', 'Operations', 'Design', 'Product', 'Legal', 'Support', 'Management'];

// Covers all 7 real Employee.status values (see EditEmployeeModal's Status dropdown).
// 'Inactive' is deliberately absent — nothing in the app ever sets it.
const STATUS = {
  Active:          { bg: 'var(--color-success-light)', txt: 'var(--color-success)', dot: 'var(--color-success)' },
  Probation:       { bg: 'var(--color-warning-light)', txt: 'var(--color-brand-amber-deep)', dot: 'var(--color-brand-amber-deep)' },
  'Notice Period': { bg: 'var(--color-warning-light)', txt: 'var(--color-brand-amber-deep)', dot: 'var(--color-brand-amber-deep)' },
  'On Leave':      { bg: 'var(--color-warning-light)', txt: 'var(--color-brand-amber-deep)', dot: 'var(--color-brand-amber-deep)' },
  Terminated:      { bg: 'var(--color-danger-light)', txt: 'var(--color-danger)', dot: 'var(--color-danger)' },
  Absconded:       { bg: 'var(--color-danger-light)', txt: 'var(--color-danger)', dot: 'var(--color-danger)' },
  Deceased:        { bg: 'var(--color-danger-light)', txt: 'var(--color-danger)', dot: 'var(--color-danger)' },
};
const statusStyle = (s) => STATUS[s] || { bg: '#f1f5f9', txt: 'var(--color-ink-muted)', dot: 'var(--color-ink-muted)' };

const TYPE_BADGE = {
  'Full-Time': { bg: 'var(--color-primary-light)', txt: 'var(--color-primary-hover)' },
  'Part-Time': { bg: 'var(--color-success-light)', txt: 'var(--color-success)' },
  Contract:    { bg: 'var(--color-warning-light)', txt: 'var(--color-brand-amber-deep)' },
  Intern:      { bg: '#faf5ff', txt: '#7e22ce' },
};
const typeBadge = (t) => TYPE_BADGE[t] || { bg: '#f1f5f9', txt: 'var(--color-ink-muted)' };

// ── Avatar ───────────────────────────────────────────────────────────────────
function Avatar({ name, size = 52 }) {
  const initials = (name || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const hue = ((name || '').charCodeAt(0) * 37 + (name || '').charCodeAt(1) * 13) % 360;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: `hsl(${hue},55%,88%)`, color: `hsl(${hue},55%,28%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 800, fontSize: size * 0.34, userSelect: 'none',
    }}>
      {initials}
    </div>
  );
}

// ── Skeleton ─────────────────────────────────────────────────────────────────
function CardSkeleton() {
  return (
    <div style={{ background: C.white, borderRadius: 16, overflow: 'hidden', border: `1px solid ${C.border}` }}>
      <div style={{ height: 4, background: 'var(--color-hairline)' }} />
      <div style={{ padding: '18px 20px' }}>
        <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--color-hairline)', animation: 'sk 1.5s infinite alternate' }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center' }}>
            <div style={{ height: 14, background: 'var(--color-hairline)', borderRadius: 6, animation: 'sk 1.5s infinite alternate' }} />
            <div style={{ height: 11, width: '60%', background: 'var(--color-hairline)', borderRadius: 6, animation: 'sk 1.5s infinite alternate' }} />
          </div>
        </div>
        <div style={{ height: 10, background: 'var(--color-hairline)', borderRadius: 6, marginBottom: 8, animation: 'sk 1.5s infinite alternate' }} />
        <div style={{ height: 10, width: '70%', background: 'var(--color-hairline)', borderRadius: 6, animation: 'sk 1.5s infinite alternate' }} />
      </div>
    </div>
  );
}

// This month's attendance rate → color, same scale the manager already sees on
// the dashboard (green ≥90, amber ≥75, red below) so the two pages agree.
const rateColor = (r) => r >= 90 ? C.green : r >= 75 ? C.amber : C.red;

// ── Employee Card ─────────────────────────────────────────────────────────────
function EmpCard({ emp, onClick }) {
  const dc  = deptColor(emp.department);
  const ss  = statusStyle(emp.status);
  const tb  = emp.employmentType ? typeBadge(emp.employmentType) : null;
  const att = emp.attendance;

  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }}
      whileHover={{ y: -5, boxShadow: '0 18px 48px rgba(0,0,0,0.11)' }}
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      style={{
        background: C.white, borderRadius: 16, overflow: 'hidden',
        border: `1px solid ${C.border}`, cursor: 'pointer',
        boxShadow: '0 2px 10px rgba(0,0,0,0.05)', transition: 'box-shadow 0.18s',
      }}
    >
      {/* Department color bar */}
      <div style={{ height: 4, background: dc }} />

      <div style={{ padding: '18px 20px 16px' }}>
        {/* Top row: avatar + name + status */}
        <div style={{ display: 'flex', gap: 13, alignItems: 'flex-start', marginBottom: 12 }}>
          <Avatar name={emp.name} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: C.text, fontSize: '0.93rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {emp.name}
            </div>
            <div style={{ fontSize: '0.73rem', color: C.faint, marginTop: 1 }}>{emp.employeeId}</div>
            <div style={{ fontSize: '0.79rem', color: dc, fontWeight: 600, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {emp.designation || '—'}
            </div>
          </div>
          <span style={{
            padding: '3px 9px', borderRadius: 20, fontSize: '0.69rem', fontWeight: 700,
            background: ss.bg, color: ss.txt, flexShrink: 0, height: 'fit-content',
            display: 'flex', alignItems: 'center', gap: 4,
          }}>
            <span style={{ width: 5, height: 5, borderRadius: '50%', background: ss.dot }} />
            {emp.status}
          </span>
        </div>

        {/* Meta chips */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, fontSize: '0.74rem', color: C.muted }}>
          {emp.department && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <Briefcase size={11} style={{ flexShrink: 0 }} /> {emp.department}
            </span>
          )}
          {emp.workLocation && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <MapPin size={11} style={{ flexShrink: 0 }} /> {emp.workLocation}
            </span>
          )}
          {tb && (
            <span style={{ padding: '2px 7px', borderRadius: 8, background: tb.bg, color: tb.txt, fontWeight: 600 }}>
              {emp.employmentType}
            </span>
          )}
        </div>

        {/* Email */}
        {emp.email && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.73rem', color: C.faint, marginBottom: 10, overflow: 'hidden' }}>
            <Mail size={11} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{emp.email}</span>
          </div>
        )}

        {/* This month's attendance — omitted entirely (not a placeholder note) when
            nothing's synced yet, per manager feedback 2026-09-07: a "not synced" note
            on every not-yet-synced card added noise without telling the manager
            anything actionable. */}
        {att?.hasData && (
          <div style={{ padding: '10px 12px', borderRadius: 10, background: C.bg, marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: '0.71rem', color: C.muted, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                <CalendarCheck size={11} /> This month
              </span>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: rateColor(att.attendanceRate) }}>
                {att.attendanceRate}%
              </span>
            </div>
            <div style={{ height: 5, borderRadius: 3, background: C.border, overflow: 'hidden', marginBottom: 6 }}>
              <div style={{
                height: '100%', width: `${Math.min(100, att.attendanceRate)}%`,
                background: rateColor(att.attendanceRate), borderRadius: 3,
                transition: 'width 0.4s ease',
              }} />
            </div>
            <div style={{ fontSize: '0.7rem', color: C.faint }}>
              {att.presentDays} present · {att.absentDays} absent (paid leave){att.lopDays > 0 ? ` · ${att.lopDays} LOP` : ''} of {att.workingDays} working days
            </div>
          </div>
        )}

        {/* Footer: join date + arrow */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
          <span style={{ fontSize: '0.71rem', color: C.faint, display: 'flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={10} />
            {emp.joinDate
              ? formatCalendarDate(emp.joinDate, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-IN')
              : 'Join date N/A'}
          </span>
          <ChevronRight size={14} color={C.faint} />
        </div>
      </div>
    </motion.div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function Team() {
  const navigate = useNavigate();
  const [team, setTeam]                 = useState([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState(null);
  const [search, setSearch]             = useState('');
  const [deptFilter, setDeptFilter]     = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // /manager/team/attendance defaults to the CURRENT calendar month when called
      // without params — under the 21st-20th pay-cycle convention that's always the
      // still-open period, so every card would silently show no "This month" data
      // (same bug ManagerDashboard.jsx already works around, found 2026-09-01/08).
      // Resolve the same last-complete period dashboard stats already computes and
      // pass it explicitly, so this page agrees with the Dashboard and Attendance page.
      const statsRes = await api.get('/manager/dashboard/stats').catch(() => null);
      const period = statsRes?.data?.attendancePeriod; // e.g. "August 2026"
      let attParams = {};
      if (period) {
        const [monthName, yearStr] = period.split(' ');
        const monthIdx = MONTH_NAMES.indexOf(monthName);
        if (monthIdx >= 0 && yearStr) attParams = { month: monthIdx + 1, year: Number(yearStr) };
      }

      const [{ data }, attendance] = await Promise.all([
        api.get('/manager/team'),
        api.get('/manager/team/attendance', { params: attParams }).then(r => r.data).catch(() => []),
      ]);
      const attByEmp = new Map(attendance.map(a => [a.employeeId, a]));
      setTeam(data.map(e => ({ ...e, attendance: attByEmp.get(e.employeeId) || null })));
    } catch {
      setTeam([]);
      setError('Failed to load your team. Please try again.');
      toast.error('Failed to load your team.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Full company department list (matches AddEmployeeWizard's create-time
  // options — the closest thing this codebase has to a canonical set; see
  // CLAUDE.md §11 on department having no real master-data table) merged with
  // whatever's actually on this manager's team, so the filter always offers
  // every department to pick from instead of only the ones this particular
  // team happens to already contain.
  const departments = ['All', ...new Set([...DEPARTMENT_OPTIONS, ...team.map(e => e.department).filter(Boolean)])];
  const statuses    = ['All', ...new Set(team.map(e => e.status).filter(Boolean))];

  const filtered = team.filter(e => {
    const q = search.toLowerCase();
    const matchQ = !q || [e.name, e.employeeId, e.email, e.designation].some(f => f?.toLowerCase().includes(q));
    return matchQ
      && (deptFilter   === 'All' || e.department === deptFilter)
      && (statusFilter === 'All' || e.status     === statusFilter);
  });

  const countByStatus = (s) => team.filter(e => e.status === s).length;

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ───────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ marginBottom: 24 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <div style={{ width: 38, height: 38, borderRadius: 11, background: `${C.blue}12`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Users size={18} color={C.blue} />
          </div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>My Team</h1>
        </div>
        <p style={{ margin: 0, color: C.muted, fontSize: '0.87rem', paddingLeft: 50 }}>
          {loading ? 'Loading…' : `${team.length} direct reports`}
        </p>
      </motion.div>

      {/* ── Error banner ─────────────────────────────── */}
      {error && !loading && (
        <motion.div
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
        </motion.div>
      )}

      {/* ── Search + Filters ─────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.38 }}
        style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}
      >
        {/* Search */}
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search size={14} color={C.faint} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search name, ID, email, role…"
            style={{
              width: '100%', padding: '9px 12px 9px 34px', borderRadius: 11,
              border: `1.5px solid ${search ? C.blue : C.border}`, fontSize: '0.87rem',
              outline: 'none', background: C.white, boxSizing: 'border-box',
              transition: 'border-color 0.18s', boxShadow: search ? `0 0 0 3px ${C.blueL}` : 'none',
            }}
          />
          {search && (
            <button onClick={() => setSearch('')}
              style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
              <X size={13} color={C.faint} />
            </button>
          )}
        </div>

        {/* Department filter */}
        <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)}
          style={{ padding: '9px 14px', borderRadius: 11, border: `1.5px solid ${deptFilter !== 'All' ? C.blue : C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none', minWidth: 130 }}>
          {departments.map(d => <option key={d}>{d}</option>)}
        </select>

        {/* Status filter */}
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          style={{ padding: '9px 14px', borderRadius: 11, border: `1.5px solid ${statusFilter !== 'All' ? C.blue : C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none', minWidth: 120 }}>
          {statuses.map(s => <option key={s}>{s}</option>)}
        </select>
      </motion.div>

      {/* ── Status quick-chips ────────────────────────── */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15, duration: 0.38 }}
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }}
      >
        {['Active', 'Probation'].map(s => {
          const count  = countByStatus(s);
          const ss     = statusStyle(s);
          const active = statusFilter === s;
          return (
            <button key={s}
              onClick={() => setStatusFilter(active ? 'All' : s)}
              style={{
                padding: '4px 14px', borderRadius: 20, fontSize: '0.77rem', fontWeight: 600,
                background: active ? ss.txt : ss.bg, color: active ? C.white : ss.txt,
                border: `1px solid ${ss.dot}40`, cursor: 'pointer', transition: 'all 0.15s',
              }}
            >
              {count} {s}
            </button>
          );
        })}
        {(search || deptFilter !== 'All' || statusFilter !== 'All') && (
          <button
            onClick={() => { setSearch(''); setDeptFilter('All'); setStatusFilter('All'); }}
            style={{
              padding: '4px 12px', borderRadius: 20, fontSize: '0.77rem', fontWeight: 600,
              background: 'var(--color-surface-sunken)', color: C.muted, border: `1px solid ${C.border}`, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 4,
            }}
          >
            <X size={11} /> Clear filters
          </button>
        )}
      </motion.div>

      {/* ── Cards Grid ───────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 16 }}>
          {[1,2,3,4,5,6].map(i => <CardSkeleton key={i} />)}
        </div>
      ) : error ? (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          style={{ textAlign: 'center', padding: '72px 0', color: C.red }}
        >
          <AlertCircle size={40} style={{ marginBottom: 14, opacity: 0.6 }} />
          <div style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 6 }}>Couldn't load your team</div>
          <div style={{ fontSize: '0.84rem', color: C.faint }}>{error}</div>
        </motion.div>
      ) : filtered.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          style={{ textAlign: 'center', padding: '72px 0', color: C.faint }}
        >
          <Users size={40} style={{ marginBottom: 14, opacity: 0.3 }} />
          <div style={{ fontSize: '1rem', fontWeight: 600, color: C.muted, marginBottom: 6 }}>
            {search || deptFilter !== 'All' || statusFilter !== 'All' ? 'No team members match' : 'No one reports to you yet'}
          </div>
          <div style={{ fontSize: '0.84rem', maxWidth: 380, margin: '0 auto' }}>
            {search || deptFilter !== 'All' || statusFilter !== 'All'
              ? 'Try adjusting your filters or search query.'
              : 'This page lists your direct reports. If someone should be here, ask HR to set you as their Reporting Manager (your email address).'}
          </div>
        </motion.div>
      ) : (
        <motion.div
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.055 } } }}
          initial="hidden" animate="visible"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 16 }}
        >
          {filtered.map(emp => (
            <EmpCard
              key={emp.employeeId}
              emp={emp}
              onClick={() => navigate(`/manager/team/${emp.employeeId}`)}
            />
          ))}
        </motion.div>
      )}

      {/* Result count */}
      {!loading && filtered.length > 0 && filtered.length !== team.length && (
        <div style={{ textAlign: 'center', marginTop: 24, fontSize: '0.82rem', color: C.faint }}>
          Showing {filtered.length} of {team.length} team members
        </div>
      )}

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
