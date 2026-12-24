import NoteField from '../../components/common/NoteField';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import api from '../../services/api';
import AbsentNote from '../../components/AbsentNote';
import PaidLeaveNotice from '../../components/PaidLeaveNotice';
import { isNoPaidLeaveNote, leaveLine } from '../../utils/paidLeave';

const th = {
  padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700,
  color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em',
};
const td = { padding: '10px 14px', color: 'var(--color-ink)', fontSize: 13 };
const numInput = {
  width: 64, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--color-hairline)',
  fontSize: 13, textAlign: 'center', background: '#fff', color: 'var(--color-ink)',
};
// Paid Days / Working / Deduction Days are the figures that actually drive payroll —
// called out with a tinted column so they read as "what this row is worth", not just
// three more numbers in a wide table.
const HILITE_BG = 'rgba(245,166,35,0.10)';
const thHi = { ...th, background: HILITE_BG };
const tdHi = { ...td, background: HILITE_BG, fontWeight: 700 };

/**
 * HR portal — Attendance Review & Edit for one run (FSM: ATTENDANCE_REVIEW).
 * HR previews the run's synced attendance, edits Present/LOP per row (PATCH), then
 * approves (→ ATTENDANCE_LOCKED) or rejects (→ DRAFT). Columns mirror StageReviewLock.
 */
export default function HrAttendanceReview() {
  const { runId } = useParams();
  const navigate = useNavigate();

  const [run, setRun]           = useState(null);
  const [records, setRecords]   = useState([]);
  const [edits, setEdits]       = useState({});   // id → { presentDays, lopDays, absentDays, weekOffDays, publicHolidayDays }
  const [editingId, setEditingId] = useState(null); // id of the row currently in edit mode
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [acting, setActing]     = useState(false);
  const [rejectOpen, setRejectOpen]     = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [decisionAction, setDecisionAction] = useState('reject'); // 'approve' | 'reject'
  const [lockedSummary, setLockedSummary] = useState(null);   // set after Approve & Lock

  // ── Load run + its (non-deleted) attendance records ────────────────────────
  const load = useCallback(async () => {
    if (!runId) return;
    setLoading(true);
    setError(null);
    try {
      const [runR, recR] = await Promise.all([
        api.get(`/v1/payroll/runs/${runId}`),
        api.get(`/v1/payroll/runs/${runId}/attendance`),
      ]);
      setRun(runR.data?.data || null);
      setRecords((recR.data?.data || []).filter(r => !r.deleted));
      setEdits({});   // reset dirty state on every (re)load
      setEditingId(null);
    } catch {
      setError('Failed to load attendance for this run.');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => { load(); }, [load]);

  // The run as it stands on the server NOW. This page's copy is from when it was opened; since then another tab, another HR
  // user, an Admin's revert, or this very decision (its reply lost on the way) may have moved the run. Found 2026-12-07: a
  // reject that was already on record came back "Cannot reject review from status: DRAFT" while the page still said
  // ATTENDANCE_REVIEW, with the dialog open and Reject / Approve live. Only the run is refreshed: edits in progress stay.
  const readRun = useCallback(async () => {
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}`);
      const fresh = r.data?.data || null;
      if (fresh) setRun(fresh);
      return fresh;
    } catch {
      return null;
    }
  }, [runId]);

  // Coming back to this tab (or window) is when a stale page is most likely: look again.
  useEffect(() => {
    const lookAgain = () => { if (!document.hidden) readRun(); };
    window.addEventListener('focus', lookAgain);
    document.addEventListener('visibilitychange', lookAgain);
    return () => {
      window.removeEventListener('focus', lookAgain);
      document.removeEventListener('visibilitychange', lookAgain);
    };
  }, [readRun]);

  // Every field HR can correct on a row — Present/LOP/Paid Leave/Week Offs/Holidays.
  // Paid Days, Deduction Days and Working Days are NOT here: those are computed from
  // these five (or, for Working Days, fixed by the cycle's own calendar), so they stay
  // read-only and are visually called out instead — see the "highlighted" columns.
  const EDITABLE_FIELDS = ['presentDays', 'lopDays', 'absentDays', 'weekOffDays', 'publicHolidayDays'];

  // ── Effective (edited-or-server) value + per-row helpers ───────────────────
  const effVal = (r, field) => {
    const e = edits[r.id];
    const raw = e ? e[field] : (r[field] ?? 0);
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  };
  const isDirty = (r) => {
    if (!edits[r.id]) return false;
    return EDITABLE_FIELDS.some(f => effVal(r, f) !== (r[f] ?? 0));
  };
  // Day counts can never be negative (CALC-UI-001) — the input's min="0" is cosmetic,
  // typed/pasted negatives still land in state, so validate explicitly.
  const rowNeg = (r) => EDITABLE_FIELDS.some(f => effVal(r, f) < 0);
  const rowOverLimit = (r) => (effVal(r, 'presentDays') + effVal(r, 'lopDays')) > (r.totalWorkingDays ?? 0);

  // ── The real reconciliation check ───────────────────────────────────────────
  // "Present + LOP ≤ working days" alone is NOT enough to trust a row: it silently
  // passes even when a day has gone missing or been double-counted, because it
  // never accounts for allocated paid leave. Found 2026-09-11 from a half-day
  // rounding bug — three rows showed a passing "20 + 1 ≤ 21" while actually
  // carrying a full extra phantom day once paid leave was added back in. The check
  // an HR reviewer actually needs: Present + LOP + Paid Leave must land EXACTLY on
  // the cycle's working days — every working day is accounted for as exactly one
  // of those three things, no more, no less.
  const EPS = 0.001;
  const paidLeaveOf = (r) => effVal(r, 'absentDays');
  const reconcileSumOf = (r) => effVal(r, 'presentDays') + effVal(r, 'lopDays') + paidLeaveOf(r);
  const reconciles = (r) => Math.abs(reconcileSumOf(r) - (r.totalWorkingDays ?? 0)) < EPS;

  const anyOver = records.some(rowOverLimit);
  const anyNeg = records.some(rowNeg);
  const anyMismatch = records.some(r => !rowNeg(r) && !r.anomaly && !rowOverLimit(r) && !reconciles(r));
  const anyAnomaly = records.some(r => r.anomaly);
  const anyDirty = records.some(isDirty);
  // Whose leave was counted as LOP because they are in probation or an intern. A warning to check, never a block.
  const leaveAsLop = records.filter(r => isNoPaidLeaveNote(r.notes)).map(r => leaveLine(r.employeeName, r.employeeId, r.notes));
  // The backend now refuses to lock a run before its own cycle ends (found 2026-09-04:
  // this is exactly how a run got PAID 16 days before its cycle finished, which then
  // let the wizard advance into a period whose cycle hadn't even started). Same rule,
  // surfaced here up front instead of only as an error toast after clicking Approve.
  const cycleNotOver = Boolean(run?.cycleEnd) && new Date() < new Date(run.cycleEnd);
  // Reject and Approve are decisions on a review that is waiting: in any other status (DRAFT after a send-back or an Admin's
  // revert, LOCKED after an approval) there is nothing to decide, and the server would refuse with a 409.
  const decidable = run?.status === 'ATTENDANCE_REVIEW';
  const notWaiting = Boolean(run?.status) && !decidable && !lockedSummary;

  const onEdit = (r, field, value) => {
    setEdits(prev => {
      const base = prev[r.id] ?? { presentDays: r.presentDays ?? 0, lopDays: r.lopDays ?? 0 };
      return { ...prev, [r.id]: { ...base, [field]: value === '' ? '' : Number(value) } };
    });
  };

  // ── Enter/exit edit mode for one row. Values stay read-only until the HR
  // reviewer explicitly opts in, instead of every cell always being a live
  // input — a clearer signal of "this is about to change" than an always-on
  // number box sitting next to a destructive action. ─────────────────────────
  const startEdit = (r) => {
    setEdits(prev => (prev[r.id] ? prev : {
      ...prev,
      [r.id]: {
        presentDays: r.presentDays ?? 0,
        lopDays: r.lopDays ?? 0,
        absentDays: r.absentDays ?? 0,
        weekOffDays: r.weekOffDays ?? 0,
        publicHolidayDays: r.publicHolidayDays ?? 0,
      },
    }));
    setEditingId(r.id);
  };
  const cancelEdit = (r) => {
    setEdits(prev => {
      const next = { ...prev };
      delete next[r.id];
      return next;
    });
    setEditingId(null);
  };

  // ── Live-derived day figures (reflect the HR's in-progress LOP edits) ───────
  const monthDaysOf = (r) => r.totalMonthDays ?? r.totalWorkingDays ?? 0;
  // Paid Days = present + paid leave + holidays + week-offs — NOT monthDays − LOP.
  // A new joiner (or a mid-cycle leaver) has real, unmarked "blank" cells before their
  // join date — nobody codes those as P/A/HL/LOP/WO/PH because the employee wasn't
  // active yet, so they never land in any of presentDays/absentDays/weekOffDays/
  // publicHolidayDays. monthDays − lop silently counted those blank cells as paid
  // (since only lopDays is subtracted from the full cycle span), overpaying a partial-
  // cycle employee. Summing only the four buckets that are actually marked excludes
  // blank days automatically — found 2026-09-11 reviewing a mid-August joiner (Manisha
  // Bathala, EMP-2026-001) whose first 11 cycle days have no attendance at all.
  const payDaysOf   = (r) => effVal(r, 'presentDays') + paidLeaveOf(r)
    + effVal(r, 'weekOffDays') + effVal(r, 'publicHolidayDays');
  const dedDaysOf   = (r) => effVal(r, 'lopDays');
  const rowHasIssue = (r) => rowNeg(r) || Boolean(r.anomaly) || rowOverLimit(r) || !reconciles(r);

  // ── Column totals (reflect live edits) ──────────────────────────────────────
  const totals = records.reduce((acc, r) => {
    acc.present   += effVal(r, 'presentDays');
    acc.lop       += effVal(r, 'lopDays');
    acc.absent    += effVal(r, 'absentDays');
    acc.working   += (r.totalWorkingDays ?? 0);
    acc.monthDays += monthDaysOf(r);
    acc.weekOffs  += effVal(r, 'weekOffDays');
    acc.holidays  += effVal(r, 'publicHolidayDays');
    acc.payDays   += payDaysOf(r);
    acc.dedDays   += dedDaysOf(r);
    if (rowHasIssue(r)) acc.issues += 1;
    return acc;
  }, { present: 0, lop: 0, absent: 0, working: 0, issues: 0,
       monthDays: 0, weekOffs: 0, holidays: 0, payDays: 0, dedDays: 0 });

  // ── Save one row: PATCH every editable field, then reload ──────────────────
  const FIELD_LABEL = {
    presentDays: 'Present', lopDays: 'LOP', absentDays: 'Absent',
    weekOffDays: 'Week off', publicHolidayDays: 'Holiday',
  };
  const saveRow = async (r) => {
    const neg = EDITABLE_FIELDS.find(f => effVal(r, f) < 0);
    if (neg) {
      toast.error(`${FIELD_LABEL[neg]} days cannot be negative.`);
      return;
    }
    setSavingId(r.id);
    try {
      await api.patch(`/v1/payroll/runs/${runId}/attendance/${r.id}`, {
        presentDays: effVal(r, 'presentDays'),
        lopDays: effVal(r, 'lopDays'),
        absentDays: effVal(r, 'absentDays'),
        weekOffDays: effVal(r, 'weekOffDays'),
        publicHolidayDays: effVal(r, 'publicHolidayDays'),
      });
      toast.success(`Saved ${r.employeeName || r.employeeId}.`);
      setEditingId(null);
      await load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Save failed.');
    } finally {
      setSavingId(null);
    }
  };

  // A decision came back 409: the run is not waiting for review any more. Close the dialog, look at where the run stands now,
  // and say so in plain words - instead of leaving the page as it was. A reject that finds the run already back in DRAFT has
  // nothing left to do (it is where HR wanted it), so it goes on to the list like a successful one.
  const afterConflict = async (e, verb) => {
    setRejectOpen(false);
    setRejectReason('');
    const fresh = await readRun();
    if (verb === 'reject' && fresh?.status === 'DRAFT') {
      toast.info(`${fresh.periodLabel || 'This run'} is already back with Admin (status DRAFT), so there is nothing more to send back.`);
      navigate('/hr/approvals');
      return;
    }
    toast.error(e.response?.data?.message || `${run?.periodLabel || 'This run'} is no longer waiting for attendance review.`);
    await load();
  };

  // ── Approve & lock: ATTENDANCE_REVIEW → ATTENDANCE_LOCKED ───────────────────
  // On success, present a popup that shows the now-locked attendance summary
  // (the user explicitly asked for a confirmation of exactly what was frozen).
  const approve = async (remarks) => {
    setActing(true);
    setRejectOpen(false);
    try {
      // remarks is optional; when given it is recorded against the approver's name in
      // approval_history. Locking used to leave only an FSM row whose performed_by is
      // the ROLE ("HR"), so the panel could never say WHO signed a period off.
      await api.post(`/v1/payroll/runs/${runId}/review/approve`,
        remarks ? { remarks } : {});
      toast.success('Attendance approved and locked.');
      setLockedSummary({
        periodLabel: run?.periodLabel,
        cycle: run?.cycleStart && run?.cycleEnd ? `${run.cycleStart} → ${run.cycleEnd}` : null,
        employees: records.length,
        monthDays: totals.monthDays,
        present: totals.present,
        paidLeave: totals.absent,
        weekOffs: totals.weekOffs,
        holidays: totals.holidays,
        lop: totals.lop,
        payDays: totals.payDays,
        deductionDays: totals.dedDays,
      });
      setActing(false);
    } catch (e) {
      if (e.response?.status === 409) await afterConflict(e, 'approve');
      else toast.error(e.response?.data?.message || 'Approve failed.');
      setActing(false);
    }
  };

  // ── Reject: ATTENDANCE_REVIEW → DRAFT (reason required) ─────────────────────
  const submitReject = async () => {
    if (!rejectReason.trim()) return;
    setActing(true);
    try {
      await api.post(`/v1/payroll/runs/${runId}/review/reject`, { reason: rejectReason });
      toast.success('Sent back to Admin for corrections.');
      navigate('/hr/approvals');
    } catch (e) {
      if (e.response?.status === 409) await afterConflict(e, 'reject');
      else toast.error(e.response?.data?.message || 'Reject failed.');
      setActing(false);
    }
  };

  // Both verbs share the one modal: 'reject' requires a reason, 'approve' takes an
  // optional note. Confirming an approve-and-lock is worth a beat anyway — it freezes
  // attendance for the whole run.
  const submitDecision = () => {
    if (decisionAction === 'approve') return approve(rejectReason.trim());
    return submitReject();
  };

  // Look at the run first: nobody should type a reason for a review that is no longer there to decide.
  const openDecision = async (action) => {
    const fresh = await readRun();
    if (fresh && fresh.status !== 'ATTENDANCE_REVIEW') {
      toast.error(`${fresh.periodLabel || 'This run'} is no longer waiting for attendance review (status now ${fresh.status}). The page has been refreshed.`);
      await load();
      return;
    }
    setDecisionAction(action);
    setRejectReason('');
    setRejectOpen(true);
  };

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
                    marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <button
            onClick={() => navigate('/hr/approvals')}
            style={{ background: 'none', border: 'none', color: 'var(--color-ink-muted)',
                     fontSize: 13, cursor: 'pointer', padding: 0, marginBottom: 6 }}
          >
            ← Back to Attendance Approvals
          </button>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-ink)' }}>
            Attendance Review{run?.periodLabel ? ` — ${run.periodLabel}` : ''}
          </h1>
          {run?.cycleStart && run?.cycleEnd && (
            <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-ink-muted)' }}>
              Cycle {run.cycleStart} → {run.cycleEnd}
              {run?.status ? <> · Status <strong>{run.status}</strong></> : null}
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={() => openDecision('reject')}
            disabled={acting || !decidable}
            title={notWaiting ? `Not waiting for review: status is ${run.status}` : undefined}
            style={{ background: 'var(--color-surface)', color: 'var(--color-danger)',
                     border: '1px solid #fca5a5', borderRadius: 8, padding: '10px 18px',
                     fontWeight: 700, fontSize: 13, cursor: (acting || !decidable) ? 'not-allowed' : 'pointer' }}
          >
            Reject &amp; Send Back
          </button>
          {(() => {
            const blocked = acting || !decidable || editingId !== null || anyDirty || anyNeg || anyOver || anyMismatch || anyAnomaly || cycleNotOver;
            return (
              <button
                onClick={() => openDecision('approve')}
                disabled={blocked}
                title={notWaiting ? `Not waiting for review: status is ${run.status}`
                     : editingId !== null ? 'Save or cancel the row you\'re editing first'
                     : anyDirty ? 'Save all edited rows first'
                     : anyNeg ? 'LOP days cannot be negative'
                     : anyOver ? 'Resolve rows where present + LOP exceed working days'
                     : anyAnomaly ? 'Resolve rows the sync flagged as anomalies'
                     : anyMismatch ? 'Resolve rows where present + LOP + absent don\'t add up to working days'
                     : cycleNotOver ? `This cycle doesn't end until ${run?.cycleEnd} — can't lock before then`
                     : undefined}
                style={{ background: blocked ? 'var(--color-hairline)' : 'var(--color-success)',
                         color: '#fff', border: 'none', borderRadius: 8, padding: '10px 22px',
                         fontWeight: 700, fontSize: 13,
                         cursor: blocked ? 'not-allowed' : 'pointer' }}
              >
                {acting ? 'Working…' : '✓ Approve & Lock'}
              </button>
            );
          })()}
        </div>
      </div>

      {notWaiting && (
        <div role="status" style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          background: 'var(--color-warning-light)', border: '1px solid var(--color-brand-amber)',
          borderRadius: 8, padding: '12px 16px', marginBottom: 12, fontSize: 12.5, color: 'var(--color-warning-text)',
        }}>
          <span>ℹ️</span>
          <span>
            {run.periodLabel} is not waiting for attendance review any more — its status is <strong>{run.status}</strong>
            {run.status === 'DRAFT' ? ' (it was sent back to Admin, or an Admin reverted it)' : ''}. Reject and Approve are off
            until Admin submits it for review again.
          </span>
        </div>
      )}

      {cycleNotOver && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          background: 'var(--color-warning-light)', border: '1px solid var(--color-brand-amber)',
          borderRadius: 8, padding: '12px 16px', marginBottom: 12, fontSize: 12.5, color: 'var(--color-warning-text)',
        }}>
          <span>⏳</span>
          <span>
            {run?.periodLabel}'s attendance cycle doesn't end until <strong>{run?.cycleEnd}</strong> — future/
            in-progress-cycle payroll can't be locked until then. Attendance can still be reviewed and
            corrected below in the meantime; the lock just isn't available yet.
          </span>
        </div>
      )}

      {!loading && records.length > 0 && (
        <PaidLeaveNotice lines={leaveAsLop}>
          Before you Approve &amp; Lock: {leaveAsLop.length > 0
            ? 'check that each day listed here really was a leave.'
            : 'no one in this attendance had a leave counted as LOP under this rule.'}{' '}
          Reject &amp; Send Back, saying what is wrong, if a day should be Present or an intern or probation employee is shown
          with paid leave.
        </PaidLeaveNotice>
      )}

      {(anyDirty || anyOver || anyNeg || anyMismatch || anyAnomaly) && (
        <div style={{ fontSize: 12.5, color: 'var(--color-warning-text)', marginBottom: 12 }}>
          {anyDirty && '⚠ You have unsaved row edits — save them before approving. '}
          {anyNeg && '⚠ LOP days cannot be negative. '}
          {anyOver && '⚠ Some rows have present + LOP over working days. '}
          {anyAnomaly && '⚠ Some rows were flagged as anomalies by the sync. '}
          {anyMismatch && '❓ Some rows don\'t reconcile — present + LOP + absent doesn\'t add up to working days.'}
        </div>
      )}

      {error && (
        <div style={{ padding: '12px 16px', background: 'var(--color-danger-light)',
                      border: '1px solid #fca5a5', borderRadius: 8, fontSize: 13,
                      color: 'var(--color-danger)', marginBottom: 16 }}>
          ✕ {error}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-ink-muted)', fontSize: 15 }}>
          Loading attendance…
        </div>
      ) : records.length === 0 ? (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                      borderRadius: 16, padding: '60px 24px', textAlign: 'center',
                      color: 'var(--color-ink-muted)', fontSize: 14 }}>
          No attendance records for this run.
        </div>
      ) : (
        <div style={{ background: 'var(--color-surface)', borderRadius: 12,
                      border: '1px solid var(--color-hairline)', overflowX: 'auto' }}>
          <AbsentNote style={{ padding: '8px 12px 0' }} />
          <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--color-surface-page)', borderBottom: '1px solid var(--color-hairline)' }}>
                {['#', 'Emp ID', 'Name', 'Dept', 'Month Days', 'Present', 'LOP', 'Absent', 'Week Offs', 'Holidays', 'Paid Days', 'Working', 'Deduction Days', 'Actions'].map(h => (
                  <th key={h} style={['Paid Days', 'Working', 'Deduction Days'].includes(h) ? thHi : th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map((r, idx) => {
                const dirty = isDirty(r);
                const w = r.totalWorkingDays ?? 0;
                const isEditing = editingId === r.id;
                const issue = rowHasIssue(r);
                const editInput = (field, step = '1') => (
                  <input type="number" min="0" step={step} style={numInput}
                    value={edits[r.id][field]}
                    onChange={e => onEdit(r, field, e.target.value)}
                    disabled={savingId === r.id} />
                );
                return (
                  <tr key={r.id} style={{
                    borderBottom: '1px solid #f1f5f9',
                    background: (dirty || isEditing) ? 'var(--color-primary-light)'
                              : issue ? 'var(--color-danger-light)' : '#fff',
                  }}>
                    <td style={{ ...td, color: 'var(--color-ink-muted)', fontWeight: 600 }}>{idx + 1}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{r.employeeId}</td>
                    <td style={td}>{r.employeeName}</td>
                    <td style={{ ...td, color: 'var(--color-ink-muted)' }}>{r.department || '—'}</td>
                    <td style={{ ...td, color: 'var(--color-ink-muted)' }}>{monthDaysOf(r)}</td>
                    <td style={td}>
                      {isEditing ? editInput('presentDays', '0.5') : (
                        <span style={{ fontWeight: 600 }}>{r.presentDays ?? 0}</span>
                      )}
                    </td>
                    <td style={td}>
                      {isEditing ? editInput('lopDays', '0.5') : (
                        <span style={{ fontWeight: 600, color: (r.lopDays ?? 0) > 0 ? 'var(--color-danger)' : 'var(--color-ink)' }}>
                          {r.lopDays ?? 0}
                        </span>
                      )}
                    </td>
                    <td style={{ ...td, color: 'var(--color-ink-muted)' }}
                        title="Absent = approved paid leave — never deducted">
                      {isEditing ? editInput('absentDays', '0.5') : (r.absentDays ?? 0)}
                    </td>
                    <td style={{ ...td, color: 'var(--color-ink-muted)' }}>
                      {isEditing ? editInput('weekOffDays') : (r.weekOffDays ?? 0)}
                    </td>
                    <td style={{ ...td, color: 'var(--color-ink-muted)' }}>
                      {isEditing ? editInput('publicHolidayDays') : (r.publicHolidayDays ?? 0)}
                    </td>
                    <td style={tdHi} title="Paid Days = present + absent (paid leave) + holidays + week-offs (blank/unmarked days aren't counted)">{payDaysOf(r)}</td>
                    <td style={tdHi}>{w}</td>
                    <td style={{ ...tdHi, color: dedDaysOf(r) > 0 ? 'var(--color-danger)' : tdHi.color }}
                        title="Deduction days = LOP days (unpaid)">{dedDaysOf(r)}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      {isEditing ? (
                        <span style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            onClick={() => saveRow(r)}
                            disabled={savingId === r.id}
                            style={{ background: 'var(--color-primary-hover)', color: '#fff',
                                     border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 12,
                                     fontWeight: 700, cursor: savingId === r.id ? 'wait' : 'pointer' }}
                          >
                            {savingId === r.id ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            onClick={() => cancelEdit(r)}
                            disabled={savingId === r.id}
                            style={{ background: 'transparent', color: 'var(--color-ink-muted)',
                                     border: '1px solid var(--color-hairline)', borderRadius: 6,
                                     padding: '3px 10px', fontSize: 12, fontWeight: 600,
                                     cursor: savingId === r.id ? 'wait' : 'pointer' }}
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={() => startEdit(r)}
                          disabled={savingId === r.id || (editingId !== null && editingId !== r.id)}
                          title="Edit this employee's attendance"
                          style={{
                            background: 'transparent', border: '1px solid var(--color-hairline)',
                            color: 'var(--color-ink-muted)', borderRadius: 6,
                            fontSize: 12, fontWeight: 600, padding: '4px 10px',
                            cursor: (editingId !== null && editingId !== r.id) ? 'not-allowed' : 'pointer',
                            opacity: (editingId !== null && editingId !== r.id) ? 0.4 : 1,
                          }}
                        >
                          ✎ Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: 'var(--color-surface-page)', borderTop: '2px solid var(--color-hairline)', fontWeight: 700 }}>
                <td colSpan={4} style={td}>Totals ({records.length})</td>
                <td style={td}>{totals.monthDays}</td>
                <td style={td}>{totals.present}</td>
                <td style={td}>{totals.lop}</td>
                <td style={td}>{totals.absent}</td>
                <td style={td}>{totals.weekOffs}</td>
                <td style={td}>{totals.holidays}</td>
                <td style={tdHi}>{totals.payDays}</td>
                <td style={tdHi}>{totals.working}</td>
                <td style={tdHi}>{totals.dedDays}</td>
                <td style={td}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '3px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 700,
                    background: totals.issues === 0 ? 'var(--color-success-light)' : 'var(--color-danger-light)',
                    color: totals.issues === 0 ? 'var(--color-success-text, var(--color-success))' : 'var(--color-danger)',
                  }}>
                    {totals.issues === 0 ? '✓ All rows reconciled' : `⚠ ${totals.issues} row${totals.issues === 1 ? '' : 's'} need review`}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Reject modal — reason required */}
      {rejectOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'var(--color-surface)', borderRadius: 16, padding: 28,
                        width: '100%', maxWidth: 480, boxShadow: '0 25px 60px rgba(0,0,0,0.18)' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 700, color: 'var(--color-ink)' }}>
              {decisionAction === 'approve' ? 'Approve & Lock Attendance' : 'Reject Attendance Review'}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--color-ink-muted)' }}>
              {decisionAction === 'approve' ? (
                <>
                  This freezes attendance for the run (<strong>ATTENDANCE_LOCKED</strong>).
                  A note is optional — the decision is recorded against your name in the
                  approval history either way.
                  {leaveAsLop.length > 0 && ` ${leaveAsLop.length} probation or intern employee(s) have leave counted as LOP.`}
                </>
              ) : (
                <>
                  This returns the run to <strong>DRAFT</strong> so Admin can correct and
                  re-sync. A reason is required and is recorded in the approval history.
                </>
              )}
            </p>
            <NoteField
              value={rejectReason}
              onChange={setRejectReason}
              rows={4}
              autoFocus
              placeholder={decisionAction === 'approve'
                ? 'Optional — e.g. reconciled against the HRMS export, two LOP corrections applied.'
                : "e.g. Present + LOP don't reconcile for 3 employees — re-sync from HRMS."}
              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-hairline)',
                       borderRadius: 10, padding: '10px 14px', fontSize: 13, color: 'var(--color-ink)',
                       resize: 'vertical', outline: 'none', fontFamily: 'inherit', lineHeight: 1.6 }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                onClick={() => { setRejectOpen(false); setRejectReason(''); }}
                disabled={acting}
                style={{ background: 'var(--color-surface-sunken)', border: 'none', borderRadius: 8,
                         padding: '9px 20px', cursor: acting ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: 13 }}
              >
                Cancel
              </button>
              {(() => {
                const blocked = decisionAction === 'reject' && !rejectReason.trim();
                return (
                  <button
                    onClick={submitDecision}
                    disabled={blocked || acting}
                    style={{ background: blocked ? 'var(--color-hairline)'
                               : decisionAction === 'approve' ? 'var(--color-success)' : 'var(--color-danger)',
                             color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px',
                             cursor: (blocked || acting) ? 'not-allowed' : 'pointer',
                             fontWeight: 700, fontSize: 13 }}
                  >
                    {acting ? 'Working…'
                      : decisionAction === 'approve' ? '✓ Approve & Lock' : 'Reject & Send Back'}
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Locked-attendance confirmation popup (shown after Approve & Lock).
          Redesigned from a flat 3x3 number grid (QA: "not much impressive and not
          understandable") into a narrative: headline sentence → a day-composition
          bar (so the reader SEES how month days split, not just 9 disconnected
          tiles) → the two numbers that actually drive payroll, called out big. */}
      {lockedSummary && (() => {
        const segments = [
          { label: 'Present',   value: lockedSummary.present,   color: 'var(--color-success)' },
          { label: 'Absent', value: lockedSummary.paidLeave, color: 'var(--color-primary)' },
          { label: 'Week-offs', value: lockedSummary.weekOffs,  color: '#94a3b8' },
          { label: 'Holidays',  value: lockedSummary.holidays,  color: 'var(--color-brand-amber)' },
          { label: 'LOP',       value: lockedSummary.lop,       color: 'var(--color-danger)' },
        ].filter(s => s.value > 0);
        const barTotal = segments.reduce((s, x) => s + x.value, 0) || 1;

        return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'var(--color-surface)', borderRadius: 16, padding: 28,
                        width: '100%', maxWidth: 520, boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: 26 }}>🔒</span>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--color-ink)' }}>
                Attendance Locked
              </h3>
            </div>
            <p style={{ margin: '0 0 6px', fontSize: 14, color: 'var(--color-ink-muted)' }}>
              {lockedSummary.periodLabel ? <><strong>{lockedSummary.periodLabel}</strong> · </> : null}
              {lockedSummary.cycle}. These figures are now frozen and feed payroll processing.
              Corrections require unlocking or an arrear in the next cycle.
            </p>
            <p style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700, color: 'var(--color-ink)' }}>
              {lockedSummary.employees} employee{lockedSummary.employees === 1 ? '' : 's'} ·{' '}
              {lockedSummary.monthDays} days each
            </p>

            {/* Day composition — one bar shows how month days split, instead of
                reading 5 separate tiles and adding them up in your head. */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                Day breakdown
              </div>
              <div style={{ display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden',
                            border: '1px solid var(--color-hairline)' }}>
                {segments.map(s => (
                  <div key={s.label} title={`${s.label}: ${s.value}`}
                       style={{ width: `${(s.value / barTotal) * 100}%`, background: s.color }} />
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginTop: 10 }}>
                {segments.map(s => (
                  <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: s.color }} />
                    <span style={{ color: 'var(--color-ink-muted)' }}>{s.label}</span>
                    <strong style={{ color: 'var(--color-ink)' }}>{s.value}</strong>
                  </div>
                ))}
              </div>
            </div>

            {/* What this means for payroll — the two numbers that actually matter */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
              <div style={{ background: 'var(--color-success-light)', border: '1px solid #86efac',
                            borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-success-text)',
                              textTransform: 'uppercase', letterSpacing: '0.05em' }}>Pay days</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--color-success-text)' }}>
                  {lockedSummary.payDays}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-ink-muted)', marginTop: 2 }}>
                  Employees get paid for these days
                </div>
              </div>
              <div style={{
                background: lockedSummary.deductionDays > 0 ? 'var(--color-danger-light)' : 'var(--color-success-light)',
                border: `1px solid ${lockedSummary.deductionDays > 0 ? '#fca5a5' : '#86efac'}`,
                borderRadius: 12, padding: '14px 16px',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700,
                              color: lockedSummary.deductionDays > 0 ? 'var(--color-danger)' : 'var(--color-success-text)',
                              textTransform: 'uppercase', letterSpacing: '0.05em' }}>LOP (unpaid)</div>
                <div style={{ fontSize: 26, fontWeight: 800,
                              color: lockedSummary.deductionDays > 0 ? 'var(--color-danger)' : 'var(--color-success-text)' }}>
                  {lockedSummary.deductionDays}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-ink-muted)', marginTop: 2 }}>
                  {lockedSummary.deductionDays > 0 ? 'Days deducted from pay' : 'No unpaid days this cycle'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setLockedSummary(null); navigate('/hr/approvals'); }}
                style={{ background: 'var(--color-success)', color: '#fff', border: 'none',
                         borderRadius: 8, padding: '10px 24px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
