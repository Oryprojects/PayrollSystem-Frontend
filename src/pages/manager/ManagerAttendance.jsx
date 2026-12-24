import NoteField from '../../components/common/NoteField';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  ChevronLeft, ChevronRight, Search, Flag, CloudOff,
  UploadCloud, CloudSync, CheckCircle2, AlertTriangle, X,
} from 'lucide-react';
import api from '../../services/api';
import AbsentNote from '../../components/AbsentNote';

// ── Color tokens ─────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)', greenB: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)', redB: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)', amberB: '#fde68a',
  violet: 'var(--color-primary)', violetL: '#f5f3ff',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const rateColor  = (r) => r >= 90 ? C.green : r >= 75 ? C.amber : C.red;
const statusStyle = (s) => {
  if (s === 'Approved') return { bg: C.greenL, txt: C.green };
  if (s === 'Pending')  return { bg: C.amberL, txt: C.amber };
  return { bg: '#f1f5f9', txt: C.faint };
};

// ── Mini progress bar ─────────────────────────────────────────────────────────
function RateBar({ value }) {
  const clamp = Math.min(100, Math.max(0, value || 0));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 110 }}>
      <span style={{ fontWeight: 700, color: rateColor(clamp), fontSize: '0.87rem', minWidth: 44 }}>
        {clamp.toFixed(1)}%
      </span>
      <div style={{ flex: 1, height: 5, background: C.border, borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${clamp}%`, borderRadius: 4, background: rateColor(clamp), transition: 'width 0.5s' }} />
      </div>
    </div>
  );
}

// ── Sync banner ────────────────────────────────────────────────────────
// The banner is derived from the rows the table shows, never from period metadata alone (MGR-ATT-001): when any
// team member has data the banner can not say "not yet synced"; when nobody has, it can not claim a source.
function SyncBanner({ syncSource, withDataCount, total }) {
  const notSynced = withDataCount === 0;
  // Real values are EXCEL / EXCEL_UPLOAD (row-level) and MANUAL_UPLOAD / API_MANUAL
  // (legacy period-level), PAYROLL_RECORD (a run with computed payroll but no attendance rows).
  const isExcel   = /EXCEL/i.test(syncSource || '');
  const isManual  = /MANUAL/i.test(syncSource || '');
  const isPayroll = /PAYROLL/i.test(syncSource || '');

  const style = notSynced
    ? { bg: C.amberL, txt: 'var(--color-warning-text)', border: C.amberB, icon: <AlertTriangle size={15} /> }
    : isExcel
    ? { bg: C.greenL, txt: 'var(--color-success-text)', border: C.greenB, icon: <UploadCloud size={15} /> }
    : isManual
    ? { bg: C.violetL, txt: '#6b21a8', border: '#e9d5ff', icon: <CheckCircle2 size={15} /> }
    : { bg: C.blueL, txt: 'var(--color-primary-hover)', border: 'var(--color-primary-light)', icon: <CloudSync size={15} /> };

  let text = notSynced
    ? 'No attendance data for this period yet. HR processes data from the HRMS API or Excel upload.'
    : isExcel
    ? 'Attendance sourced from HR Excel upload.'
    : isManual
    ? 'Attendance entered manually by HR.'
    : isPayroll
    ? 'Attendance taken from the payroll run for this period (present and LOP days).'
    : 'Attendance sourced from HRMS API sync.';
  if (!notSynced && withDataCount < total) {
    text += ` ${total - withDataCount} of ${total} team members have no attendance for this period.`;
  }

  return (
    <Motion.div
      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
      style={{
        marginBottom: 16, padding: '10px 16px', borderRadius: 11,
        fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 10,
        background: style.bg, color: style.txt, border: `1px solid ${style.border}`,
      }}
    >
      {style.icon}
      {text}
    </Motion.div>
  );
}

// ── Flag Modal ────────────────────────────────────────────────────────────────
function FlagModal({ emp, month, year, onClose, onSuccess }) {
  const [reason, setReason]   = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!reason.trim()) { toast.error('Please enter a reason.'); return; }
    setLoading(true);
    try {
      const { data } = await api.post('/manager/team/attendance/flag', {
        employeeId: emp.employeeId,
        month: `${MONTHS[month - 1]} ${year}`,
        reason,
      });
      toast.success(data?.message || 'Anomaly flagged. It is now in HR\'s Flagged queue.');
      onSuccess();
    } catch {
      toast.error('Failed to flag. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <Motion.div
        initial={{ scale: 0.92, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.92, opacity: 0, y: 16 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        style={{
          background: C.white, borderRadius: 18, padding: 28,
          width: '100%', maxWidth: 448,
          boxShadow: '0 24px 64px rgba(0,0,0,0.22)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: C.redL, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Flag size={17} color={C.red} />
            </div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: C.text }}>Flag Attendance Anomaly</h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.faint, padding: 4, display: 'flex' }}>
            <X size={18} />
          </button>
        </div>

        {/* Employee summary */}
        <div style={{ background: C.redL, borderRadius: 11, padding: '12px 16px', marginBottom: 18, fontSize: '0.84rem', color: 'var(--color-danger-text)', border: `1px solid ${C.redB}` }}>
          <div style={{ fontWeight: 700 }}>{emp.name} <span style={{ fontWeight: 400, opacity: 0.75 }}>({emp.employeeId})</span></div>
          <div style={{ marginTop: 4, opacity: 0.8 }}>{MONTHS[month - 1]} {year}{emp.absentDays != null ? ` · ${emp.absentDays} absent days` : ''} · {emp.lopDays} LOP days</div>
        </div>

        {/* Reason textarea */}
        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: C.text, marginBottom: 7 }}>
          Reason / Notes for HR <span style={{ color: C.red }}>*</span>
        </label>
        <NoteField
          value={reason} onChange={setReason} aria-label="Reason or notes for HR"
          placeholder="Describe the attendance anomaly or provide context…"
          style={{
            width: '100%', padding: '10px 13px', borderRadius: 11,
            border: `1.5px solid ${reason ? C.blue : C.border}`,
            fontSize: '0.87rem', resize: 'vertical', outline: 'none',
            boxSizing: 'border-box', fontFamily: 'inherit',
            transition: 'border-color 0.18s',
          }}
        />

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'flex-end' }}>
          <button onClick={onClose}
            style={{ padding: '9px 20px', borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, color: C.muted, fontWeight: 600, cursor: 'pointer', fontSize: '0.87rem' }}>
            Cancel
          </button>
          <Motion.button
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={handleSubmit} disabled={loading}
            style={{ padding: '9px 22px', borderRadius: 10, border: 'none', background: loading ? 'var(--color-danger)' : C.red, color: C.white, fontWeight: 600, cursor: 'pointer', fontSize: '0.87rem', display: 'flex', alignItems: 'center', gap: 7 }}
          >
            <Flag size={14} />
            {loading ? 'Flagging…' : 'Flag to HR'}
          </Motion.button>
        </div>
      </Motion.div>
    </Motion.div>
  );
}

// A pay month's attendance cycle (prev month's 21st → this month's 20th, see
// CLAUDE.md §6.2) isn't complete until the day after that 20th — before then
// there's nothing for HR to have synced, so it shouldn't be selectable.
const isCycleComplete = (m, y, today) => today > new Date(y, m - 1, 20, 23, 59, 59);

// Default to the latest pay month whose cycle has actually completed, not the
// raw calendar month — the current month's own cycle is usually still open.
const latestCompleteMonth = (today) => {
  let m = today.getMonth() + 1, y = today.getFullYear();
  if (!isCycleComplete(m, y, today)) { m -= 1; if (m === 0) { m = 12; y -= 1; } }
  return { m, y };
};

// ── Main Component ────────────────────────────────────────────────────────────
export default function ManagerAttendance() {
  const navigate  = useNavigate();
  const today     = new Date();
  const defaultPeriod = latestCompleteMonth(today);
  const [month, setMonth]       = useState(defaultPeriod.m);
  const [year,  setYear]        = useState(defaultPeriod.y);
  const [data,  setData]        = useState([]);
  const [loading, setLoading]   = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch]     = useState('');
  const [sortField, setSortField] = useState('name');
  const [sortDir,   setSortDir]   = useState('asc');
  const [flagTarget, setFlagTarget] = useState(null);

  // Only the newest request may write to the page. Clicking the month arrows quickly used to let a slow response for an
  // earlier month land after the later one and show the wrong period's numbers (MGR-ATT-002: no data bleed).
  const requestSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const { data: d } = await api.get('/manager/team/attendance', { params: { month, year } });
      if (seq !== requestSeq.current) return;
      setData(d);
      setLoadFailed(false);
    } catch {
      if (seq !== requestSeq.current) return;
      setData([]); setLoadFailed(true);
      toast.error('Failed to load attendance data.');
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { load(); }, [load]);

  // Navigate months
  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    const [nm, ny] = month === 12 ? [1, year + 1] : [month + 1, year];
    if (!isCycleComplete(nm, ny, today)) return;
    setMonth(nm); setYear(ny);
  };

  // Sort + filter
  const sorted = [...data].sort((a, b) => {
    const mul = sortDir === 'asc' ? 1 : -1;
    if (sortField === 'name') return mul * (a.name || '').localeCompare(b.name || '');
    if (sortField === 'rate') return mul * ((a.attendanceRate || 0) - (b.attendanceRate || 0));
    if (sortField === 'present') return mul * ((a.presentDays || 0) - (b.presentDays || 0));
    if (sortField === 'lop')  return mul * ((a.lopDays || 0) - (b.lopDays || 0));
    return 0;
  });

  const filtered = sorted.filter(e => {
    const q = search.toLowerCase();
    return !q || e.name?.toLowerCase().includes(q) || e.employeeId?.toLowerCase().includes(q);
  });

  const toggleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };

  const sortIcon = (field) => {
    if (sortField !== field) return <span style={{ color: C.faint, fontSize: '0.7rem', marginLeft: 3 }}>⇅</span>;
    return <span style={{ color: C.blue, fontSize: '0.7rem', marginLeft: 3 }}>{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  // Aggregates
  const totalPresent = data.reduce((s, e) => s + (e.presentDays || 0), 0);
  const totalAbsent  = data.reduce((s, e) => s + (e.absentDays  || 0), 0);
  const totalLOP     = data.reduce((s, e) => s + (e.lopDays     || 0), 0);
  const withData     = data.filter(e => e.hasData);
  const avgRate      = withData.length > 0 ? withData.reduce((s, e) => s + e.attendanceRate, 0) / withData.length : 0;

  const periodMeta    = data[0] || {};
  const syncSource    = periodMeta.periodSyncSource;
  const [nextM, nextY] = month === 12 ? [1, year + 1] : [month + 1, year];
  const atLatestAvailable = !isCycleComplete(nextM, nextY, today);

  const years = Array.from({ length: 3 }, (_, i) => today.getFullYear() - i);
  const availableMonths = MONTHS
    .map((m, i) => ({ label: m, value: i + 1 }))
    .filter(({ value }) => isCycleComplete(value, year, today));

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ───────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Team Attendance</h1>
          <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
            Monthly cycle view · {MONTHS[month - 1]} {year}
          </p>
        </div>

        {/* Month navigator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
            onClick={prevMonth} aria-label="Previous month"
            style={{ width: 36, height: 36, borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={16} color={C.muted} />
          </Motion.button>

          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            style={{ padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none' }}>
            {availableMonths.map(({ label, value }) => <option key={label} value={value}>{label}</option>)}
          </select>

          <select value={year} onChange={e => {
              const y = Number(e.target.value);
              setYear(y);
              if (!isCycleComplete(month, y, today)) {
                const latest = Array.from({ length: 12 }, (_, i) => i + 1)
                  .filter(m => isCycleComplete(m, y, today)).pop();
                setMonth(latest || 1);
              }
            }}
            style={{ padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none' }}>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>

          <Motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
            onClick={nextMonth} disabled={atLatestAvailable} aria-label="Next month"
            style={{ width: 36, height: 36, borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, cursor: atLatestAvailable ? 'not-allowed' : 'pointer', opacity: atLatestAvailable ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronRight size={16} color={C.muted} />
          </Motion.button>
        </div>
      </Motion.div>

      {/* ── KPI Summary ──────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.38 }}
        style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 22 }}
      >
        {[
          { label: 'Total Present', value: totalPresent, color: C.green,  colorL: C.greenL, icon: 'event_available' },
          { label: 'Total Absent', value: totalAbsent, color: C.blue, colorL: C.blueL, icon: 'beach_access'    },
          { label: 'Total LOP',     value: totalLOP,     color: C.amber,  colorL: C.amberL, icon: 'money_off'       },
          { label: 'Avg Rate',      value: `${avgRate.toFixed(1)}%`, color: C.blue, colorL: C.blueL, icon: 'trending_up' },
        ].map(kpi => (
          <div key={kpi.label} style={{
            flex: '1 1 155px', background: C.white, borderRadius: 13, padding: '16px 20px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`,
            borderLeft: `4px solid ${kpi.color}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
              <span className="material-icons" style={{ color: kpi.color, fontSize: '1.05rem' }}>{kpi.icon}</span>
              <span style={{ fontSize: '0.77rem', color: C.muted, fontWeight: 500 }}>{kpi.label}</span>
            </div>
            <div style={{ fontSize: '1.55rem', fontWeight: 800, color: C.text }}>{loading ? '—' : kpi.value}</div>
          </div>
        ))}
      </Motion.div>

      {/* Sync banner */}
      {!loading && data.length > 0 && (
        <SyncBanner syncSource={syncSource} withDataCount={withData.length} total={data.length} />
      )}

      {/* ── Search ───────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 360 }}>
          <Search size={14} color={C.faint} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search employee…"
            style={{ width: '100%', padding: '8px 12px 8px 34px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', outline: 'none', background: C.white, boxSizing: 'border-box' }} />
        </div>
        {!loading && (
          <div style={{ fontSize: '0.8rem', color: C.faint }}>
            {filtered.length} of {data.length} employees
            {withData.length < data.length && ` · ${data.length - withData.length} without data`}
          </div>
        )}
      </div>

      {/* ── Table ────────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, duration: 0.42 }}
        style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
      >
        {loading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: C.faint, fontSize: '0.9rem' }}>
            <div style={{ marginBottom: 8 }}>Loading attendance data…</div>
          </div>
        ) : (filtered.length === 0 || (data.length > 0 && withData.length === 0 && !search.trim())) ? (
          <div style={{ padding: '56px', textAlign: 'center', color: C.faint }}>
            <CloudOff size={32} style={{ marginBottom: 10, opacity: 0.3 }} />
            {/* Three different situations used to share one "No attendance data" message (BUG-011). */}
            <div style={{ fontSize: '0.94rem', fontWeight: 600, color: C.muted, marginBottom: 6 }}>
              {loadFailed
                ? 'Could not load team attendance'
                : data.length === 0
                ? 'No employees report to you'
                : search.trim()
                ? `No one in your team matches "${search.trim()}"`
                : `No attendance data for ${MONTHS[month - 1]} ${year}`}
            </div>
            <div style={{ fontSize: '0.8rem', maxWidth: 380, margin: '0 auto' }}>
              {loadFailed
                ? 'Something went wrong while loading. Change the month or reload the page to try again.'
                : data.length === 0
                ? 'This page lists your direct reports. If someone should be here, ask HR to set you as their Reporting Manager (your email address).'
                : search.trim()
                ? 'Team Attendance only lists your direct reports. If this person should be in your team, ask HR to set you as their Reporting Manager.'
                : 'HR syncs attendance from the HRMS system or uploads an Excel sheet. Data appears once HR processes it.'}
            </div>
          </div>
        ) : (
          <>
          <AbsentNote style={{ padding: '0 16px 8px' }} />
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: C.bg, borderBottom: `2px solid ${C.border}` }}>
                  {[
                    { key: 'name',    label: 'Employee',    sortable: true  },
                    { key: 'dept',    label: 'Department',  sortable: false },
                    { key: 'present', label: 'Present',     sortable: true  },
                    { key: 'absent',  label: 'Absent',  sortable: false },
                    { key: 'lop',     label: 'LOP',         sortable: true  },
                    { key: 'rate',    label: 'Rate',        sortable: true  },
                    { key: 'status',  label: 'Status',      sortable: false },
                    { key: 'action',  label: 'Action',      sortable: false },
                  ].map(col => (
                    <th key={col.key}
                      onClick={col.sortable ? () => toggleSort(col.key) : undefined}
                      style={{
                        padding: '11px 14px', textAlign: 'left', color: C.muted, fontWeight: 600,
                        whiteSpace: 'nowrap', fontSize: '0.77rem', letterSpacing: '0.02em',
                        cursor: col.sortable ? 'pointer' : 'default',
                        userSelect: 'none',
                      }}
                    >
                      {col.label}{col.sortable && sortIcon(col.key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp, idx) => {
                  const ss = statusStyle(emp.status);
                  const canFlag = emp.hasData && (emp.lopDays > 0 || emp.absentDays > 2);
                  return (
                    <tr key={emp.employeeId}
                      style={{ borderBottom: `1px solid ${C.border}`, transition: 'background 0.12s', animationDelay: `${idx * 0.03}s` }}
                      onMouseEnter={e => e.currentTarget.style.background = C.bg}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '12px 14px', cursor: 'pointer' }}
                        onClick={() => navigate(`/manager/team/${emp.employeeId}`)}>
                        <div style={{ fontWeight: 600, color: C.text }}>{emp.name}</div>
                        <div style={{ fontSize: '0.7rem', color: C.faint }}>{emp.employeeId}</div>
                      </td>
                      <td style={{ padding: '12px 14px', color: C.textMid }}>{emp.department || '—'}</td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: C.green }}>
                        {emp.presentDays}
                        {emp.presentExceedsWorkingDays && (
                          <span
                            role="img" tabIndex={0} data-testid="present-exceeds-working-days"
                            title={`Present days (${emp.recordedPresentDays ?? emp.presentDays}) exceeds the ${emp.workingDays} working days of this period. Please verify attendance data.`}
                            aria-label={`Present days (${emp.recordedPresentDays ?? emp.presentDays}) exceeds the ${emp.workingDays} working days of this period. Please verify attendance data.`}
                            style={{ marginLeft: 6, color: C.amber, display: 'inline-flex', verticalAlign: 'middle', cursor: 'help' }}
                          >
                            <AlertTriangle size={14} />
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: emp.absentDays > 0 ? 'var(--color-primary)' : C.faint }}>{emp.absentDays}</td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: emp.lopDays > 0 ? C.amber : C.faint }}>{emp.lopDays}</td>
                      <td style={{ padding: '12px 14px' }}>
                        {emp.hasData ? <RateBar value={emp.attendanceRate} /> : <span style={{ color: C.faint }}>—</span>}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 600, background: ss.bg, color: ss.txt, width: 'fit-content' }}>
                            {emp.status || 'No Data'}
                          </span>
                          {emp.source && (
                            <span style={{ fontSize: '0.65rem', fontWeight: 600, color: /EXCEL/i.test(emp.source) ? 'var(--color-success)' : 'var(--color-primary-hover)' }}>
                              {/EXCEL/i.test(emp.source) ? '📄 Excel' : '☁️ HRMS'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        {canFlag && (
                          <Motion.button
                            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                            onClick={() => setFlagTarget(emp)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 5,
                              padding: '5px 12px', borderRadius: 8, cursor: 'pointer',
                              background: C.redL, color: C.red, fontWeight: 600,
                              fontSize: '0.74rem', border: `1px solid ${C.redB}`,
                            }}
                          >
                            <Flag size={12} /> Flag
                          </Motion.button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Motion.div>

      {/* ── Flag modal ───────────────────────────────── */}
      <AnimatePresence>
        {flagTarget && (
          <FlagModal
            emp={flagTarget}
            month={month}
            year={year}
            onClose={() => setFlagTarget(null)}
            onSuccess={() => setFlagTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
