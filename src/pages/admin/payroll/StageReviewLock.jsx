import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { StageHeader, ReadOnlyNotice, ErrBox, NoRun } from './wizardUi';
import { primaryBtn } from './wizardStyles';

const STATUS_BADGE = {
  clean:   { label: 'Clean',   bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  edited:  { label: 'Edited',  bg: 'var(--color-primary-light)', color: 'var(--color-primary-hover)' },
  flagged: { label: 'Flagged', bg: 'var(--color-warning-light)', color: 'var(--color-warning-text)' },
};

function rowStatus(rec) {
  if (rec.anomaly) return 'flagged';
  if (rec.edited)  return 'edited';
  return 'clean';
}

// Paid Days = present + paid leave + holidays + week-offs — NOT monthDays − LOP.
// A partial-cycle employee (new joiner/leaver) has real, unmarked "blank" days before/
// after their active dates that never land in any of these four buckets; monthDays − lop
// would silently count those blank days as paid. `rec.payDays`/`rec.deductionDays` were
// never actually present on the API response (always undefined → "—" shown for every
// row) — computed here instead, matching HrAttendanceReview.jsx's payDaysOf.
function payDaysOf(rec) {
  return (rec.presentDays ?? 0) + (rec.absentDays ?? 0)
    + (rec.weekOffDays ?? 0) + (rec.publicHolidayDays ?? 0);
}
const dedDaysOf = (rec) => rec.lopDays ?? 0;

// Per-row attendance arithmetic: present + LOP must stay within working days.
function attnCheck(rec) {
  const present = rec.presentDays ?? 0;
  const lop     = rec.lopDays ?? 0;
  const working = rec.totalWorkingDays ?? 0;
  const sum  = present + lop;
  const over = sum - working;
  const ok   = sum <= working;
  const text = `${present} + ${lop} = ${sum} ${ok ? '≤' : '>'} ${working}`;
  return { present, lop, working, sum, over, ok, text };
}

/**
 * Stage 2 — Review & Submit Attendance (FSM: DRAFT → ATTENDANCE_REVIEW → ATTENDANCE_LOCKED).
 *
 * READ-ONLY by design: the payroll run never edits attendance inline. Admin reviews the
 * synced attendance + validation here and SUBMITS it to HR (DRAFT → ATTENDANCE_REVIEW);
 * HR then approves (→ ATTENDANCE_LOCKED) or rejects (→ DRAFT) from their portal. If a
 * record is flagged (employee mismatch, out-of-cycle date, duplicate, present+LOP exceeds
 * working days), corrections are made in HR → Attendance and the run is re-synced in
 * Stage 1 — data is fixed at the source, never patched mid-workflow.
 */
export default function StageReviewLock() {
  const { currentRun, runId, refreshRun } = usePayrollRun();
  const { user } = useAuth();

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [locking, setLocking] = useState(false);
  const [error,   setError]   = useState(null);

  const role = user?.role?.toLowerCase();
  const canActRole = role === 'hr' || role === 'admin';
  const isDraft = currentRun?.status === 'DRAFT';
  const isReview = currentRun?.status === 'ATTENDANCE_REVIEW';

  // ── Load synced attendance + validation summary (read-only) ────────────────
  const loadData = useCallback(async () => {
    if (!runId) return;
    setLoading(true);
    try {
      const [recR, sumR] = await Promise.all([
        api.get(`/v1/payroll/runs/${runId}/attendance`),
        api.get(`/v1/payroll/runs/${runId}/attendance/summary`),
      ]);
      setRecords(recR.data.data || []);
      setSummary(sumR.data.data || null);
    } catch {
      setError('Failed to load attendance data. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── Submit for HR review: DRAFT → ATTENDANCE_REVIEW ────────────────────────
  // The run is NOT locked here — HR approves (locks) or rejects (back to DRAFT)
  // from their portal. Refresh the run in place so the page reflects the new
  // ATTENDANCE_REVIEW state without navigating away.
  const handleSubmit = async () => {
    setLocking(true);
    setError(null);
    try {
      await api.post(`/v1/payroll/runs/${runId}/review/submit`);
      await refreshRun();
      toast.success('Attendance submitted to HR for approval.');
    } catch (e) {
      setError(e.response?.data?.message || e.message || 'Failed to submit for HR approval.');
      // 409: the run has moved since this page loaded (a second click, another tab, another user). Show where it is now, so the
      // step that no longer applies is replaced by the one that does, instead of leaving this page offering it again.
      if (e.response?.status === 409) { try { await refreshRun(); } catch { /* the sentence above already says what happened */ } }
    } finally {
      setLocking(false);
    }
  };

  if (!runId) return <NoRun />;

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-ink-muted)', fontSize: 15 }}>
        Loading attendance records…
      </div>
    );
  }

  const visibleRecords = records.filter(r => !r.deleted);
  const readyToLock = summary?.readyToLock ?? (visibleRecords.length > 0
    && visibleRecords.every(r => !r.anomaly));
  const canSubmit = isDraft && canActRole && readyToLock;

  // Per-column totals for the footer (additive — does not affect readyToLock).
  const totals = visibleRecords.reduce((acc, r) => {
    acc.present += r.presentDays ?? 0;
    acc.lop     += r.lopDays ?? 0;
    acc.absent  += r.absentDays ?? 0;
    acc.working += r.totalWorkingDays ?? 0;
    acc.monthDays += r.totalMonthDays ?? 0;
    acc.weekOffs  += r.weekOffDays ?? 0;
    acc.holidays  += r.publicHolidayDays ?? 0;
    acc.payDays   += payDaysOf(r);
    acc.dedDays   += dedDaysOf(r);
    if (!attnCheck(r).ok) acc.over += 1;
    return acc;
  }, { present: 0, lop: 0, absent: 0, working: 0, over: 0,
       monthDays: 0, weekOffs: 0, holidays: 0, payDays: 0, dedDays: 0 });

  return (
    <div>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        marginBottom: 12, flexWrap: 'wrap', gap: 12,
      }}>
        <StageHeader
          title="Check & Lock Attendance"
          subtitle={currentRun
            ? `Cycle ${currentRun.cycleStart} → ${currentRun.cycleEnd} · Period ${currentRun.periodLabel}`
            : undefined}
        />
        {isDraft && canActRole && (
          <button
            onClick={handleSubmit}
            disabled={!canSubmit || locking}
            style={primaryBtn(!canSubmit || locking, 'var(--color-success)')}
            title={readyToLock ? undefined : 'Resolve flagged records before submitting to HR'}
          >
            {locking ? 'Submitting…' : '📤 Submit to HR for Approval →'}
          </button>
        )}
      </div>

      {!canActRole && (
        <ReadOnlyNotice message="Only HR and Admin can review and lock attendance." />
      )}
      {canActRole && isReview && (
        <div style={{
          background: 'var(--color-primary-light)', border: '1px solid #c7d2fe',
          borderRadius: 10, padding: '12px 18px', marginBottom: 20,
          fontSize: 13, color: 'var(--color-primary-hover)', fontWeight: 600,
        }}>
          ⏳ Awaiting HR approval — this run was submitted for review. HR will approve
          (lock attendance) or reject it back to DRAFT for corrections.
        </div>
      )}
      {canActRole && !isDraft && !isReview && (
        <ReadOnlyNotice
          status={currentRun?.status}
          expected="DRAFT"
          message={
            <>Attendance is locked for this run (state{' '}
            <strong>{currentRun?.status}</strong>). Corrections require an Admin
            unlock back to DRAFT with a reason.</>
          }
        />
      )}

      {/* ── Validation summary bar ─────────────────────────────────────────── */}
      {summary && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
          {[
            { label: 'Total',   value: summary.totalRecords,  bg: '#f1f5f9', color: 'var(--color-ink)' },
            { label: 'Clean',   value: summary.cleanCount,    bg: 'var(--color-success-light)', color: 'var(--color-success)' },
            { label: 'Edited',  value: summary.editedCount,   bg: 'var(--color-primary-light)', color: 'var(--color-primary-hover)' },
            { label: 'Flagged', value: summary.flaggedCount,  bg: 'var(--color-warning-light)', color: 'var(--color-warning-text)' },
            { label: 'Deleted', value: summary.deletedCount,  bg: 'var(--color-danger-light)', color: 'var(--color-danger)' },
          ].map(s => (
            <div key={s.label} style={{
              background: s.bg, border: `1px solid ${s.color}22`,
              borderRadius: 8, padding: '10px 18px', textAlign: 'center', minWidth: 90,
            }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 11, fontWeight: 600, color: s.color, textTransform: 'uppercase' }}>
                {s.label}
              </div>
            </div>
          ))}
          {isDraft && canActRole && (
            <div style={{
              marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8,
              fontSize: 13, color: readyToLock ? 'var(--color-success)' : 'var(--color-danger)', fontWeight: 600,
            }}>
              {readyToLock ? '✓ Ready to lock' : '⚠ Resolve flagged records before locking'}
            </div>
          )}
        </div>
      )}

      {/* ── Rule legend ───────────────────────────────────────────────────── */}
      <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginBottom: 8 }}>
        present + LOP ≤ working days · working = calendar days − Sat/Sun − public holidays ·
        Absent (paid leave) never reduces pay · pay days = month days − LOP · deduction days = LOP.
      </div>

      {/* ── Read-only attendance table ─────────────────────────────────────── */}
      <div style={{
        background: 'var(--color-surface)', borderRadius: 12, border: '1px solid var(--color-hairline)',
        overflow: 'hidden',
      }}>
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
        <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: 'var(--color-surface-page)', borderBottom: '1px solid var(--color-hairline)' }}>
              {['#', 'Emp Code', 'Name', 'Dept', 'Month Days', 'Present', 'Absent', 'Week Offs', 'Holidays', 'LOP', 'Paid Days', 'Deduction Days', 'Working', 'Check', 'Status'].map(h => (
                <th key={h} style={{
                  padding: '12px 14px', textAlign: 'left',
                  fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                  textTransform: 'uppercase', letterSpacing: '0.05em',
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRecords.map((rec, idx) => {
              const st = rowStatus(rec);
              const badge = STATUS_BADGE[st];
              const chk = attnCheck(rec);
              return (
                <tr key={rec.id} style={{ borderBottom: '1px solid #f1f5f9', background: '#fff' }}>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)', fontWeight: 600 }}>{idx + 1}</td>
                  <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--color-ink)' }}>{rec.employeeId}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{rec.employeeName}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{rec.department || '—'}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{rec.totalMonthDays ?? '—'}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{rec.presentDays ?? '—'}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}
                      title="Absent = approved paid leave (HRMS 'A') — never deducted">{rec.absentDays ?? '—'}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{rec.weekOffDays ?? '—'}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{rec.publicHolidayDays ?? '—'}</td>
                  <td style={{ padding: '10px 14px', color: (rec.lopDays ?? 0) > 0 ? 'var(--color-danger)' : 'var(--color-ink)', fontWeight: (rec.lopDays ?? 0) > 0 ? 700 : 400 }}>{rec.lopDays ?? '—'}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink)', fontWeight: 600 }}
                      title="Paid days = present + absent (paid leave) + holidays + week-offs (blank/unmarked days aren't counted)">{payDaysOf(rec)}</td>
                  <td style={{ padding: '10px 14px', color: dedDaysOf(rec) > 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)' }}
                      title="Deduction days = LOP days (unpaid)">{dedDaysOf(rec)}</td>
                  <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{rec.totalWorkingDays}</td>
                  <td style={{ padding: '10px 14px' }}>
                    <span style={{
                      fontFamily: 'monospace', fontSize: 12,
                      color: chk.ok ? 'var(--color-success)' : 'var(--color-warning-text)',
                    }}>
                      {chk.text}
                    </span>
                    {!chk.ok && (
                      <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--color-danger)' }}>
                        {' '}· over by {chk.over}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <span
                      title={st === 'flagged' ? rec.anomalyReason : undefined}
                      style={{
                        display: 'inline-block', padding: '2px 10px',
                        borderRadius: 999, fontSize: 11, fontWeight: 700,
                        background: badge.bg, color: badge.color,
                        cursor: st === 'flagged' ? 'help' : 'default',
                      }}
                    >
                      {badge.label}{st === 'flagged' ? ' ⚠' : ''}
                    </span>
                    {st === 'flagged' && rec.anomalyReason && (
                      <div style={{ marginTop: 4, fontSize: 11, color: 'var(--color-warning-text)' }}>
                        {rec.anomalyReason}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {visibleRecords.length === 0 && (
              <tr>
                <td colSpan={15} style={{ padding: 40, textAlign: 'center', color: 'var(--color-ink-muted)' }}>
                  No attendance records found. Sync attendance in Stage 1 first.
                </td>
              </tr>
            )}
          </tbody>
          {visibleRecords.length > 0 && (
            <tfoot>
              <tr style={{ background: 'var(--color-surface-page)', borderTop: '2px solid var(--color-hairline)', fontWeight: 700 }}>
                <td colSpan={4} style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>
                  Totals ({visibleRecords.length})
                </td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.monthDays}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.present}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.absent}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.weekOffs}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.holidays}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.lop}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.payDays}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.dedDays}</td>
                <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{totals.working}</td>
                <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: 12, color: 'var(--color-ink)' }}>
                  {totals.present} + {totals.lop} = {totals.present + totals.lop}
                </td>
                <td style={{ padding: '10px 14px', fontSize: 11, fontWeight: 600,
                             color: totals.over === 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                  {totals.over === 0 ? 'all within working days' : `${totals.over} over`}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
        </div>
      </div>

      {/* ── Validation guidance (fix at source, not inline) ────────────────── */}
      {summary && !readyToLock && (
        <div style={{
          marginTop: 16, padding: '12px 16px', background: 'var(--color-warning-light)',
          border: '1px solid var(--color-warning-border)', borderRadius: 8, fontSize: 13,
          color: 'var(--color-warning-text)',
        }}>
          <strong>{summary.flaggedCount} record(s) need attention</strong> (employee mismatch,
          out-of-cycle date, duplicate, or present + LOP exceeding working days). Attendance is
          not edited inside the payroll run — correct it in <strong>HR → Attendance</strong>,
          then re-sync this run in <strong>Stage 1</strong> and review again.
        </div>
      )}

      <ErrBox msg={error} />
    </div>
  );
}
