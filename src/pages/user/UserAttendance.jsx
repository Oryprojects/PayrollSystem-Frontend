import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Calendar, CheckCircle2, Clock, Minus,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import { DataTable } from '../../components/ui-kit/ResponsiveTable';
import { canonMonth } from '../../utils/monthName';
import AttendanceDaysCard from './AttendanceDaysCard';
import AbsentNote from '../../components/AbsentNote';

// ── Color tokens ─────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  orange: '#ea580c', orangeL: 'var(--color-warning-light)',
  violet: 'var(--color-primary-hover)', violetL: '#e0e7ff',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const cycleStatus = (st) => {
  const s = (st || '').toUpperCase();
  // 'Synced'/'Locked'/'Completed' are the real values the backend sends for confirmed
  // attendance (found 2026-08-21 — this map previously only recognized APPROVED/PENDING/
  // REJECTED/DRAFT, none of which the backend actually returns, so every real row fell
  // through to the same neutral gray as an unresolved anomaly).
  if (s === 'APPROVED' || s === 'SYNCED' || s === 'LOCKED' || s === 'COMPLETED') return { bg: C.greenL,  txt: C.green  };
  if (s === 'ANOMALY')  return { bg: C.redL,    txt: C.red    };
  if (s === 'PENDING' || s === 'GENERATED') return { bg: C.amberL,  txt: C.amber  };
  return { bg: '#f1f5f9', txt: C.muted };
};

// ── Skeleton ─────────────────────────────────────────────────────────────────
function Sk({ h = 80, r = 12 }) {
  return <div style={{ height: h, borderRadius: r, background: 'var(--color-hairline)', animation: 'sk 1.5s ease-in-out infinite alternate' }} />;
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function UserAttendance() {
  const today = new Date();
  // ?month=&year= lets the dashboard deep-link to the cycle it is showing (BUG-001).
  const [searchParams] = useSearchParams();
  const qMonth = Number(searchParams.get('month'));
  const qYear  = Number(searchParams.get('year'));
  const validQ = qMonth >= 1 && qMonth <= 12 && qYear >= 2000 && qYear <= today.getFullYear();
  const [month,   setMonth]   = useState(validQ ? qMonth : today.getMonth() + 1);
  const [year,    setYear]    = useState(validQ ? qYear : today.getFullYear());
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [underReview, setUnderReview] = useState(false);
  const [loading, setLoading] = useState(true);
  // Without a deep link the page must not open on the calendar month: attendance only exists for cycles that
  // were synced and locked, so "this month" is usually empty and every card read "—". Open on the newest month
  // that has attendance (the same period the dashboard shows) and only then load it.
  const [ready, setReady] = useState(validQ);

  useEffect(() => {
    if (validQ) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/employee/attendance');
        // The server lists the newest month first. canonMonth, not Date parsing, so "Sept" / "AUG" / "8" still land.
        const newest = (data.records || [])[0];
        if (!cancelled && newest?.month && newest?.year) {
          const m = MONTHS.indexOf(canonMonth(newest.month)) + 1;
          if (m >= 1 && m <= 12) { setMonth(m); setYear(Number(newest.year)); }
        }
      } catch { /* fall back to the current month */ }
      finally { if (!cancelled) setReady(true); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    try {
      const { data } = await api.get('/employee/attendance', { params: { month, year } });
      setRecords(data.records || []);
      setUnderReview(Boolean(data.underReview));
      setSummary(data.summary || { present: 0, paidLeave: 0, lop: 0, total: 0 });
    } catch {
      // A fetch failure used to render the same empty state as a genuinely
      // attendance-free month — surface it instead of hiding it.
      toast.error('Could not load your attendance. Please try again.');
      setRecords([]); setSummary(null); setUnderReview(false);
    } finally {
      setLoading(false);
    }
  }, [month, year, ready]);

  useEffect(() => { load(); }, [load]);

  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    const isCur = month === today.getMonth() + 1 && year === today.getFullYear();
    if (isCur) return;
    if (month === 12) { setMonth(1); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  const isCurrent = month === today.getMonth() + 1 && year === today.getFullYear();
  const CUR_MONTH = today.getMonth() + 1;
  const CUR_YEAR  = today.getFullYear();
  // Past 4 years + current — never a future year. The `nextMonth` arrow above
  // already refuses to advance past the current month, but that only guards
  // itself; these two <select>s had no such limit and could jump straight to
  // e.g. December 2028 in one click, landing on a month that can never have
  // any attendance (found 2026-09-08). Same restriction HRAttendance.jsx
  // already applies for HR's month/year pickers — mirrored here.
  const years     = Array.from({ length: 5 }, (_, i) => CUR_YEAR - 4 + i);

  // A period with no confirmed attendance has nothing to summarise, so it gets the message below and NO summary cards:
  // cards of 0 (or even of "—") above "No records for August 2026" read as "present 0, paid leave 0" and contradict the
  // payslip shown elsewhere (BUG-005). While loading there are placeholders, never stale numbers.
  const hasData = !loading && records.length > 0;

  const totalLop = records.reduce((s, r) => s + (r.lopDays || 0), 0);

  // Denominator must include LOP days too, not just present+absent — omitting it
  // inflated attendancePct whenever any LOP existed (same bug class found and fixed
  // 2026-09-01 on the dashboards; this sibling page never got the fix, found 2026-09-08).
  // Percentage comes from the backend (same helper as the dashboard) so the two
  // screens can never disagree (BUG-001).
  const attendancePct = summary?.attendancePercentage != null
    ? summary.attendancePercentage.toFixed(1)
    : '—';

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ───────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>My Attendance</h1>
          <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
            Review your daily logs and monthly summary · {MONTHS[month - 1]} {year}
          </p>
        </div>

        {/* Month navigator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
            onClick={prevMonth}
            style={{ width: 36, height: 36, borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={16} color={C.muted} />
          </Motion.button>

          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            style={{ padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none' }}>
            {MONTHS.map((m, i) => (i + 1 > CUR_MONTH && year >= CUR_YEAR) ? null : <option key={m} value={i + 1}>{m}</option>)}
          </select>

          <select value={year} onChange={e => {
              const y = Number(e.target.value);
              setYear(y);
              if (y === CUR_YEAR && month > CUR_MONTH) setMonth(CUR_MONTH);
            }}
            style={{ padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none' }}>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>

          <Motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
            onClick={nextMonth} disabled={isCurrent}
            style={{ width: 36, height: 36, borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, cursor: isCurrent ? 'not-allowed' : 'pointer', opacity: isCurrent ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronRight size={16} color={C.muted} />
          </Motion.button>
        </div>
      </Motion.div>

      {/* ── KPI Summary ──────────────────────────────── */}
      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 14, marginBottom: 22 }}>
          {[1, 2, 3, 4].map(i => <Sk key={i} h={72} r={13} />)}
        </div>
      )}
      {hasData && (
      <Motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.38 }}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 14, marginBottom: 22 }}
      >
        {[
          { label: 'Present Days', value: summary?.present ?? 0, color: C.green,  icon: <CheckCircle2 size={17} color={C.green}  /> },
          // Paid leave = days marked 'A' (allocated leave, decided by HRMS) + half of each paid half-day. It never reduces pay.
          // A month rebuilt from a payslip has no paid-leave count at all: "—", not an invented 0.
          { label: 'Absent',   value: summary?.paidLeaveKnown === false ? '—' : (summary?.paidLeave ?? 0), color: C.violet, icon: <Clock        size={17} color={C.violet} /> },
          { label: 'LOP Days',     value: totalLop,                                color: C.orange, icon: <Minus        size={17} color={C.orange} /> },
          { label: 'Attendance %', value: attendancePct === '—' ? '—' : `${attendancePct}%`, color: C.blue, icon: <Calendar size={17} color={C.blue} /> },
        ].map(kpi => (
          <div key={kpi.label} data-testid="attendance-kpi" style={{
            background: C.white, borderRadius: 13, padding: '15px 18px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`,
            borderLeft: `4px solid ${kpi.color}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
              {kpi.icon}
              <span style={{ fontSize: '0.75rem', color: C.muted, fontWeight: 500 }}>{kpi.label}</span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: C.text }}>{kpi.value}</div>
          </div>
        ))}
      </Motion.div>
      )}
      {hasData && <AbsentNote style={{ marginTop: -12, marginBottom: 18 }} />}

      {/* ── Table ────────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, duration: 0.42 }}
        style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
      >
        {loading ? (
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1,2,3,4,5,6,7].map(i => <Sk key={i} h={46} />)}
          </div>
        ) : records.length === 0 ? (
          <div style={{ padding: '64px', textAlign: 'center', color: C.faint }}>
            <Calendar size={36} style={{ display: 'block', margin: '0 auto 12px', opacity: 0.3 }} />
            <div style={{ fontSize: '0.94rem', fontWeight: 600, color: C.muted, marginBottom: 6 }}>
              {underReview
                ? `${MONTHS[month - 1]} ${year} attendance is under HR review`
                : `No records for ${MONTHS[month - 1]} ${year}`}
            </div>
            <div style={{ fontSize: '0.81rem', maxWidth: 340, margin: '0 auto' }}>
              {underReview
                ? 'Your attendance for this period has been received. It appears here once HR confirms it, so you never see numbers that can still change.'
                : "Attendance for this period hasn't been synced yet. It appears here once it is confirmed."}
            </div>
          </div>
        ) : (
          // Simple personal-attendance table → DataTable: real table on desktop,
          // per-row label→value cards on mobile (no totals footer / inputs).
          <DataTable
            keyField="_n"
            rows={records.map((rec, idx) => ({ ...rec, _n: idx + 1 }))}
            columns={[
              { key: '_n', label: '#' },
              { key: 'presentDays', label: 'Present Days',
                render: r => <span style={{ fontWeight: 700, color: C.green }}>{r.presentDays ?? '—'}</span> },
              { key: 'paidLeaveDays', label: 'Absent',
                render: r => <span style={{ fontWeight: 700, color: C.violet }}>{r.paidLeaveDays ?? '—'}</span> },
              { key: 'lopDays', label: 'LOP Days',
                render: r => <span style={{ fontWeight: 700, color: C.orange }}>{r.lopDays ?? '—'}</span> },
              { key: 'status', label: 'Status', render: r => {
                const ss = cycleStatus(r.status);
                return (
                  <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 600, background: ss.bg, color: ss.txt }}>
                    {r.status || '—'}
                  </span>
                );
              } },
            ]}
          />
        )}
      </Motion.div>

      {/* ── Day by day (BUG-008): which days were LOP, and that no weekend or holiday was ─────── */}
      {hasData && <AttendanceDaysCard month={month} year={year} />}

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
