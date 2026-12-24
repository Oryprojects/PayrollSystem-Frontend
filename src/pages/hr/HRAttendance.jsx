import AttendanceDaysCard from '../user/AttendanceDaysCard';
import AttendanceRegisterPanel from './AttendanceRegisterPanel';
import { useState, useEffect, useCallback, Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, Calendar, IndianRupee, AlertTriangle, ChevronDown, ChevronUp,
  ArrowRight, Clock,
} from 'lucide-react';
import api from '../../services/api';
import { formatINR } from '../../utils/formatINR';
import { C, fonts, Badge, StatCard } from '../../components/ui-kit';
import AbsentNote from '../../components/AbsentNote';

// ─── Month/Year helpers ────────────────────────────────────────────────────
const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

const nowDate     = new Date();
const DEFAULT_MONTH = MONTHS[nowDate.getMonth()];
const DEFAULT_YEAR  = nowDate.getFullYear();
// 1-based, for keeping the period dropdown from offering a month that hasn't
// happened yet (found 2026-09-03: Oct/Nov/Dec 2026 and all of 2027 were
// selectable here, landing on a period with no attendance and a nonsense 0%).
const CUR_MONTH = nowDate.getMonth() + 1;
const CUR_YEAR  = nowDate.getFullYear();

// ─── Status badge colours ──────────────────────────────────────────────────
const STATUS_COLORS = {
  PENDING_REVIEW: { bg: 'var(--color-warning-light)', color: 'var(--color-warning-text)', label: 'Pending Review' },
  APPROVED:       { bg: 'var(--color-success-light)', color: 'var(--color-success-text)', label: 'Approved' },
  LOCKED:         { bg: 'var(--color-danger-light)', color: 'var(--color-danger-text)', label: 'Locked' },
  PAID:           { bg: 'var(--color-success-light)', color: 'var(--color-success-text)', label: 'Paid' },
  NOT_SYNCED:     { bg: '#f1f5f9', color: 'var(--color-ink-muted)', label: 'Not Synced' },
};

// FSM states (PayrollRunStatus.java) that mean attendance for the period is
// frozen — editing is no longer possible, only PAID itself gets its own label.
const RUN_LOCKED_STATES = ['ATTENDANCE_LOCKED', 'PROCESSING', 'COMPUTED', 'MANAGER_REVIEW', 'APPROVED', 'PAYMENT_INITIATED'];

const MONO = fonts.mono;
const DISP = fonts.display;

// ─── Component ─────────────────────────────────────────────────────────────
// Read-only monthly attendance view. Reviewing/editing rows, approving or
// rejecting a period, and browsing decision history all now live on the
// payroll-run FSM's Attendance Approvals screen (/hr/approvals →
// HrAttendanceApprovals.jsx → HrAttendanceReview.jsx), which also writes the
// approval_history ledger. This page just lets HR glance at any month's
// synced attendance without duplicating that workflow. Styled to match the
// Payroll Records table (PayRunDetails.jsx — ui-kit tokens, Badge, StatCard,
// gradient accent bar, row-hover class) with one addition Payroll doesn't
// need: an expandable "full view" per employee showing every day's status
// for the period, sourced from the dailyRecords the review-summary endpoint
// already returns per employee (no new API call).
export default function HRAttendance() {
  const navigate = useNavigate();

  // Period selector
  const [payMonth, setPayMonth] = useState(DEFAULT_MONTH);
  const [payYear,  setPayYear]  = useState(DEFAULT_YEAR);

  // Period info from API
  const [periodInfo, setPeriodInfo]     = useState(null);
  const [loadingPeriod, setLoadingPeriod] = useState(false);

  // Attendance summary rows
  const [reviewData, setReviewData]       = useState([]);
  const [loadingReview, setLoadingReview] = useState(false);

  // LOP method info
  const [lopMethodInfo, setLopMethodInfo] = useState(null);

  // Which employee's full day-by-day view is expanded (employeeId, or null)
  const [expandedId, setExpandedId] = useState(null);

  // Every payroll run, so the status pill can reflect the real FSM state for
  // whichever period is selected — the legacy attendance_periods row below
  // (periodInfo.status) is only ever written by the old manual Excel-import/
  // sync-period endpoints and the modern per-run sync flow never touches it,
  // so it reads NOT_SYNCED forever for every run created through the actual
  // payroll wizard (found 2026-09-07: a PAID, fully-populated August 2026
  // run still showed "Not Synced" here).
  const [allRuns, setAllRuns] = useState([]);

  // Whether the initial "which run's period do we land on" lookup has
  // finished. The period/review fetches below wait for this so they always
  // run against the resolved month/year — never against today's calendar
  // month as a throwaway first guess that a slower late-arriving response
  // could stomp back over the correct data.
  const [periodResolved, setPeriodResolved] = useState(false);

  // ─── Data fetchers ───────────────────────────────────────────────────────

  const fetchPeriodInfo = useCallback(async () => {
    setLoadingPeriod(true);
    try {
      const res = await api.get(`/attendance/period?payMonth=${payMonth}&payYear=${payYear}`);
      setPeriodInfo(res.data);
    } catch { setPeriodInfo(null); }
    finally { setLoadingPeriod(false); }
  }, [payMonth, payYear]);

  const fetchReview = useCallback(async () => {
    setLoadingReview(true);
    try {
      const res = await api.get(
        `/attendance/review-summary?payMonth=${payMonth}&payYear=${payYear}`);
      setReviewData(res.data || []);
    } catch { setReviewData([]); }
    finally { setLoadingReview(false); }
  }, [payMonth, payYear]);

  useEffect(() => {
    if (!periodResolved) return;
    fetchPeriodInfo();
    api.get('/settings/lop-method').then(r => setLopMethodInfo(r.data)).catch(() => {});
  }, [periodResolved, fetchPeriodInfo]);

  useEffect(() => {
    api.get('/v1/payroll/runs').then(res => {
      const list = res.data?.data;
      if (Array.isArray(list)) setAllRuns(list);
    }).catch(() => {});
  }, []);

  // Land on the period for the latest payroll run — whichever run is most
  // recent overall (usually the in-progress one HR is currently working),
  // falling back to the last run whose attendance actually got locked in if
  // the newest run has nothing synced yet, and finally to today's calendar
  // month (the initial state) if no run exists at all. The period/review
  // fetches above and below are gated on `periodResolved` so they only ever
  // run once, against this resolved month — never racing a stale fetch for
  // today's month against the corrected one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let run = null;
      try {
        const res = await api.get('/v1/payroll/runs/active');
        run = res.data?.data;
      } catch { /* fall through to last-locked */ }
      if (!run?.month) {
        try {
          const res = await api.get('/v1/payroll/runs/last-locked');
          run = res.data?.data;
        } catch { /* fall back to today's month */ }
      }
      if (cancelled) return;
      if (run?.month && run?.year) {
        setPayMonth(run.month);
        setPayYear(run.year);
      }
      setPeriodResolved(true);
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!periodResolved) return;
    fetchReview();
    setExpandedId(null); // period changed — collapse any open full view
  }, [periodResolved, fetchReview]);

  // ─── Computed helpers ─────────────────────────────────────────────────────

  // Neither fetch has fired yet while the target month is still being
  // resolved, so treat that window as loading rather than "no data".
  const showPeriodLoading = loadingPeriod || !periodResolved;
  const showReviewLoading = loadingReview || !periodResolved;

  // Prefer the real run's FSM status for the selected period over the
  // legacy periodInfo.status — see the allRuns fetch above for why.
  const matchingRun = allRuns.find(r => r.month === payMonth && r.year === payYear);
  const runDerivedStatus = matchingRun
    ? (matchingRun.status === 'PAID' ? 'PAID'
      : RUN_LOCKED_STATES.includes(matchingRun.status) ? 'LOCKED'
      : 'PENDING_REVIEW')
    : null;
  const periodStatus = runDerivedStatus || periodInfo?.status || 'NOT_SYNCED';
  const statusStyle  = STATUS_COLORS[periodStatus] || STATUS_COLORS.NOT_SYNCED;

  const totalEmp    = reviewData.length;
  const totalLop    = reviewData.reduce((s, r) => s + (r.lopDays ?? 0), 0);
  // Add in paise so the card always equals the sum of the rows shown (whole-rupee rounding was off by Rs.1 in some months).
  const totalLopAmt = reviewData.reduce((s, r) => s + Math.round((Number(r.lopAmount) || 0) * 100), 0) / 100;
  const hasIssues   = reviewData.filter(r => r.hasIssues).length;

  const attendanceTone = (pct) => pct >= 100 ? 'success' : pct >= 90 ? 'warning' : 'danger';

  const summaryCards = [
    { label: 'Employees',  value: totalEmp,             icon: <Users size={19} />,         accent: 'blue' },
    { label: 'LOP Days',   value: totalLop.toFixed(1),  icon: <Calendar size={19} />,       accent: 'amber' },
    { label: 'LOP Amount', value: formatINR(totalLopAmt, { paise: true }), icon: <IndianRupee size={19} />,  accent: 'amber' },
    { label: 'With Issues', value: hasIssues,           icon: <AlertTriangle size={19} />,  accent: hasIssues > 0 ? 'amber' : 'green' },
  ];

  // ─── JSX ─────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
        @keyframes attPulse { 0%,100%{ box-shadow:0 0 0 0 rgba(22,163,74,.5) } 60%{ box-shadow:0 0 0 7px rgba(22,163,74,0) } }
        @keyframes warnPulse { 0%,100%{ box-shadow:0 0 0 0 rgba(234,179,8,.5) } 60%{ box-shadow:0 0 0 7px rgba(234,179,8,0) } }
        @keyframes skelPulse { 0%,100%{ opacity:1 } 50%{ opacity:.4 } }
        .attRow:hover { background: ${C.blueL}; }
      `}</style>

      {/* ═══════ MAIN LAYOUT ════════════════════════════════════════════════ */}
      <div style={{ fontFamily: "'Inter', sans-serif", background: C.bg, minHeight: '100vh' }}>

        {/* ════ STICKY HEADER ════════════════════════════════════════════════
            zIndex stays below the top-nav Header (z-45) and its profile/notification
            dropdowns (z-50) — see the stacking-context note in Header.jsx. This was
            100, which put it ABOVE the profile dropdown and clipped it on scroll. */}
        <div style={{
          position: 'sticky', top: 0, zIndex: 30,
          background: 'linear-gradient(135deg, var(--color-ink) 0%, var(--color-ink) 100%)',
          color: '#fff', padding: '16px 28px', borderBottom: '1px solid var(--color-ink)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '4px 11px', borderRadius: 99, background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                <Clock size={12} /> Attendance
              </span>
              <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: 'var(--color-ink-muted)' }}>
                Read-only monthly view. Review, correct, approve/reject and history live in Attendance Approvals.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <select value={payMonth} onChange={e => setPayMonth(e.target.value)} style={selectStyle}>
                  {MONTHS.map((m, i) => (i + 1 > CUR_MONTH && payYear >= CUR_YEAR) ? null : <option key={m}>{m}</option>)}
                </select>
                <select
                  value={payYear}
                  onChange={e => {
                    const y = Number(e.target.value);
                    setPayYear(y);
                    if (y === CUR_YEAR && MONTHS.indexOf(payMonth) + 1 > CUR_MONTH) setPayMonth(DEFAULT_MONTH);
                  }}
                  style={selectStyle}
                >
                  {[2024, 2025, CUR_YEAR].map(y => <option key={y}>{y}</option>)}
                </select>
              </div>

              {/* Animated status pill */}
              <span style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                background: statusStyle.bg, color: statusStyle.color,
                padding: '6px 14px', borderRadius: '20px', fontSize: '0.8rem',
                fontWeight: 700, border: `1px solid ${statusStyle.color}40`
              }}>
                <span style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: statusStyle.color,
                  animation: periodStatus === 'PENDING_REVIEW'
                    ? 'warnPulse 1.8s ease-in-out infinite'
                    : (periodStatus === 'APPROVED' || periodStatus === 'PAID')
                    ? 'attPulse 2s ease-in-out infinite'
                    : 'none'
                }} />
                {statusStyle.label}
              </span>

              <button
                onClick={() => navigate('/hr/approvals')}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  background: 'var(--color-primary-hover)', color: '#fff', border: 'none',
                  borderRadius: 8, padding: '8px 16px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}>
                Attendance Approvals <ArrowRight size={14} />
              </button>
            </div>
          </div>

          {/* Period Info Bar */}
          {showPeriodLoading ? (
            <div style={{ marginTop: '12px', color: 'var(--color-ink-muted)', fontSize: '0.85rem' }}>Loading period info…</div>
          ) : periodInfo ? (
            <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '20px', fontSize: '0.82rem', color: 'var(--color-hairline)' }}>
              <span>📅 <strong style={{ color: '#fff' }}>Pay Period:</strong> {periodInfo.periodLabel}</span>
              <span>📊 <strong style={{ color: '#fff' }}>Working Days:</strong> {periodInfo.workingDaysInPeriod} (Mon-Fri, excluding holidays)</span>
              <span>💰 <strong style={{ color: '#fff' }}>Salary Day:</strong> {periodInfo.salaryDayFormatted}</span>
              {periodInfo.daysUntilSalary > 0 && <span>⏳ In {periodInfo.daysUntilSalary} days</span>}
              {!periodInfo.cutoffShifted && periodInfo.effectiveCutoffFormatted && (
                <span>🔒 <strong style={{ color: '#fff' }}>Cutoff:</strong> {periodInfo.effectiveCutoffFormatted}</span>
              )}
              {periodInfo.hrReviewDueFormatted && (
                <span>📝 <strong style={{ color: '#fff' }}>HR Review Due:</strong> {periodInfo.hrReviewDueFormatted}</span>
              )}
              {periodInfo.cutoffShifted && (
                <span style={{
                  color: '#fbbf24', fontWeight: 600,
                  background: 'rgba(251,191,36,0.12)', borderRadius: '6px',
                  padding: '2px 10px', border: '1px solid rgba(251,191,36,0.35)'
                }}>
                  ⚠️ Cutoff {periodInfo.configuredCutoffFormatted} is a non-working day, so it moves to the preceding working day. Effective cutoff: {periodInfo.effectiveCutoffFormatted}
                </span>
              )}
            </div>
          ) : null}
        </div>

        {/* ════ CONTENT ══════════════════════════════════════════════════════ */}
        <div style={{ padding: '28px', maxWidth: '1180px', margin: '0 auto' }}>
          {showReviewLoading ? (
            /* Skeleton loading */
            <div style={{ background: C.white, borderRadius: '16px', border: `1px solid ${C.border}`, overflow: 'hidden' }}>
              <div style={{ padding: '20px', background: C.bg, borderBottom: `2px solid ${C.border}` }}>
                <SkeletonBar width="180px" height="14px" />
              </div>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
              <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse' }}>
                <tbody>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      {[160, 80, 60, 60, 60, 70].map((w, j) => (
                        <td key={j} style={{ padding: '14px' }}>
                          <SkeletonBar width={`${w}px`} height="14px" />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          ) : reviewData.length === 0 ? (
            <EmptyCard text="No employees found. Sync attendance first." />
          ) : (
            <>
              {/* LOP Method banner */}
              {periodInfo && (
                <div style={{
                  background: 'linear-gradient(135deg,var(--color-primary-light),#e0e7ff)',
                  border: '1px solid #c7d2fe', borderRadius: 12,
                  padding: '12px 20px', marginBottom: 16,
                  display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap'
                }}>
                  <span style={{ fontSize: '1.3rem' }}>💡</span>
                  <div>
                    <span style={{ fontWeight: 700, color: '#3730a3', fontSize: '0.9rem' }}>
                      LOP Method: {lopMethodInfo?.label || 'Calendar Days'}
                    </span>
                    <span style={{ color: 'var(--color-primary-hover)', fontSize: '0.83rem', marginLeft: 12 }}>
                      {periodInfo.calendarDaysInPeriod || 30} calendar days in this period
                      {lopMethodInfo?.description ? ` · ${lopMethodInfo.description}` : ''}
                    </span>
                  </div>
                </div>
              )}

              {/* Summary cards — same StatCard used across Payroll/Reports */}
              <div style={{ display: 'flex', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
                {summaryCards.map(s => (
                  <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon} accent={s.accent} />
                ))}
              </div>

              {/* Attendance table — styled to match Payroll Records (PayRunDetails.jsx):
                  gradient accent bar, ui-kit tokens, Badge, mono/tabular-nums, row-hover
                  class — plus an expand toggle per row for the full day-by-day view. */}
              <div style={{ position: 'relative', background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 12px 30px -22px rgba(27,111,194,0.25)' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-brand-amber) 100%)' }} />
                <div style={{ padding: '16px 20px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Users size={15} color={C.blue} />
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.text }}>
                    Employee Attendance
                  </span>
                  <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: C.muted }}>
                    Click a row to see the full day-by-day view
                  </span>
                </div>

                <AbsentNote style={{ padding: '0 16px 8px' }} />
                <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr>
                      {['Employee', 'Department', 'Present / Absent', 'LOP Days', 'LOP Amount', 'Attendance %', '']
                        .map(h => <th key={h} style={thStyle}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {reviewData.map(r => {
                      const isOpen = expandedId === r.employeeId;
                      return (
                        <Fragment key={r.employeeId}>
                          <tr
                            className="attRow"
                            onClick={() => setExpandedId(isOpen ? null : r.employeeId)}
                            style={{ borderBottom: `1px solid ${C.border}`, cursor: 'pointer', background: isOpen ? C.blueL : 'transparent', transition: 'background 0.12s' }}
                          >
                            {/* Employee: Name + ID subtext */}
                            <td style={tdStyle}>
                              <div style={{ fontWeight: 700, color: C.text }}>{r.employeeName}</div>
                              <div style={{ fontSize: '0.75rem', color: C.muted, fontFamily: MONO }}>
                                {r.employeeId}
                              </div>
                            </td>

                            {/* Department */}
                            <td style={{ ...tdStyle, color: C.muted }}>{r.department || '—'}</td>

                            {/* Present / Paid Leave combined (paid leave is null when only a payslip exists) */}
                            <td style={tdStyle}>
                              <span style={{ color: C.green, fontWeight: 700, fontFamily: MONO }}>{r.presentDays}</span>
                              {r.presentExceedsWorkingDays && (
                                <span
                                  title={`Present days (${r.presentDays}) are more than the ${r.workingDays ?? r.workingDaysInPeriod} working days of this period. Check for a day marked P on a holiday or week-off, then correct it in Attendance Approvals.`}
                                  data-testid="present-exceeds-working-days"
                                  style={{ marginLeft: 5, color: C.amberDeep, display: 'inline-flex', verticalAlign: 'middle' }}
                                >
                                  <AlertTriangle size={13} />
                                </span>
                              )}
                              <span style={{ color: C.faint, margin: '0 4px' }}>/</span>
                              <span style={{ color: r.absentDays > 0 ? C.blue : C.faint, fontWeight: 700, fontFamily: MONO }}>
                                {r.absentDays == null ? '—' : r.absentDays}
                              </span>
                            </td>

                            {/* LOP Days */}
                            <td style={{ ...tdStyle, fontWeight: 700, fontFamily: MONO, color: r.lopDays > 0 ? C.amberDeep : C.green }}>
                              {r.lopDays > 0 ? r.lopDays : '—'}
                            </td>

                            {/* LOP Amount */}
                            <td style={{ ...tdStyle, fontWeight: 700, fontFamily: MONO, fontVariantNumeric: 'tabular-nums', color: r.lopAmount > 0 ? C.amberDeep : C.green }}>
                              {r.lopAmount > 0 ? formatINR(r.lopAmount, { paise: true }) : '—'}
                            </td>

                            {/* Attendance % */}
                            <td style={tdStyle}>
                              <Badge tone={attendanceTone(r.attendancePercentage)}>{r.attendancePercentage}%</Badge>
                            </td>

                            {/* Expand toggle */}
                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 8, background: isOpen ? C.blue : C.bg, color: isOpen ? '#fff' : C.faint }}>
                                {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              </span>
                            </td>
                          </tr>

                          {isOpen && (
                            <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                              <td colSpan={7} style={{ padding: 0, background: C.bg }}>
                                <div style={{ padding: '16px 24px 20px' }} onClick={e => e.stopPropagation()}>
                                  {/* The same day-by-day view the employee has (real day rows; a calendar worked out from the totals only
                                      for a locked month with no leave or LOP). It replaces the old dot grid built from the legacy daily table,
                                      which could not say WHICH day was LOP and showed "No synced records" for most months. */}
                                  <AttendanceDaysCard
                                    endpoint={`/hr/employees/${encodeURIComponent(r.employeeId)}/attendance-days`}
                                    month={MONTHS.indexOf(payMonth) + 1}
                                    year={Number(payYear)}
                                    audience="staff"
                                  />
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </div>

              <AttendanceRegisterPanel key={`${payMonth}-${payYear}`} month={MONTHS.indexOf(payMonth) + 1} year={Number(payYear)} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────

function EmptyCard({ text }) {
  return (
    <div style={{ background: C.white, borderRadius: '16px', border: `1px solid ${C.border}`, padding: '60px', textAlign: 'center', color: C.muted }}>
      📊 <div style={{ marginTop: '8px' }}>{text}</div>
    </div>
  );
}

function SkeletonBar({ width, height }) {
  return (
    <div style={{
      width, height, borderRadius: '6px',
      background: 'linear-gradient(90deg, var(--color-hairline) 0%, #f1f5f9 50%, var(--color-hairline) 100%)',
      animation: 'skelPulse 1.5s ease-in-out infinite'
    }} />
  );
}

// ─── Style helpers ────────────────────────────────────────────────────────

const selectStyle = {
  padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--color-ink)',
  background: 'var(--color-sidebar)', color: '#fff', fontSize: '0.85rem', cursor: 'pointer'
};

const thStyle = {
  padding: '11px 14px', textAlign: 'left', fontSize: '0.7rem',
  fontWeight: 700, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.06em',
  background: C.bg, borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap',
};

const tdStyle = {
  padding: '12px 14px', color: C.textMid, verticalAlign: 'middle',
};
