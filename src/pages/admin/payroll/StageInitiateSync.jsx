import { formatDateTimeIST } from '../../../utils/dateTime';
import NoteField from '../../../components/common/NoteField';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { StageHeader, ReadOnlyNotice, ErrBox, Card, DeletePaidRunDialog } from './wizardUi';
import { primaryBtn, thStyle, tdStyle } from './wizardStyles';
import ExcelFallbackTab from './ExcelFallbackTab';
import { formatTime, formatDateTime } from '../../../utils/dateTime';
import PaidLeaveNotice from '../../../components/PaidLeaveNotice';
import { isNoPaidLeaveNote } from '../../../utils/paidLeave';

/**
 * Stage 1 — Initiate & Sync (FSM: DRAFT).
 * Create or resume the run for the current cycle, then pull attendance from
 * HRMS (or the stub provider) or upload an Excel fallback file.
 */
// A stale runId (localStorage / context still points at a run the backend no
// longer has — deleted, or a different environment/DB) surfaces as a raw
// "PayrollRun not found: <uuid>" message with no way forward (QA: Excel
// upload). Detect it once and recover instead of dead-ending the user.
// Only the backend's explicit "PayrollRun not found" counts. A bare 404 is NOT proof the run
// was deleted: an unmapped route (frontend pointed at a different/older backend build, bad
// VITE_API_URL) also returns 404, and treating that as "run deleted" hid the real failure
// behind a misleading toast while wiping the user's active run.
const isRunNotFoundError = (err) =>
  /payrollrun not found/i.test(err.response?.data?.message || '');

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// Paid Days = present + paid leave + holidays + week-offs — NOT monthDays − LOP. A
// partial-cycle employee (new joiner/leaver) has real, unmarked "blank" days before/
// after their active dates that never land in any of these four buckets; monthDays −
// lop would silently count those blank days as paid. `r.payDays`/`r.deductionDays`
// were never actually present on the API response (always undefined → "—" shown for
// every row) — computed here instead, matching HrAttendanceReview.jsx's payDaysOf.
// halfDays isn't added separately: the backend already splits a half-day 0.5/0.5 into
// presentDays/lopDays, so it's already reflected there.
function payDaysOf(r) {
  return (r.presentDays ?? 0) + (r.absentDays ?? 0)
    + (r.weekOffDays ?? 0) + (r.publicHolidayDays ?? 0);
}
const dedDaysOf = (r) => r.lopDays ?? 0;

// "Run Old Payroll" exists to redo a genuinely closed month — the most likely one
// anyone actually needs is last month, not January of whatever year the clock
// happens to say. Wraps year on a January "now".
function lastMonthAbbr(now = new Date()) {
  const idx = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
  return MONTH_ABBR[idx];
}
function lastMonthYear(now = new Date()) {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

// Bounds for the "Run Old Payroll" month/year pickers — this feature is explicitly
// for a genuinely CLOSED period (pay date already passed), so a future month/year
// combination is nonsense here regardless of what the backend would separately
// reject it for (found 2026-09-04: JAN-DEC was offered unconditionally for any
// typed year, so e.g. DEC 2026 sat right there as a selectable "old" period while
// today was still only Sep 4).
const NOW = new Date();
const CUR_MONTH_IDX = NOW.getMonth(); // 0-based, matches MONTH_ABBR indexing
const CUR_YEAR = NOW.getFullYear();

export default function StageInitiateSync() {
  const {
    currentRun, runId, refreshRun, clearRun,
    attendanceSyncedThisVisit, markAttendanceSynced, resetAttendanceSyncedFlag,
  } = usePayrollRun();
  const { user } = useAuth();
  const role = user?.role?.toLowerCase();
  const isAdmin = role === 'admin';

  // ── Initiate state ──────────────────────────────────────────────────────────
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initiating, setInitiating] = useState(false);
  const [error, setError] = useState(null);
  // The last run that actually got PAID — shown as "the current month" instead of
  // the server's next-cycle suggestion, which can point at a period whose own
  // attendance cycle hasn't finished yet (found 2026-09-03: the day after AUG was
  // paid, this screen headlined "Start Payroll for This Month: SEP 2026" while
  // September's cycle still had 17 days left to run — technically an early-start
  // affordance, not something ready to be presented as the month to act on).
  const [lastPaidRun, setLastPaidRun] = useState(null);
  const [lastPaidLoading, setLastPaidLoading] = useState(true);
  const [deletingLastPaid, setDeletingLastPaid] = useState(false);
  const [deleteLastPaidConfirmOpen, setDeleteLastPaidConfirmOpen] = useState(false);

  // ── Correct ANY paid month (2026-09-04, extended from "last paid only" on ──
  //    explicit product request — validating LOP/payroll calculators needs every
  //    historical month reachable, not just the latest). Separate picker + its
  //    own confirm modal so this never gets confused with the auto-detected
  //    "Current Month" card above, which stays as the fast path for the common case.
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionMonth, setCorrectionMonth] = useState(lastMonthAbbr());
  const [correctionYear, setCorrectionYear] = useState(lastMonthYear());
  const [correctionRun, setCorrectionRun] = useState(null);   // null = not loaded/found
  const [correctionLoading, setCorrectionLoading] = useState(false);
  const [deletingCorrection, setDeletingCorrection] = useState(false);
  const [deleteCorrectionConfirmOpen, setDeleteCorrectionConfirmOpen] = useState(false);

  // ── Run Old Payroll (ADMIN-only override for closed periods) ────────────────

  // ── Sync state ──────────────────────────────────────────────────────────────
  // Excel Fallback by default, not HRMS Sync — HRMS isn't actually connected in this
  // environment (CLAUDE.md §8: StubAttendanceProvider until the real API ships), so
  // landing on that tab first meant an extra manual switch every single time to reach
  // the tab that's actually used. "Open X" below goes straight here now.
  const [activeTab, setActiveTab] = useState('upload');
  const [hrmsStatus, setHrmsStatus] = useState(null);
  const [syncRecords, setSyncRecords] = useState([]);
  const [syncResult, setSyncResult] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorsOpen, setErrorsOpen] = useState(false);
  const [recon, setRecon] = useState(null);   // HRMS↔master reconciliation
  const [reverting, setReverting] = useState(false);  // testing: reset run to DRAFT
  const [deletingRun, setDeletingRun] = useState(false);  // testing: delete run completely
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false); // custom DELETE confirm modal
  const [deleteConfirmText, setDeleteConfirmText] = useState('');    // typed text in modal
  // What was actually synced THIS visit — surfaced in the result banner so
  // "did my upload go through, and which file" is never a guess (QA: admin
  // couldn't tell whether an Excel upload had actually landed).
  const [lastSyncMeta, setLastSyncMeta] = useState(null); // { source: 'HRMS'|'EXCEL', fileName?, at }

  // ── HR rejection → HRMS correction request ──────────────────────────────────
  const [rejectionReason, setRejectionReason] = useState('');
  const [hrmsFbOpen, setHrmsFbOpen] = useState(false);
  const [hrmsEmail, setHrmsEmail] = useState('');
  const [hrmsNote, setHrmsNote] = useState('');
  const [sendingFb, setSendingFb] = useState(false);
  // Whether a correction email already went out for the CURRENT rejection — disables
  // the banner button so it can't be fired twice. Backend-sourced (not just local
  // state) so it survives a refresh and stays correct if another admin already sent
  // it; a fresh HR rejection after a fix naturally resets this to false server-side.
  const [hrmsFeedbackSent, setHrmsFeedbackSent] = useState(false);

  const isDraft = !currentRun || currentRun.status === 'DRAFT';
  // True when this run's own attendance cycle hasn't started yet — found 2026-09-04:
  // a run for OCT 2026 (cycle Sep 21 - Oct 20) existed and reached this screen while
  // today was Sep 4, 17 days before that cycle even opens. The backend now refuses to
  // sync in this state (both HRMS and Excel paths), but it used to fail deep inside
  // the upload with a generic error instead of saying why up front.
  const cycleNotStarted = Boolean(currentRun?.cycleStart) && new Date() < new Date(currentRun.cycleStart);

  // Real (persisted) sync source for THIS run's current attendance — not lastSyncMeta,
  // which is transient client state reset to null on every load, so it's null again
  // after a refresh even though the run really was synced. Only an HRMS/stub API sync
  // has an actual external team to email a correction request to; an Excel upload
  // (EXCEL / EXCEL_UPLOAD) was entered by HR/Admin themselves — "correcting the source"
  // there just means editing/re-uploading the sheet, no email needed (found 2026-09-11:
  // the HRMS-feedback banner was showing, and had been used, for an Excel-sourced
  // rejection with nobody on the other end of that email).
  const currentSyncSource = syncRecords.find(r => r.syncSource)?.syncSource || '';
  const isHrmsSourced = /HRMS|STUB/i.test(currentSyncSource);

  // The period the initiate button will act on — defaults to suggested next due month,
  // but user can freely pick any available previous or current month.
  const [selectedPeriod, setSelectedPeriod] = useState(null);
  const chosenPeriod = selectedPeriod || summary?.periodLabel || '';
  const resumingExisting = Boolean(summary?.existingRunId);

  // Auto-derived summary for the chosen period (or suggested due month).
  const loadSummary = async (targetPeriod) => {
    try {
      const periodToFetch = targetPeriod || selectedPeriod;
      const url = periodToFetch
        ? `/v1/payroll/runs/initiate-summary?periodLabel=${encodeURIComponent(periodToFetch)}`
        : '/v1/payroll/runs/initiate-summary';
      const r = await api.get(url);
      setSummary(r.data.data);
      if (!targetPeriod && !selectedPeriod && r.data.data?.periodLabel) {
        setSelectedPeriod(r.data.data.periodLabel);
      }
    } catch {
      /* summary is optional when resuming a run */
    }
  };

  useEffect(() => {
    loadSummary().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The single most-recently-PAID run, for the "current month" headline and the
  // correction-delete affordance below it. Same endpoint/sort Payroll.jsx uses
  // (newest cycleStart first), so the first PAID entry is the one.
  const loadLastPaidRun = async () => {
    try {
      const r = await api.get('/v1/payroll/runs');
      const runs = (r.data?.data || r.data || [])
        .slice()
        .sort((a, b) => new Date(b.cycleStart || 0) - new Date(a.cycleStart || 0));
      const found = runs.find(x => x.status === 'PAID') || null;
      setLastPaidRun(found);
      return found;
    } catch {
      setLastPaidRun(null);
      return null;
    } finally {
      setLastPaidLoading(false);
    }
  };
  useEffect(() => { loadLastPaidRun(); }, []);

  const handleDeleteLastPaidConfirm = async (reason) => {
    if (!lastPaidRun) return;
    setDeletingLastPaid(true);
    try {
      const targetLabel = lastPaidRun.periodLabel;
      // A paid run is only deleted with a reason on record; the server refuses without one and keeps it in the audit log.
      const r = await api.delete(`/v1/payroll/runs/${lastPaidRun.id}/paid-correction`, { data: { reason } });
      // Immediately re-create this month in DRAFT so it does not disappear from the dropdown
      const initRes = await api.post('/v1/payroll/runs/initiate', { periodLabel: targetLabel, runOldPayroll: true }).catch(() => null);
      if (initRes?.data?.data?.id) {
        localStorage.setItem('ofps_active_run_id', initRes.data.data.id);
      }
      toast.success(r.data?.message || `${targetLabel} reset to draft — ready to re-process.`);
      setDeleteLastPaidConfirmOpen(false);
      await loadLastPaidRun();
      await loadSummary(targetLabel);
      if (initRes?.data?.data?.id) {
        window.location.reload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete the last paid run.');
    } finally {
      setDeletingLastPaid(false);
    }
  };

  // Look up whichever month the correction picker has selected. Unlike
  // loadLastPaidRun (always "the most recent"), this finds ONE specific period by
  // label — reuses the same /v1/payroll/runs list rather than a second endpoint.
  const loadCorrectionRun = async (month, year) => {
    setCorrectionLoading(true);
    setCorrectionRun(null);
    try {
      const r = await api.get('/v1/payroll/runs');
      const runs = r.data?.data || r.data || [];
      const label = `${month} ${year}`;
      setCorrectionRun(runs.find(x => x.periodLabel === label) || null);
    } catch {
      setCorrectionRun(null);
    } finally {
      setCorrectionLoading(false);
    }
  };
  useEffect(() => {
    if (correctionOpen) loadCorrectionRun(correctionMonth, correctionYear);
  }, [correctionOpen, correctionMonth, correctionYear]);

  const handleDeleteCorrectionConfirm = async (reason) => {
    if (!correctionRun) return;
    setDeletingCorrection(true);
    try {
      const targetLabel = correctionRun.periodLabel;
      const r = await api.delete(`/v1/payroll/runs/${correctionRun.id}/paid-correction`, { data: { reason } });
      // Immediately re-create this month in DRAFT so it does not disappear from the dropdown
      const initRes = await api.post('/v1/payroll/runs/initiate', { periodLabel: targetLabel, runOldPayroll: true }).catch(() => null);
      if (initRes?.data?.data?.id) {
        localStorage.setItem('ofps_active_run_id', initRes.data.data.id);
      }
      toast.success(r.data?.message || `${targetLabel} reset to draft — ready to re-process.`);
      setDeleteCorrectionConfirmOpen(false);
      await loadCorrectionRun(correctionMonth, correctionYear);
      await loadLastPaidRun(); // this may have just become (or stopped being) the latest PAID run
      await loadSummary(targetLabel);
      if (initRes?.data?.data?.id) {
        window.location.reload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete that run.');
    } finally {
      setDeletingCorrection(false);
    }
  };

  // When a run is active, load HRMS status + any existing sync records
  useEffect(() => {
    if (!runId) return;
    // Every fresh visit to this stage starts unverified — even if the run
    // already carries attendance rows from an earlier session. Only a real
    // sync/upload click below (markAttendanceSynced) turns this back on.
    resetAttendanceSyncedFlag();
    setLastSyncMeta(null);
    api.get(`/v1/payroll/runs/${runId}/sync/hrms-status`)
      .then(r => setHrmsStatus(r.data.data))
      .catch(() => { });
    api.get(`/v1/payroll/runs/${runId}/rejection-reason`)
      .then(r => {
        setRejectionReason(r.data?.data?.reason || '');
        setHrmsFeedbackSent(Boolean(r.data?.data?.correctionRequestSent));
      })
      .catch(() => { setRejectionReason(''); setHrmsFeedbackSent(false); });
    loadAttendanceRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  // ── Forward HR's rejection reason to the HRMS team ──────────────────────────
  const sendHrmsFeedback = async () => {
    if (!hrmsEmail.trim()) return;
    setSendingFb(true);
    try {
      const r = await api.post(`/v1/payroll/runs/${runId}/hrms-feedback`, {
        toEmail: hrmsEmail.trim(),
        message: hrmsNote.trim(),
      });
      toast.success(r.data?.message || `Correction request emailed to ${hrmsEmail}.`);
      setHrmsFbOpen(false); setHrmsNote('');
      setHrmsFeedbackSent(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not email HRMS.');
    } finally {
      setSendingFb(false);
    }
  };

  // HRMS ↔ employee-master reconciliation (employeeId / name / department).
  // Runs once attendance is synced, before the cycle can be locked.
  useEffect(() => {
    if (!runId || syncRecords.length === 0) { setRecon(null); return; }
    api.get(`/v1/payroll/runs/${runId}/employee-reconciliation`)
      .then(r => setRecon(r.data))
      .catch(() => setRecon(null));
  }, [runId, syncRecords.length]);

  const loadAttendanceRecords = async () => {
    if (!runId) return;
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}/attendance`);
      setSyncRecords(r.data.data || []);
    } catch { /* ignore */ }
  };

  // ── Revert run to DRAFT (testing) ───────────────────────────────────────────
  // Resets this run so the same payroll can be processed again. Clears manager
  // approvals, the computed register (bank/NEFT file + reports source) and any
  // generated payslips; attendance is kept.
  const handleRevert = async () => {
    if (!runId) return;
    if (!window.confirm(
      'Reset this run back to DRAFT?\n\n' +
      'This clears the manager approvals, the computed payroll, the bank (NEFT) file ' +
      'data, the Reports & Compliance figures and any generated payslips for this period. ' +
      'Attendance is preserved. This cannot be undone.'
    )) return;
    setReverting(true);
    setError(null);
    try {
      await api.post(`/v1/payroll/runs/${runId}/revert`);
      await refreshRun(runId);
      await loadAttendanceRecords();
      setSyncResult(null);
      // QA: "even after revert, still showing the data uploaded at last attempt" —
      // that's correct (attendance is deliberately kept, only downstream payroll
      // is cleared), but the confirm dialog's fine print is easy to miss in the
      // moment. State it again here, where the old records are about to reappear.
      toast.success('Run reverted to DRAFT — approvals, computed payroll, bank file & reports cleared. '
        + 'Attendance below is still from your last sync — re-sync or re-upload if it needs to change.',
        { duration: 8000 });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Revert failed.');
    } finally {
      setReverting(false);
    }
  };

  // ── Delete run completely (testing) ─────────────────────────────────────────
  // Unlike Revert, this permanently removes the run row itself along with every
  // artifact scoped to it — approvals, computed register, payslips, dispatch log
  // AND the attendance snapshot. Frees the calendar period entirely so the exact
  // same month can be re-initiated from a clean slate, as many times as needed
  // while testing. Irreversible — requires typing DELETE to confirm.
  // Open the custom DELETE confirm modal (replaces window.prompt which is blocked in production)
  const handleDeleteRun = () => {
    if (!runId || !currentRun) return;
    setDeleteConfirmText('');
    setDeleteConfirmOpen(true);
  };

  // Called when user clicks OK inside the modal
  const handleDeleteConfirm = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleteConfirmOpen(false);
    setDeletingRun(true);
    setError(null);
    try {
      await api.delete(`/v1/payroll/runs/${runId}`);
      toast.success(`${currentRun?.periodLabel} deleted — the period is free to initiate again.`);
      clearRun();
      // The summary was fetched on mount and still names the run we just deleted; without
      // this the initiate view keeps offering to continue a run that no longer exists.
      await loadSummary();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Delete failed.');
    } finally {
      setDeletingRun(false);
    }
  };

  // ── Initiate (or re-enter) the run for the chosen period ────────────────────
  // One button for both cases: initiate is idempotent for an open period, so asking
  // for a month that already has a run hands that run back instead of erroring. A
  // month can therefore be worked through as many times as needed. Closed periods
  // (pay date passed) are refused server-side.
  const handleInitiate = async () => {
    const label = chosenPeriod || summary?.periodLabel;
    if (!label) return;
    setInitiating(true);
    setError(null);
    try {
      // runOldPayroll:true is always safe to send here, not just for a genuinely
      // closed/never-run period: an existing run for the period is returned
      // unconditionally regardless of this flag (PayrollInitiateService.initiateRun,
      // "An existing run for the period is unaffected by this flag"), so this changes
      // nothing for the normal still-open case. It's required, though, the moment
      // "Correct a Paid Month" has deleted a PAST month's run entirely — the period
      // this card suggests can be exactly that (suggestedPayMonth walks back through
      // it via the deletion's audit trail), and without this flag re-initiating it
      // hits the same "closed period" refusal the removed Run Old Payroll card used
      // to exist specifically to bypass.
      const resp = await api.post('/v1/payroll/runs/initiate', {
        periodLabel: label,
        runOldPayroll: true,
      });
      if (!resp.data.success) throw new Error(resp.data.message);
      setActiveTab('upload'); // land on Excel Fallback, not whatever tab was active before
      await refreshRun(resp.data.data.id);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to initiate payroll cycle.');
    } finally {
      setInitiating(false);
    }
  };

  // ── HRMS sync ───────────────────────────────────────────────────────────────
  const handleHrmsSync = async () => {
    if (!runId) return;
    setSyncing(true);
    setError(null);
    setSyncResult(null);
    try {
      const resp = await api.post(`/v1/payroll/runs/${runId}/sync/hrms`);
      setSyncResult(resp.data.data);
      setLastSyncMeta({ source: 'HRMS', at: new Date() });
      markAttendanceSynced();
      await refreshRun(runId);
      await loadAttendanceRecords();
    } catch (err) {
      if (isRunNotFoundError(err)) {
        clearRun();
        toast.error('This payroll run no longer exists — it may have been deleted. Start a new cycle below.');
      } else {
        setError(err.response?.data?.message
          || 'HRMS sync failed. If HRMS is unreachable, use the Excel fallback.');
      }
    } finally {
      setSyncing(false);
    }
  };

  // ── Excel upload ────────────────────────────────────────────────────────────
  // Returns true/false so ExcelFallbackTab knows whether the upload actually
  // landed — it only clears the picked file and shows "uploaded" on success,
  // and keeps the file selected (so the admin can see what failed and retry)
  // on error.
  const handleFileUpload = async (file) => {
    if (!file || !runId) return false;
    if (file.size === 0) {
      setError('The uploaded file is empty.');
      return false;
    }
    if (!file.name.match(/\.(xlsx|xls)$/i)) {
      setError('Please upload a valid Excel file (.xlsx or .xls).');
      return false;
    }
    setUploading(true);
    setError(null);
    setSyncResult(null);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const resp = await api.post(`/v1/payroll/runs/${runId}/sync/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSyncResult(resp.data.data);
      setLastSyncMeta({ source: 'EXCEL', fileName: file.name, at: new Date() });
      markAttendanceSynced();
      await refreshRun(runId);
      await loadAttendanceRecords();
      return true;
    } catch (err) {
      if (isRunNotFoundError(err)) {
        clearRun();
        toast.error('This payroll run no longer exists — it may have been deleted. Start a new cycle below.');
      } else {
        setError(err.response?.data?.message || err.message || 'Upload failed.');
      }
      return false;
    } finally {
      setUploading(false);
    }
  };

  if (loading && !currentRun) {
    return (
      <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-ink-muted)', fontSize: 15 }}>
        Loading payroll summary…
      </div>
    );
  }

  // ════════ No active run yet — Initiate view ════════
  if (!runId) {
    return (
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <StageHeader
          title="Payroll Cycle Status"
          subtitle="Where the last completed payroll stands, and — separately — the early attendance sync for the cycle now in progress."
        />

        {/* "Current month" = the last run that actually reached PAID, not the server's
            next-cycle suggestion below. That suggestion can (correctly) point at a period
            whose own attendance cycle hasn't finished yet — useful for starting the sync
            early, but wrong to headline as "this month's payroll" (found 2026-09-03: the
            morning after AUG was paid, this screen led with SEP while Sep's cycle still
            had 17 days left). Product decision: lead with the last PAID run instead. */}
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 20 }}>
            Current Month (Last Completed Payroll)
          </h2>
          {lastPaidLoading ? (
            <p style={{ fontSize: 13.5, color: 'var(--color-ink-muted)', margin: 0 }}>Loading…</p>
          ) : lastPaidRun ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px 32px' }}>
                <Field label="Period Label" value={lastPaidRun.periodLabel || '—'} highlight />
                <Field label="Status" value="PAID" />
                <Field
                  label="Attendance Cycle"
                  value={lastPaidRun.cycleStart && lastPaidRun.cycleEnd
                    ? `${lastPaidRun.cycleStart} → ${lastPaidRun.cycleEnd}`
                    : '—'}
                />
                <Field label="Pay Date" value={lastPaidRun.payDate || '—'} />
              </div>

              {/* ── Correction tool: delete + re-run ONLY the last PAID run ── */}
              <div style={{
                marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--color-hairline)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
              }}>
                <span style={{ fontSize: 12.5, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                  Need to fix attendance or a payroll calculation for <strong>{lastPaidRun.periodLabel}</strong>?
                  This deletes it completely (attendance, computed payroll, payslips, dispatch history) so it
                  can be re-initiated and reprocessed. Only ever available for this one, most-recent PAID run —
                  older paid months still go through arrears in the current cycle.
                </span>
                <button
                  onClick={async () => {
                    // Refetch right before opening — this page's copy of lastPaidRun
                    // loads once on mount, and "which run is the latest PAID one" can
                    // genuinely change while the page sits open (another tab/session
                    // finishing a run). Acting on a stale id either 409s against a run
                    // that's no longer the latest, or targets the wrong one outright.
                    const fresh = await loadLastPaidRun();
                    if (!fresh) { toast.error('Nothing PAID to correct right now — refreshed.'); return; }
                    setDeleteLastPaidConfirmOpen(true);
                  }}
                  disabled={deletingLastPaid}
                  style={{
                    background: 'transparent', color: 'var(--color-danger)',
                    border: '1.5px solid var(--color-danger)', borderRadius: 8, padding: '9px 18px',
                    fontWeight: 700, fontSize: 13, cursor: deletingLastPaid ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
                  }}
                >
                  {deletingLastPaid ? 'Deleting…' : `🗑 Delete ${lastPaidRun.periodLabel} & Re-run`}
                </button>
              </div>
            </>
          ) : (
            <p style={{ fontSize: 13.5, color: 'var(--color-ink-muted)', margin: 0 }}>
              No payroll run has been paid yet.
            </p>
          )}
        </Card>

        {/* Deleting a PAID month asks for a reason (kept in the audit log) as well as the typed DELETE */}
        {deleteLastPaidConfirmOpen && lastPaidRun && (
          <DeletePaidRunDialog
            periodLabel={lastPaidRun.periodLabel} busy={deletingLastPaid}
            onConfirm={handleDeleteLastPaidConfirm} onCancel={() => setDeleteLastPaidConfirmOpen(false)}
          />
        )}

        {summary && !summary.nothingOpenYet && (
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', margin: 0 }}>
                Next Payroll — {summary.periodLabel}
              </h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px 32px' }}>
              <Field label="Period Label" value={summary.periodLabel || '—'} />
              <Field label="Active Employees" value={summary.activeEmployeeCount ?? '—'} highlight />
              <Field
                label="Attendance Cycle"
                value={summary.cycleStart && summary.cycleEnd
                  ? `${summary.cycleStart} → ${summary.cycleEnd}`
                  : '—'}
              />
              <Field label="Pay Date" value={summary.payDate || '—'} />
            </div>

            {/* Pay months go in order: a month cannot be worked on while an earlier one is unpaid. Say which one,
                and take the admin straight to it. */}
            {summary.blockedByPeriod && (
              <div role="alert" data-testid="month-order-block" style={{
                marginTop: 18, padding: '12px 14px', borderRadius: 10,
                background: 'var(--color-warning-light)', border: '1px solid #fde68a',
                color: 'var(--color-warning-text)', fontSize: 13, lineHeight: 1.55,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
              }}>
                <span>{summary.blockedMessage}</span>
                <button
                  type="button"
                  onClick={() => { setSelectedPeriod(summary.blockedByPeriod); loadSummary(summary.blockedByPeriod); }}
                  style={{
                    padding: '6px 14px', borderRadius: 8, border: '1px solid #f59e0b', background: '#fff',
                    color: 'var(--color-warning-text)', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap',
                  }}
                >
                  Go to {summary.blockedByPeriod}
                </button>
              </div>
            )}

            {/* Say WHY this month was picked. The rule (stay on month M until M is
                actually paid, then roll to M+1) is invisible otherwise, and when it was
                wrong — jumping to the next month the day after the 20th — it just looked
                like the wizard was stuck on the wrong month with no explanation. */}
            <p style={{
              marginTop: 18, marginBottom: 18, paddingTop: 14,
              borderTop: '1px solid var(--color-hairline)',
              fontSize: 12.5, lineHeight: 1.6, color: 'var(--color-ink-muted)',
            }}>
              <strong style={{ color: 'var(--color-ink)' }}>{summary.periodLabel}</strong>'s attendance cycle
              ({summary.cycleStart} → {summary.cycleEnd}) is already open, ahead of its own pay
              date <strong style={{ color: 'var(--color-ink)' }}>{summary.payDate}</strong>. You can start
              syncing its attendance now as it comes in — nothing here needs to be finished or paid today.
            </p>

            {/* One click straight into Excel Fallback — no separate "click to open"
                box first. Used to be its own card below this one, requiring a click
                here to reveal a second click there; folded into one action, and
                handleInitiate below defaults the sync tab to Excel Fallback so this
                button lands directly on the upload UI, not on HRMS Sync. */}
            <button
              onClick={handleInitiate}
              disabled={!summary || initiating || Boolean(summary.blockedByPeriod)}
              style={primaryBtn(!summary || initiating || Boolean(summary.blockedByPeriod))}
            >
              {initiating
                ? 'Opening…'
                : `${resumingExisting ? 'Continue' : 'Open'} ${chosenPeriod || 'the cycle'} — Upload Attendance`}
            </button>
          </Card>
        )}

        {/* Everything up to and including the suggested period is already PAID and the
            next cycle genuinely hasn't started — there is nothing open to sync or
            continue. Say so plainly instead of presenting a paid month as actionable
            (found 2026-09-04: this is exactly how OCT 2026 got initiated 17 days
            before its own cycle opened). */}
        {summary && summary.nothingOpenYet && (
          <Card>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <span style={{ fontSize: 20, lineHeight: 1 }}>✓</span>
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', margin: '0 0 6px' }}>
                  Nothing open right now
                </h2>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                  <strong style={{ color: 'var(--color-ink)' }}>{summary.periodLabel}</strong> is already{' '}
                  <strong style={{ color: 'var(--color-success)' }}>PAID</strong>, and the next cycle hasn't
                  started yet. Future-month payroll can't process before its cycle opens
                  on <strong style={{ color: 'var(--color-ink)' }}>
                    {summary.cycleEnd ? new Date(new Date(summary.cycleEnd).getTime() + 86400000).toISOString().slice(0, 10) : '—'}
                  </strong> — come back then to start syncing attendance for it.
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* "Run Old Payroll" (manual month/year picker for a closed period) removed
            2026-09-10 — the "Next Cycle" card above now walks backward through any
            unfinished chain on its own (suggestedPayMonth in PayrollInitiateService),
            so the common case (start the next closed month after the last PAID one)
            never needed a manual picker to begin with; using this to jump straight to
            an arbitrary future closed month would just create a payroll-history gap.
            The backend escape hatch (initiate with runOldPayroll:true) still exists
            for ADMIN for a genuine edge case — it's just no longer surfaced here. */}

        {/* Correct ANY paid month — 2026-09-04, extended on explicit product request
            from "only the latest PAID run" so every historical month can be re-run
            against fresh attendance to validate the LOP/payroll calculators. Deletion
            itself is the SAME backend action as the "Current Month" card's button
            above (paid-correction) — this is just a picker in front of it so any of
            the PAID months (not only the newest) can be targeted. */}
        {isAdmin && (
          <Card>
            <button
              onClick={() => setCorrectionOpen(o => !o)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                background: 'transparent', border: 'none', cursor: 'pointer',
                padding: 0, fontFamily: 'inherit', textAlign: 'left',
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-ink)' }}>
                🛠 Correct a Paid Month
              </span>
              <span style={{ fontSize: 12, color: 'var(--color-ink-muted)' }}>
                — delete &amp; re-run any past PAID month, not just the latest
              </span>
              <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--color-ink-muted)' }}>
                {correctionOpen ? '▾ hide' : '▸ show'}
              </span>
            </button>

            {correctionOpen && (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--color-hairline)' }}>
                <p style={{ fontSize: 12.5, color: 'var(--color-warning-text)', lineHeight: 1.6, margin: '0 0 14px' }}>
                  ⚠ Permanently deletes that month's attendance, computed payroll, approvals and
                  payslips (already-emailed copies are not recalled), so it can be re-initiated and
                  reprocessed with fresh attendance. Pick the month below to see its current status
                  before deciding.
                </p>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 16 }}>
                  <div>
                    <label style={{
                      display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
                      textTransform: 'uppercase', color: 'var(--color-ink-muted)', marginBottom: 6,
                    }}>
                      Month
                    </label>
                    <select
                      value={correctionMonth}
                      onChange={e => setCorrectionMonth(e.target.value)}
                      disabled={deletingCorrection}
                      style={{
                        padding: '9px 12px', borderRadius: 8, fontSize: 14, fontWeight: 600,
                        border: '1px solid var(--color-hairline)', background: 'var(--color-surface)',
                        color: 'var(--color-ink)', fontFamily: 'inherit',
                      }}
                    >
                      {MONTH_ABBR.map((m, i) => (correctionYear >= CUR_YEAR && i > CUR_MONTH_IDX) ? null : <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{
                      display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
                      textTransform: 'uppercase', color: 'var(--color-ink-muted)', marginBottom: 6,
                    }}>
                      Year
                    </label>
                    <input
                      type="number"
                      value={correctionYear}
                      max={CUR_YEAR}
                      onChange={e => {
                        const y = Math.min(Number(e.target.value) || CUR_YEAR, CUR_YEAR);
                        setCorrectionYear(y);
                        if (y >= CUR_YEAR && MONTH_ABBR.indexOf(correctionMonth) > CUR_MONTH_IDX) {
                          setCorrectionMonth(MONTH_ABBR[CUR_MONTH_IDX]);
                        }
                      }}
                      disabled={deletingCorrection}
                      style={{
                        padding: '9px 12px', borderRadius: 8, fontSize: 14, fontWeight: 600,
                        border: '1px solid var(--color-hairline)', background: 'var(--color-surface)',
                        color: 'var(--color-ink)', width: 100, fontFamily: 'inherit',
                      }}
                    />
                  </div>
                </div>

                {correctionLoading ? (
                  <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>Checking…</p>
                ) : !correctionRun ? (
                  <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>
                    No run exists for <strong>{correctionMonth} {correctionYear}</strong> — nothing to correct here.
                  </p>
                ) : correctionRun.status !== 'PAID' ? (
                  <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>
                    <strong>{correctionRun.periodLabel}</strong> exists but is at status{' '}
                    <strong>{correctionRun.status}</strong>, not PAID — this tool only deletes
                    completed (PAID) runs. Use "Delete Run Completely" on that run's own Get
                    Attendance page instead.
                  </p>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, color: 'var(--color-ink)' }}>
                      <strong>{correctionRun.periodLabel}</strong> is <strong style={{ color: 'var(--color-success)' }}>PAID</strong> —
                      total net pay {correctionRun.totalNetPay ? `₹${Number(correctionRun.totalNetPay).toLocaleString('en-IN')}` : '—'}.
                    </span>
                    <button
                      onClick={() => setDeleteCorrectionConfirmOpen(true)}
                      disabled={deletingCorrection}
                      style={{
                        background: 'transparent', color: 'var(--color-danger)',
                        border: '1.5px solid var(--color-danger)', borderRadius: 8, padding: '9px 18px',
                        fontWeight: 700, fontSize: 13, cursor: deletingCorrection ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
                      }}
                    >
                      {deletingCorrection ? 'Deleting…' : `🗑 Delete ${correctionRun.periodLabel} & Re-run`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>
        )}

        {deleteCorrectionConfirmOpen && correctionRun && (
          <DeletePaidRunDialog
            periodLabel={correctionRun.periodLabel} busy={deletingCorrection}
            onConfirm={handleDeleteCorrectionConfirm} onCancel={() => setDeleteCorrectionConfirmOpen(false)}
          />
        )}

        <ErrBox msg={error} />
      </div>
    );
  }

  // ════════ Active run — Sync view ════════
  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <StageHeader
        title="Get Attendance"
        subtitle="Bring in attendance for this pay cycle from the HRMS system, or upload an Excel sheet."
      />

      {!isDraft && (
        <ReadOnlyNotice
          status={currentRun?.status}
          expected="DRAFT"
          message={
            <>Attendance is locked — the run has moved past <strong>DRAFT</strong>.
              Re-syncing is disabled. Unlocking requires an Admin (with a reason).</>
          }
        />
      )}

      {/* Cycle info banner */}
      {currentRun && (
        <div style={{
          background: 'var(--color-primary-light)', border: '1px solid #c7d2fe',
          borderRadius: 10, padding: '14px 20px', marginBottom: 24,
          display: 'flex', gap: 32, flexWrap: 'wrap',
        }}>
          <InfoItem label="Period" value={currentRun.periodLabel || '—'} />
          {currentRun.cycleStart && currentRun.cycleEnd && (
            <InfoItem label="Cycle" value={`${currentRun.cycleStart} → ${currentRun.cycleEnd}`} />
          )}
          {currentRun.payDate && <InfoItem label="Pay Date" value={currentRun.payDate} />}
          <InfoItem label="Status" value={currentRun.status} highlight />
        </div>
      )}

      {/* This run's cycle hasn't started — nothing below can do anything real yet. */}
      {cycleNotStarted && (
        <div style={{
          background: 'var(--color-warning-light)', border: '1px solid var(--color-brand-amber)',
          borderRadius: 10, padding: '16px 20px', marginBottom: 24,
          display: 'flex', alignItems: 'flex-start', gap: 12,
        }}>
          <span style={{ fontSize: 20, lineHeight: 1 }}>⏳</span>
          <div>
            <strong style={{ fontSize: 14, color: 'var(--color-warning-text)', display: 'block', marginBottom: 4 }}>
              {currentRun.periodLabel}'s attendance cycle hasn't started yet
            </strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
              Its cycle opens on <strong style={{ color: 'var(--color-ink)' }}>{currentRun.cycleStart}</strong> —
              future-month payroll can't process before then, so HRMS Sync and Excel Fallback below
              are disabled for now. This run exists and will be ready to sync attendance
              once its cycle actually opens; there's nothing to fix or upload before that.
            </p>
          </div>
        </div>
      )}

      {/* HR rejected the attendance → admin corrects and forwards to HRMS */}
      {isDraft && rejectionReason && (
        <div style={{
          background: 'var(--color-warning-light)', border: '1px solid var(--color-brand-amber)',
          borderRadius: 10, padding: '14px 18px', marginBottom: 24,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span style={{ fontSize: 18 }}>⚠️</span>
            <strong style={{ fontSize: 14, color: 'var(--color-warning-text)' }}>
              HR rejected this attendance batch
            </strong>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--color-ink)', lineHeight: 1.6 }}>
            <strong>Reason:</strong> {rejectionReason}
          </p>
          {isHrmsSourced ? (
            <>
              <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                This batch came from the HRMS API sync — correct it at the source, then forward
                this reason to the HRMS team so they can fix it there.
              </p>
              <button
                onClick={() => setHrmsFbOpen(true)}
                disabled={hrmsFeedbackSent}
                style={{
                  background: hrmsFeedbackSent ? 'var(--color-hairline)' : 'var(--color-brand-amber)',
                  color: hrmsFeedbackSent ? 'var(--color-ink-muted)' : '#fff', border: 'none',
                  borderRadius: 8, padding: '9px 18px', fontWeight: 700, fontSize: 13,
                  cursor: hrmsFeedbackSent ? 'not-allowed' : 'pointer'
                }}
              >
                {hrmsFeedbackSent ? '✓ Correction request sent' : '✉ Send correction request to HRMS'}
              </button>
            </>
          ) : (
            // Excel-sourced (EXCEL / EXCEL_UPLOAD) — HR/Admin entered this data themselves,
            // so there's no external HRMS team to email; "correcting the source" just means
            // editing/re-uploading the sheet above and re-submitting. Found 2026-09-11: this
            // banner was showing (and had been used) the "email HRMS" button for an
            // Excel-sourced rejection with nobody on the other end of that email.
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
              Correct the source data — edit and re-upload the Excel sheet above — then
              re-submit for HR's review. No email is needed here since this attendance was
              entered by hand, not pulled from an external HRMS.
            </p>
          )}
        </div>
      )}

      {/* Revert (testing) — reset the whole run to DRAFT to re-process it.
          Never offered for PAID/PAYMENT_INITIATED: PAID is terminal and immutable, and
          PAYMENT_INITIATED means the bank file/payslips may already be in flight — the
          backend rejects both with 409 regardless, this just avoids showing a dead-end
          button (CLAUDE.md §7/§9). */}
      {currentRun && currentRun.status !== 'DRAFT'
        && currentRun.status !== 'PAID' && currentRun.status !== 'PAYMENT_INITIATED' && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            flexWrap: 'wrap', background: 'var(--color-danger-light)', border: '1px solid #fca5a5',
            borderRadius: 10, padding: '12px 18px', marginBottom: 24,
          }}>
            <span style={{ fontSize: 13, color: 'var(--color-danger-text)' }}>
              <strong>Admin reset:</strong> return this run to <strong>DRAFT</strong> to process it again.
              Clears manager approvals, computed payroll, the bank (NEFT) file and reports — attendance is kept.
            </span>
            <button
              onClick={handleRevert}
              disabled={reverting}
              style={{
                background: reverting ? 'var(--color-hairline)' : 'var(--color-danger)',
                color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px',
                fontWeight: 700, fontSize: 13, cursor: reverting ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
              }}
            >
              {reverting ? 'Reverting…' : '↺ Revert run to DRAFT'}
            </button>
          </div>
        )}

      {/* Delete (testing) — permanently remove the run so the same period can be
          re-initiated from a clean slate, as many times as needed while testing.
          Never offered for PAID/PAYMENT_INITIATED — see the Revert note above; the
          backend enforces this regardless, this just avoids a dead-end button. */}
      {currentRun && currentRun.status !== 'PAID' && currentRun.status !== 'PAYMENT_INITIATED' && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          flexWrap: 'wrap', background: 'var(--color-surface-page)', border: '1px dashed var(--color-danger)',
          borderRadius: 10, padding: '12px 18px', marginBottom: 24,
        }}>
          <span style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>
            <strong style={{ color: 'var(--color-danger-text)' }}>Testing only:</strong> permanently delete
            this run (attendance, computed payroll, approvals, payslips — everything) so{' '}
            <strong>{currentRun.periodLabel}</strong> can be initiated fresh from scratch.
          </span>
          <button
            onClick={handleDeleteRun}
            disabled={deletingRun}
            style={{
              background: 'transparent', color: 'var(--color-danger)',
              border: '1.5px solid var(--color-danger)', borderRadius: 8, padding: '9px 18px',
              fontWeight: 700, fontSize: 13, cursor: deletingRun ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
            }}
          >
            {deletingRun ? 'Deleting…' : '🗑 Delete Run Completely'}
          </button>
        </div>
      )}

      {/* ── Custom DELETE confirm modal (replaces window.prompt — blocked by browsers in prod) ── */}
      {deleteConfirmOpen && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#fff', borderRadius: 14, padding: '32px 28px',
            maxWidth: 460, width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
          }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17, color: '#111' }}>⚠️ Delete Payroll Run</h3>
            <p style={{ fontSize: 13.5, color: '#444', lineHeight: 1.6, margin: '0 0 18px' }}>
              This permanently deletes the <strong>{currentRun?.periodLabel}</strong> run and everything
              in it — attendance, computed payroll, approvals, payslips and dispatch history.
              The period becomes available to initiate fresh from scratch.
              <strong> This cannot be undone.</strong>
            </p>
            <p style={{ fontSize: 13, fontWeight: 600, color: '#111', marginBottom: 8 }}>
              Type <code style={{ background: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: 4 }}>DELETE</code> to confirm:
            </p>
            <input
              autoFocus
              value={deleteConfirmText}
              onChange={e => setDeleteConfirmText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleDeleteConfirm(); if (e.key === 'Escape') setDeleteConfirmOpen(false); }}
              placeholder="Type DELETE"
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '10px 14px', fontSize: 15, fontWeight: 700,
                border: `2px solid ${deleteConfirmText === 'DELETE' ? '#16a34a' : '#d1d5db'}`,
                borderRadius: 8, outline: 'none', letterSpacing: '0.05em',
                color: deleteConfirmText === 'DELETE' ? '#15803d' : '#111',
                marginBottom: 20,
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setDeleteConfirmOpen(false); setDeleteConfirmText(''); }}
                style={{ padding: '9px 20px', borderRadius: 8, border: '1.5px solid #d1d5db', background: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer', color: '#374151' }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleteConfirmText !== 'DELETE'}
                style={{
                  padding: '9px 20px', borderRadius: 8, border: 'none', fontSize: 14, fontWeight: 700,
                  cursor: deleteConfirmText !== 'DELETE' ? 'not-allowed' : 'pointer',
                  background: deleteConfirmText !== 'DELETE' ? '#fca5a5' : '#dc2626',
                  color: '#fff',
                }}
              >
                OK — Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sync result summary */}
      {syncResult && (
        <div style={{
          background: syncResult.failedRows?.length === 0 ? 'var(--color-success-light)' : 'var(--color-warning-light)',
          border: `1px solid ${syncResult.failedRows?.length === 0 ? '#86efac' : '#fcd34d'}`,
          borderRadius: 10, padding: '18px 22px', marginBottom: 24,
        }}>
          <p style={{
            fontWeight: 700, margin: '0 0 4px',
            color: syncResult.failedRows?.length === 0 ? 'var(--color-success)' : 'var(--color-warning-text)',
            fontSize: 14,
          }}>
            {syncResult.failedRows?.length === 0 ? '✓' : '⚠'}{' '}
            Attendance data synced for {currentRun?.periodLabel}.{' '}
            {syncResult.successCount} employees loaded
            {syncResult.anomalyCount > 0 ? `, ${syncResult.anomalyCount} anomalies flagged.` : '.'}
          </p>

          {/* Explicit provenance for THIS action, not the general "last sync"
              banner further down — answers "did it upload, and which file". */}
          {lastSyncMeta && (
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--color-ink-muted)' }}>
              {lastSyncMeta.source === 'EXCEL'
                ? <>via Excel upload — <strong style={{ color: 'var(--color-ink)' }}>{lastSyncMeta.fileName}</strong></>
                : <>via HRMS sync</>}
              {' '}at {formatTime(lastSyncMeta.at, { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <StatPill label="Total" value={syncResult.totalEmployees} color="var(--color-ink-muted)" />
            <StatPill label="Synced" value={syncResult.successCount} color="var(--color-success)" />
            <StatPill label="Anomalies" value={syncResult.anomalyCount} color="var(--color-brand-amber)" />
            <StatPill label="Failed" value={syncResult.failedRows?.length ?? 0} color="var(--color-danger)" />
          </div>

          {syncResult.failedRows?.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <button
                onClick={() => setErrorsOpen(o => !o)}
                style={{
                  fontSize: 13, color: 'var(--color-danger)', background: 'none',
                  border: 'none', cursor: 'pointer', fontWeight: 600, padding: 0,
                }}
              >
                {errorsOpen ? '▾' : '▸'} {syncResult.failedRows.length} failed row(s) — click to {errorsOpen ? 'hide' : 'view'}
              </button>
              {errorsOpen && (
                <ul style={{ marginTop: 8, paddingLeft: 20, fontSize: 12, color: 'var(--color-danger)' }}>
                  {syncResult.failedRows.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              )}
            </div>
          )}

          {syncResult.leaveWarnings?.length > 0 && (
            <PaidLeaveNotice lines={syncResult.leaveWarnings} style={{ marginTop: 12, marginBottom: 0 }}>
              The sheet marks leave for these people, so it is counted as LOP. If a day was not a leave, correct the sheet
              and upload it again.
            </PaidLeaveNotice>
          )}

          {syncResult.warning && (
            <p style={{
              marginTop: 12, marginBottom: 0, fontSize: 12.5,
              color: 'var(--color-warning-text)', fontWeight: 600,
            }}>
              ⚠ {syncResult.warning}
            </p>
          )}
        </div>
      )}

      {/* Sync tabs */}
      <div style={{
        background: 'var(--color-surface)', borderRadius: 12, border: '1px solid var(--color-hairline)',
        overflow: 'hidden', marginBottom: 24,
        opacity: isDraft && !cycleNotStarted ? 1 : 0.6,
        pointerEvents: isDraft && !cycleNotStarted ? 'auto' : 'none',
      }}>
        <div style={{ display: 'flex', borderBottom: '1px solid var(--color-hairline)' }}>
          {[
            { key: 'hrms', label: '🔗 HRMS Sync' },
            { key: 'upload', label: '📤 Excel Fallback' },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => { setActiveTab(tab.key); setError(null); }}
              style={{
                padding: '14px 28px', border: 'none',
                background: activeTab === tab.key ? '#fff' : '#f8fafc',
                color: activeTab === tab.key ? 'var(--color-primary-hover)' : 'var(--color-ink-muted)',
                fontWeight: activeTab === tab.key ? 700 : 500,
                fontSize: 14, cursor: 'pointer',
                borderBottom: activeTab === tab.key ? '2px solid var(--color-primary-hover)' : '2px solid transparent',
                transition: 'all 0.15s',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ padding: 28 }}>
          {activeTab === 'hrms' && (
            <div>
              {/* HRMS API key connection — relocated here from Settings so the key
                  config + sync live together; switch to the Excel tab if no key. */}
              <HrmsConnection disabled={!isDraft} />

              <div style={{
                background: 'var(--color-surface-page)', borderRadius: 8,
                padding: '16px 20px', marginBottom: 24,
                display: 'flex', alignItems: 'center', gap: 14,
              }}>
                <div style={{
                  width: 10, height: 10, borderRadius: '50%',
                  background: hrmsStatus?.status === 'READY' ? 'var(--color-success)' : 'var(--color-brand-amber)',
                  flexShrink: 0,
                }} />
                <div>
                  <p style={{ margin: 0, fontWeight: 600, color: 'var(--color-ink)', fontSize: 14 }}>
                    {hrmsStatus?.status === 'READY' ? 'HRMS Connected' : 'Using Internal HR Records'}
                  </p>
                  <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--color-ink-muted)' }}>
                    {hrmsStatus?.status === 'READY'
                      ? hrmsStatus.url
                      : 'Attendance pulled from internal HR attendance records.'}
                    {hrmsStatus?.syncedCount > 0
                      ? ` · ${hrmsStatus.syncedCount} employees already synced.`
                      : ''}
                  </p>
                </div>
              </div>

              <p style={{ fontSize: 14, color: 'var(--color-ink-muted)', marginBottom: 20 }}>
                Pulls attendance records for the cycle period and computes
                present/absent/LOP per active employee. Existing sync data is replaced.
                If HRMS is unreachable, the run is never blocked — use the Excel fallback tab.
              </p>

              {syncing && (
                <p style={{ fontSize: 13, color: 'var(--color-primary-hover)', marginBottom: 12 }}>
                  ⏳ Syncing employee data…
                </p>
              )}

              <button onClick={handleHrmsSync} disabled={syncing} style={primaryBtn(syncing)}>
                {syncing
                  ? 'Syncing…'
                  : hrmsStatus?.status === 'READY'
                    ? '⟳ Sync from HRMS'
                    : '⟳ Sync from Internal Records'}
              </button>
            </div>
          )}

          {activeTab === 'upload' && (
            <ExcelFallbackTab
              cycleStart={currentRun?.cycleStart}
              cycleEnd={currentRun?.cycleEnd}
              payPeriod={currentRun?.periodLabel}
              onUpload={handleFileUpload}
              uploading={uploading}
              disabled={!isDraft}
            />
          )}

          <ErrBox msg={error} />
        </div>
      </div>

      {/* Synced records table */}
      {syncRecords.length > 0 && (
        <Card>
          <div style={{ margin: '0 0 16px' }}>
            <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', margin: 0 }}>
              Attendance Records — {syncRecords.length} employees
            </h2>
            {(() => {
              // Honest provenance: this data is whatever was last synced into the run —
              // it may be from an earlier session, NOT necessarily this visit. Show when
              // and how, so the table never reads as "just synced" when it wasn't.
              const src = syncRecords.find(r => r.syncSource)?.syncSource;
              const times = syncRecords.map(r => r.syncedAt).filter(Boolean).sort();
              const when = times.length ? (formatDateTimeIST(times[times.length - 1]) || null) : null;   // IST, zone written out
              if (!when && !src) return null;
              // QA: easy to miss this as small gray subtext and assume the table
              // is fresh — promote it to a proper notice so stale data (e.g. right
              // after an admin Revert, which deliberately keeps attendance as-is)
              // is impossible to overlook.
              return (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 8, marginTop: 8,
                  padding: '8px 12px', borderRadius: 8,
                  background: 'var(--color-warning-light)', color: 'var(--color-warning-text)',
                  fontSize: 12.5, fontWeight: 500,
                }}>
                  <span style={{ fontSize: 14 }}>ℹ️</span>
                  <span>
                    Showing the last sync{src ? <> via <strong>{src}</strong></> : null}
                    {when ? <> ({when})</> : null} — not necessarily this visit.
                    Re-sync or upload above to bring in fresh data.
                  </span>
                </div>
              );
            })()}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {['Emp Code', 'Name', 'Dept', 'Month Days', 'Present', 'Absent', 'Half-Day', 'Week Offs', 'Holidays', 'LOP', 'Paid Days', 'Deduction Days', 'Source', 'Anomaly'].map(h => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {syncRecords.map((r, i) => (
                  <tr key={i} style={{ background: r.anomaly ? 'var(--color-warning-light)' : 'transparent' }}>
                    <td style={tdStyle}>{r.employeeId}</td>
                    <td style={tdStyle}>{r.employeeName}</td>
                    <td style={tdStyle}>{r.department || '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>{r.totalMonthDays ?? r.totalWorkingDays ?? '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: 'var(--color-success)', fontWeight: 600 }}>
                      {r.presentDays ?? '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: r.absentDays > 0 ? 'var(--color-brand-amber)' : 'var(--color-ink-muted)' }}
                      title="Absent = approved paid leave per the HRMS contract — they never reduce pay">
                      {r.absentDays ?? '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>{r.halfDays ?? '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: 'var(--color-ink-muted)' }}>{r.weekOffDays ?? '—'}</td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: 'var(--color-ink-muted)' }}>{r.publicHolidayDays ?? '—'}</td>
                    <td style={{
                      ...tdStyle, textAlign: 'center', fontWeight: 600,
                      color: r.lopDays > 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)',
                    }}>
                      {r.lopDays ?? '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 600, color: 'var(--color-ink)' }}
                      title="Paid days = present + absent (paid leave) + holidays + week-offs (blank/unmarked days aren't counted)">
                      {payDaysOf(r)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', color: dedDaysOf(r) > 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)' }}
                      title="Deduction days = LOP days (unpaid)">
                      {dedDaysOf(r)}
                    </td>
                    <td style={tdStyle}>
                      <span style={{
                        fontSize: 11, padding: '2px 8px', borderRadius: 4, fontWeight: 600,
                        background: r.syncSource === 'HRMS' ? 'var(--color-primary-light)' : 'var(--color-success-light)',
                        color: r.syncSource === 'HRMS' ? 'var(--color-primary-hover)' : 'var(--color-success)',
                      }}>
                        {r.syncSource || '—'}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      {r.anomaly || isNoPaidLeaveNote(r.notes)
                        ? <span title={[r.anomalyReason, r.notes].filter(Boolean).join(' · ')} style={{ color: 'var(--color-brand-amber)', fontWeight: 700, cursor: 'help' }}>⚠</span>
                        : <span style={{ color: 'var(--color-success)' }}>✓</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Employee data reconciliation — HRMS vs employee master (id / name / dept) */}
      {recon && recon.available && recon.summary && (
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-ink)' }}>
              Employee Data Sync Check
            </span>
            <span style={{
              marginLeft: 'auto', fontSize: 12, fontWeight: 700, padding: '2px 10px', borderRadius: 999,
              background: recon.canProceed && attendanceSyncedThisVisit
                ? 'var(--color-success-light)'
                : recon.canProceed ? 'var(--color-warning-light)' : 'var(--color-danger-light)',
              color: recon.canProceed && attendanceSyncedThisVisit
                ? 'var(--color-success-text)'
                : recon.canProceed ? 'var(--color-warning-text)' : 'var(--color-danger-text)',
            }}>
              {recon.canProceed && attendanceSyncedThisVisit
                ? '✓ In sync'
                : recon.canProceed ? '⚠ Not synced this visit' : '⚠ Action needed'}
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 12px' }}>
            Checks every active employee ({recon.summary.masterCount ?? '—'}) against the{' '}
            {recon.summary.syncedCount ?? '—'} row(s) actually synced into this run
            {recon.syncSource ? <> ({recon.syncSource})</> : null} — not a live re-fetch — so a
            missing or extra employee is caught before payroll is computed.
          </p>
          {recon.canProceed && !attendanceSyncedThisVisit && (
            <p style={{
              fontSize: 12.5, color: 'var(--color-warning-text)', fontWeight: 600,
              margin: '0 0 12px', padding: '8px 12px', borderRadius: 6,
              background: 'var(--color-warning-light)',
            }}>
              This reflects attendance synced in an earlier visit, not this one — click{' '}
              <strong>⟳ Sync from HRMS</strong> or upload an Excel sheet above before continuing.
            </p>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            {[
              { label: 'Synced', value: recon.summary.matched, color: 'var(--color-success)' },
              { label: 'Mismatch', value: recon.summary.mismatched, color: 'var(--color-warning-text)' },
              { label: 'Missing (not synced)', value: recon.summary.missing, color: 'var(--color-danger)' },
              { label: 'Unknown in master', value: recon.summary.unknownInMaster, color: 'var(--color-danger)' },
            ].map(s => (
              <div key={s.label} style={{
                background: 'var(--color-surface-page)', border: '1px solid var(--color-hairline)',
                borderRadius: 8, padding: '8px 16px', textAlign: 'center', minWidth: 96,
              }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: (s.value > 0 && s.color !== 'var(--color-success)') ? s.color : 'var(--color-ink)' }}>{s.value}</div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase' }}>{s.label}</div>
              </div>
            ))}
          </div>
          {recon.rows.filter(r => r.status !== 'SYNCED').slice(0, 8).map(r => (
            <div key={r.employeeId} style={{
              fontSize: 12, color: 'var(--color-ink)', padding: '6px 10px', borderRadius: 6,
              background: 'var(--color-warning-light)', marginBottom: 6,
            }}>
              <strong>{r.employeeId}</strong> — {r.status}: {(r.issues || []).join('; ')}
            </div>
          ))}
          {!recon.canProceed && (
            <p style={{ fontSize: 12, color: 'var(--color-danger-text)', margin: '4px 0 0' }}>
              {recon.summary.missing > 0
                ? `${recon.summary.missing} active employee(s) have no attendance in this run — re-sync (or upload an Excel sheet) covering everyone before continuing.`
                : 'The synced attendance references employees with no active master record — remove those rows or restore the employees before continuing.'}
            </p>
          )}
        </Card>
      )}

      {/* HRMS correction-request modal */}
      {hrmsFbOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20
        }}>
          <div style={{
            background: 'var(--color-surface)', borderRadius: 16, padding: 28,
            width: '100%', maxWidth: 500, boxShadow: '0 25px 60px rgba(0,0,0,0.25)'
          }}>
            <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 800, color: 'var(--color-ink)' }}>
              Send Correction Request to HRMS
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
              The email includes HR's rejection reason. Add an optional note for the HRMS team.
            </p>
            <div style={{
              background: 'var(--color-surface-page)', border: '1px solid var(--color-hairline)',
              borderRadius: 8, padding: '10px 14px', marginBottom: 14
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase' }}>
                HR reason (auto-included)
              </div>
              <div style={{ fontSize: 13, color: 'var(--color-ink)', marginTop: 4 }}>{rejectionReason || '—'}</div>
            </div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 4 }}>
              HRMS team email
            </label>
            <input
              type="email"
              value={hrmsEmail}
              onChange={e => setHrmsEmail(e.target.value)}
              placeholder="hrms-support@oryfolks.com"
              style={{
                width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-hairline)',
                borderRadius: 8, padding: '9px 12px', fontSize: 13, color: 'var(--color-ink)',
                marginBottom: 12, outline: 'none'
              }}
            />
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 4 }}>
              Additional note (optional)
            </label>
            <NoteField
              value={hrmsNote}
              onChange={setHrmsNote}
              aria-label="Additional note for the HRMS team"
              placeholder="e.g. Please re-verify LOP categorisation for the 21 Aug–20 Sep cycle."
              style={{
                width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-hairline)',
                borderRadius: 8, padding: '9px 12px', fontSize: 13, color: 'var(--color-ink)',
                resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6, outline: 'none'
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                onClick={() => setHrmsFbOpen(false)}
                disabled={sendingFb}
                style={{
                  background: 'var(--color-surface-sunken)', border: 'none', borderRadius: 8,
                  padding: '9px 20px', cursor: sendingFb ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: 13
                }}
              >
                Cancel
              </button>
              <button
                onClick={sendHrmsFeedback}
                disabled={!hrmsEmail.trim() || sendingFb}
                style={{
                  background: !hrmsEmail.trim() ? 'var(--color-hairline)' : 'var(--color-brand-amber)',
                  color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px',
                  cursor: hrmsEmail.trim() && !sendingFb ? 'pointer' : 'not-allowed', fontWeight: 700, fontSize: 13
                }}
              >
                {sendingFb ? 'Sending…' : 'Send to HRMS'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

function Field({ label, value, highlight }) {
  return (
    <div style={{
      padding: '12px 16px', background: 'var(--color-surface-page)',
      borderRadius: 8, border: '1px solid var(--color-hairline)',
    }}>
      <p style={{
        margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-ink-muted)',
        textTransform: 'uppercase', letterSpacing: '0.06em',
      }}>
        {label}
      </p>
      <p style={{
        margin: '4px 0 0', fontSize: 17, fontWeight: 800,
        color: highlight ? 'var(--color-primary-hover)' : 'var(--color-ink)',
      }}>
        {value}
      </p>
    </div>
  );
}

function InfoItem({ label, value, highlight }) {
  return (
    <div>
      <p style={{
        margin: 0, fontSize: 11, color: 'var(--color-ink-muted)',
        fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
      }}>
        {label}
      </p>
      <p style={{ margin: '2px 0 0', fontSize: 14, fontWeight: 700, color: highlight ? 'var(--color-primary-hover)' : 'var(--color-ink)' }}>
        {value}
      </p>
    </div>
  );
}

function StatPill({ label, value, color }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 22, fontWeight: 800, color }}>{value}</p>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-ink-muted)' }}>{label}</p>
    </div>
  );
}

/**
 * HRMS API connection — relocated from Settings → Integrations so the API-key
 * config lives in the same place as the sync it drives. Backs GET/PUT
 * /api/attendance/config and POST /api/attendance/test-connection (hrms_config
 * table; the same config the real HrmsApiAttendanceProvider reads). The admin
 * switches between this and the Excel Fallback tab based on key availability.
 */
function HrmsConnection({ disabled }) {
  const [cfg, setCfg] = useState({ apiKeyMasked: null, connectionStatus: 'UNCONFIGURED', lastSyncAt: null, apiBaseUrl: '' });
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);   // { ok, text }

  useEffect(() => {
    api.get('/attendance/config')
      .then(r => { const d = r.data || {}; setCfg(d); setApiBaseUrl(d.apiBaseUrl || ''); })
      .catch(() => { /* keep defaults */ });
  }, []);

  const test = async () => {
    if (!apiBaseUrl.trim() || !apiKey.trim()) { toast.error('Enter both the API base URL and key to test.'); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await api.post('/attendance/test-connection', { apiBaseUrl: apiBaseUrl.trim(), apiKey: apiKey.trim() });
      const ok = !!r.data?.success;
      setMsg({ ok, text: r.data?.message || (ok ? 'Connected.' : 'Connection failed.') });
      (ok ? toast.success : toast.error)(r.data?.message || (ok ? 'HRMS reachable' : 'HRMS unreachable'));
    } catch (e) {
      const t = e?.response?.data?.message || e.message; setMsg({ ok: false, text: t }); toast.error(t);
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!apiBaseUrl.trim() || !apiKey.trim()) { toast.error('Both the API base URL and key are required to save.'); return; }
    setBusy(true);
    try {
      const r = await api.put('/attendance/config', { apiBaseUrl: apiBaseUrl.trim(), apiKey: apiKey.trim(), syncEnabled: true });
      if (r.data?.success) {
        toast.success('HRMS connection saved.');
        setApiKey('');
        const f = await api.get('/attendance/config'); setCfg(f.data || cfg);
      } else { toast.error(r.data?.message || 'Failed to save HRMS connection.'); }
    } catch (e) { toast.error(e?.response?.data?.message || e.message); }
    finally { setBusy(false); }
  };

  const inp = { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--color-hairline)', fontSize: 13, background: '#fff', color: 'var(--color-ink)', boxSizing: 'border-box', marginTop: 4 };
  const btn = (b) => ({ padding: '9px 18px', borderRadius: 8, border: '1px solid var(--color-primary-hover)', background: 'var(--color-primary-light)', color: 'var(--color-primary-hover)', fontWeight: 600, fontSize: 13, cursor: b ? 'wait' : 'pointer', opacity: b ? 0.6 : 1 });
  const connected = cfg.connectionStatus === 'CONNECTED' || cfg.connectionStatus === 'ACTIVE';

  return (
    <div style={{ border: '1px solid var(--color-hairline)', borderRadius: 10, padding: '16px 18px', marginBottom: 20, background: 'var(--color-surface-page)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-ink)' }}>HRMS API Connection</span>
        <span style={{
          marginLeft: 'auto', fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 999,
          background: connected ? 'var(--color-success-light)' : 'var(--color-warning-light)',
          color: connected ? 'var(--color-success-text)' : 'var(--color-warning-text)',
        }}>{cfg.connectionStatus || 'UNCONFIGURED'}</span>
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--color-ink-muted)', margin: '0 0 12px' }}>
        Set the HRMS API key here, test it, and save — then “Sync Now” pulls attendance via the API.
        No API key? Switch to the <strong>Excel Fallback</strong> tab.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
        <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase' }}>API Base URL
          <input style={inp} value={apiBaseUrl} onChange={e => setApiBaseUrl(e.target.value)} placeholder="https://hrms.oryfolks.com/api" disabled={disabled} />
        </label>
        <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase' }}>
          API Key {cfg.apiKeyMasked ? `(saved: ${cfg.apiKeyMasked})` : ''}
          <input style={inp} type="password" value={apiKey} onChange={e => setApiKey(e.target.value)}
            placeholder={cfg.apiKeyMasked ? 'Enter a new key to replace' : 'X-API-Key from HRMS'} disabled={disabled} />
        </label>
      </div>
      {!disabled && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={test} disabled={busy} style={btn(busy)}>Test Connection</button>
          <button onClick={save} disabled={busy} style={btn(busy)}>Save Connection</button>
          {msg && <span style={{ fontSize: 12.5, fontWeight: 600, color: msg.ok ? 'var(--color-success-text)' : 'var(--color-danger-text)' }}>{msg.ok ? '✓ ' : '✕ '}{msg.text}</span>}
          {cfg.lastSyncAt && <span style={{ fontSize: 12, color: 'var(--color-ink-muted)' }}>Last sync: {formatDateTime(cfg.lastSyncAt)}</span>}
        </div>
      )}
    </div>
  );
}