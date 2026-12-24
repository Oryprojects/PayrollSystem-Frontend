import NoteField from '../../components/common/NoteField';
import { wrapText } from '../../utils/textLimits';
import { useState, useEffect, useCallback, useRef, Fragment } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import api from '../../services/api';
import { getEmployeeId } from '../../services/signIn';
import { formatINR } from '../../utils/formatINR';
import { formatDateTimeIST } from '../../utils/dateTime';
import { adjustableReportIds, NOT_ADJUSTABLE_HINT } from './payAdjustRules';
import CompensationCheck from './CompensationCheck';
import PaidLeaveNotice from '../../components/PaidLeaveNotice';
import { leaveLine } from '../../utils/paidLeave';
import { reopenedBecause, rowsOf } from './approvalHistory';
import { adjustmentTypeLabel } from '../../utils/compensation';

const fmt = formatINR;
// Register serializes BigDecimals as STRINGS — coerce with Number() before formatting.
const money = (v) => formatINR(v, { paise: true });
// IST with the zone written out; never the device's own zone (HR-APR-001).
const fmtWhen = (iso) => formatDateTimeIST(iso) || null;

/** Is the signed-in manager's own pay among the people of this approval? */
function holdsMe(approval) {
  const me = (getEmployeeId() || '').toLowerCase();
  return Boolean(me) && (approval?.employeeIds || []).some((id) => (id || '').toLowerCase() === me);
}

function totalsOf(rows) {
  return rows.reduce((acc, r) => ({
    headcount:  acc.headcount + 1,
    gross:      acc.gross + (Number(r.grossEarnings) || 0),
    deductions: acc.deductions + (Number(r.totalDeductions) || 0),
    net:        acc.net + (Number(r.netPay) || 0),
    lopDays:    acc.lopDays + (Number(r.lopDays) || 0),
  }), { headcount: 0, gross: 0, deductions: 0, net: 0, lopDays: 0 });
}

/**
 * Payroll Approvals (FSM: MANAGER_REVIEW → APPROVED). Owner rule (2026-11-30, restated 2026-12-08): the Reporting Manager alone
 * reviews and approves or rejects the salary calculation of the people who report to them, whatever department anyone sits in. So
 * each run shows one approval per Reporting Manager, and this page shows the caller's own: their reports' figures, and Approve or
 * Reject on all of them together. It is a manager's page alone: an Admin approves nobody's pay (owner, 2026-12-14).
 * A caller with a manager above them does not approve their own pay; they check it, read-only, below their approval. A caller
 * with no manager above them approves their own pay too, with their team's (owner, 2026-12-14); they may remove a payment from it, as for a report.
 */
export default function ManagerApprovals() {
  const [runs, setRuns]             = useState([]);   // runs in MANAGER_REVIEW
  const [allRuns, setAllRuns]       = useState([]);   // every run — the history below the queue
  const [loading, setLoading]       = useState(true);
  // Direct reports the caller may adjust: their own row is never in this set. removeAdjustment enforces canAdjustPayOf
  // server-side, so the UI must know it to avoid offering Remove on a line that will just 403 (found 2026-09-08).
  const [myReportIds, setMyReportIds] = useState(new Set());
  const [error, setError]           = useState(null);
  // The caller's own approval decisions, from the payroll approvals endpoint.
  const [decisions, setDecisions]   = useState([]);
  const compensationPath = '/manager/compensation';

  // FSM status → what the reader should see (never raw enums).
  const RUN_STATUS_LABEL = {
    DRAFT: ['Being prepared', '#64748b'], ATTENDANCE_REVIEW: ['HR reviewing attendance', '#6C5CE7'],
    ATTENDANCE_LOCKED: ['Attendance locked', '#b45309'], PROCESSING: ['Calculating', '#1b6fc2'],
    COMPUTED: ['Calculated — being verified', '#1b6fc2'], MANAGER_REVIEW: ['With the Reporting Managers', '#6C5CE7'],
    APPROVED: ['Approved', '#0fa47f'], PAYMENT_INITIATED: ['Payment in progress', '#0fa47f'],
    PAID: ['Paid', '#0fa47f'],
  };

  // ── Who reports to the caller ───────────────────────────────────────────────
  // `ofps_employee_id` is the caller's own business key; it only keeps their own row out of the adjustable set.
  useEffect(() => {
    const empId = getEmployeeId();
    api.get('/manager/team')
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (r.data?.data || []);
        setMyReportIds(adjustableReportIds(list, empId));
      })
      .catch(() => {});
  }, []);

  // ── Load runs awaiting review ────────────────────────────────────────────────
  const loadRuns = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const r = await api.get('/v1/payroll/runs');
      const all = r.data?.data || r.data || [];
      // Keep the FULL list too: after approving, the run leaves this queue and must still be visible somewhere — the history
      // below (QA bug RUN-012: "approved run not displayed in Payroll History").
      setAllRuns((Array.isArray(all) ? all : [])
        .slice()
        .sort((a, b) => String(b.cycleStart || '').localeCompare(String(a.cycleStart || ''))));
      const inReview = (Array.isArray(all) ? all : [])
        .filter(run => run.status === 'MANAGER_REVIEW');

      // Each run with its approvals and the register rows the caller may see (the server limits a manager to their reports)
      const detailed = await Promise.all(inReview.map(async (run) => {
        const [appR, regR] = await Promise.allSettled([
          api.get(`/v1/payroll/runs/${run.id}/approvals`),
          api.get(`/v1/payroll/runs/${run.id}/payroll-register`),
        ]);
        const approvals = appR.status === 'fulfilled' ? (appR.value.data.data || null) : null;
        const register  = regR.status === 'fulfilled' ? (regR.value.data.data || []) : [];
        return { ...run, approvals, register };
      }));

      setRuns(detailed);
    } catch {
      setError('Failed to load payroll runs awaiting review.');
      setRuns([]);
    } finally {
      setLoading(false);
    }

    // Decision trail is independent of the pending queue — a failure here must not blank out the approvals still to action.
    // Only the caller's own decisions: an Admin would otherwise get every manager's.
    try {
      const h = await api.get('/v1/payroll/approvals/history', { params: { limit: 100, mine: true } });
      setDecisions(h.data?.data || []);
    } catch {
      setDecisions([]);
    }
  }, []);

  useEffect(() => { loadRuns(); }, [loadRuns]);

  // Auto-refresh (QA bug APR-001): runs reach MANAGER_REVIEW from actions on another screen, so this queue must keep itself
  // current — refetch when the window regains focus and every 30 s while the tab is visible.
  useEffect(() => {
    const onFocus = () => loadRuns(true);
    window.addEventListener('focus', onFocus);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadRuns(true);
    }, 30000);
    return () => { window.removeEventListener('focus', onFocus); clearInterval(timer); };
  }, [loadRuns]);

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-ink)' }}>
            Payroll Approvals
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-ink-muted)' }}>
            Review and approve the <strong>computed payroll</strong> of the people who report to you, in whatever department they are.
          </p>
        </div>
        <button
          // `onClick={loadRuns}` passed the click SyntheticEvent straight through as loadRuns' `silent` parameter — a truthy object,
          // so a manual click never showed the loading state and looked like it did nothing (found 2026-09-07).
          onClick={() => loadRuns()}
          style={{
            background: 'transparent', color: 'var(--color-ink-muted)',
            border: '1px solid var(--color-hairline)', borderRadius: 10,
            padding: '10px 20px', fontWeight: 500, fontSize: 13, cursor: 'pointer',
          }}
        >
          ⟳ Refresh
        </button>
      </div>

      {error && (
        <div style={{
          padding: '12px 16px', background: 'var(--color-danger-light)', border: '1px solid #fca5a5',
          borderRadius: 8, fontSize: 13, color: 'var(--color-danger)', marginBottom: 16,
        }}>
          ✕ {error}
        </div>
      )}

      {loading ? (
        <div style={{
          background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
          padding: '60px 24px', textAlign: 'center', color: 'var(--color-ink-muted)', fontSize: 14,
        }}>
          Loading pending approvals…
        </div>
      ) : runs.length === 0 ? (
        <div style={{
          background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
          padding: '60px 24px', textAlign: 'center',
        }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--color-ink)' }}>All caught up!</div>
          <div style={{ fontSize: 14, color: 'var(--color-ink-muted)', marginTop: 4 }}>
            No payroll runs are waiting for your approval.
          </div>
        </div>
      ) : (
        runs.map(run => (
          <RunApprovalCard
            key={run.id}
            run={run}
            myReportIds={myReportIds}
            decisions={decisions}
            onChanged={loadRuns}
            compensationPath={compensationPath}
          />
        ))
      )}

      {/* ── Payroll Run History — where an approved run lands (QA RUN-012) ──── */}
      {!loading && allRuns.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-ink)', margin: '0 0 4px' }}>
            Payroll Run History
          </h2>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 12px' }}>
            Every payroll cycle and where it stands — a run moves on once every Reporting Manager has approved.
          </p>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                        borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--color-surface-page)', borderBottom: '1px solid var(--color-hairline)' }}>
                  {['Period', 'Status', 'Cycle', 'Pay date'].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700,
                                         color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allRuns.map(r => {
                  // A run stays in MANAGER_REVIEW while an approval is rejected, so say so on the caller's own rejection
                  // rather than "With the Reporting Managers" (QA RUN-016).
                  const inReview = runs.find(x => x.id === r.id);
                  const mine = (inReview?.approvals?.approvals || []).filter(a => a.mine);
                  const rejected = mine.filter(a => a.status === 'REJECTED');
                  const waiting = mine.some(a => a.status === 'PENDING');
                  const [baseLabel, baseColor] = RUN_STATUS_LABEL[r.status] || [r.status, '#64748b'];
                  const [label, color] = rejected.length > 0 ? ['You rejected it — HR is fixing it', '#dc2626']
                    : waiting ? ['Waiting for your approval', '#6C5CE7']
                    : [baseLabel, baseColor];
                  return (
                    <tr key={r.id} style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--color-ink)' }}>{r.periodLabel || (r.month && r.year ? `${String(r.month).toUpperCase().slice(0, 3)} ${r.year}` : '—')}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          title={rejected.map(d => d.rejectionReason || '').filter(Boolean).join(' · ') || undefined}
                          style={{ padding: '2px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                                   background: `${color}1a`, color }}
                        >{label}</span>
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{r.cycleStart} → {r.cycleEnd}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{r.payDate || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Approval History — the caller's OWN decisions ──────────────────────── */}
      {!loading && decisions.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-ink)', margin: '0 0 4px' }}>
            Approval History
          </h2>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 12px' }}>
            The approval decisions you made, newest first.
          </p>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                        borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--color-surface-page)', borderBottom: '1px solid var(--color-hairline)' }}>
                  {['Period', 'Whose pay', 'Decision', 'Decided by', 'When'].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700,
                                         color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {decisions.map((d, i) => {
                  const rejected = d.decision === 'Rejected';
                  // a Reset is an approval put back to waiting: after a rejection was fixed, or because a figure changed
                  const reopened = d.decision === 'Reset';
                  const color = rejected ? 'var(--color-danger)' : reopened ? 'var(--color-warning-text)' : 'var(--color-success)';
                  return (
                    <tr key={`${d.runId}-${d.department}-${i}`} style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--color-ink)' }}>{d.period}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink)' }}>{d.department || '—'}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          title={(rejected || reopened) && d.reason ? d.reason : undefined}
                          style={{ padding: '2px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                                   background: `${color}1a`, color }}
                        >{reopened ? 'Reopened' : d.decision}</span>
                        {(rejected || reopened) && d.reason && (
                          <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--color-ink-muted)', maxWidth: 260, ...wrapText }}>
                            {d.reason}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{d.decidedBy || '—'}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{fmtWhen(d.decidedAt) || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const pillBtn = (busy, kind) => ({
  background: kind === 'approve' ? (busy ? 'var(--color-hairline)' : 'var(--color-success)') : 'var(--color-surface)',
  color: kind === 'approve' ? '#fff' : 'var(--color-danger)',
  border: kind === 'approve' ? 'none' : '1px solid #fca5a5',
  borderRadius: 8, padding: '8px 16px', fontWeight: 700, fontSize: 13,
  cursor: busy ? 'not-allowed' : 'pointer',
});

// ── Per-run approval card ─────────────────────────────────────────────────────
// The rows marked `mine` are the approvals the caller decides: for a manager, the one of their own reports; for an Admin, that
// and the people with no reporting manager login. Another Reporting Manager's approval is not shown to a manager at all, and an
// Admin sees it on the run but cannot act on it (the server refuses either way).
function RunApprovalCard({ run, myReportIds, decisions, onChanged, compensationPath }) {
  const [acting, setActing]       = useState(null);   // the key being decided
  const [decision, setDecision]   = useState(null);   // { approval, action: 'approve' | 'reject' } while the box is open
  const [note, setNote]           = useState('');
  const [error, setError]         = useState(null);

  const approvals = run.approvals?.approvals || [];
  const mine = approvals.filter(a => a.mine);
  const pending = mine.filter(a => a.status === 'PENDING');
  const busy = acting !== null;
  const nameOf = (a) => (mine.length > 1 ? a.approverName : holdsMe(a) ? 'your reports and yourself' : 'your reports');

  const decide = async () => {
    if (!decision) return;
    const { approval, action } = decision;
    const text = note.trim();
    if (action === 'reject' && !text) return;
    setDecision(null);
    setNote('');
    setActing(approval.departmentName);
    setError(null);
    try {
      if (action === 'approve') {
        await api.post(`/v1/payroll/runs/${run.id}/approvals/approve`, {
          teamKey: approval.departmentName,
          remarks: text || undefined,   // optional note, recorded in approval history
        });
        toast.success(`You approved the pay of ${nameOf(approval)} for ${run.periodLabel}.`);
      } else {
        await api.post(`/v1/payroll/runs/${run.id}/approvals/reject`, {
          teamKey: approval.departmentName,
          rejectionReason: text,
        });
        toast.success(`Rejected — HR will see your reason and fix it, then it comes back to you.`);
      }
      onChanged();
    } catch (e) {
      const msg = e.response?.data?.message || (action === 'approve' ? 'Approval failed.' : 'Rejection failed.');
      setError(msg);
      toast.error(msg);
      // 409: the run or this approval has moved since this page was loaded (decided in another tab, by an Admin, or taken back by
      // HR). The sentence says so; load what it is now so the buttons that no longer apply go, instead of waiting for the 30 s refresh.
      if (e.response?.status === 409) onChanged();
    } finally {
      setActing(null);
    }
  };

  return (
    <div style={{
      background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
      padding: 24, marginBottom: 20,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                    flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--color-ink)' }}>
              {run.periodLabel}
            </h2>
            <span style={{
              background: pending.length ? 'var(--color-warning-light)' : 'var(--color-success-light)',
              color: pending.length ? 'var(--color-warning-text)' : 'var(--color-success)',
              border: `1px solid ${pending.length ? '#fde68a' : '#86efac'}`,
              borderRadius: 999, padding: '2px 12px', fontSize: 11, fontWeight: 700,
            }}>
              {pending.length ? 'Waiting for your approval'
                : mine.some(a => a.status === 'REJECTED') ? 'You rejected it — HR is fixing it'
                : mine.length ? 'You have approved' : 'Nobody who reports to you is in this run'}
            </span>
          </div>
          {run.cycleStart && run.cycleEnd && (
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--color-ink-muted)' }}>
              Cycle: {run.cycleStart} → {run.cycleEnd}
              {run.payDate ? <> · Pay date: {run.payDate}</> : null}
            </div>
          )}
        </div>
      </div>

      {/* What HR approved for this pay month against what the run holds: read-only, so the manager can see the right amounts went in */}
      {mine.length > 0 && <CompensationCheck runId={run.id} />}

      {mine.map(a => (
        <TeamApproval
          key={a.departmentName}
          approval={a}
          title={mine.length > 1 ? a.approverName : !holdsMe(a) ? 'Your reports'
            : (a.employeeIds || []).length > 1 ? 'Your reports and you' : 'Your pay, for your approval'}
          run={run}
          decisions={decisions}
          busy={busy}
          acting={acting === a.departmentName}
          onDecide={(action) => { setDecision({ approval: a, action }); setNote(''); }}
          myReportIds={myReportIds}
          onChanged={onChanged}
          compensationPath={compensationPath}
        />
      ))}

      {/* The caller's own pay: on their own Reporting Manager's approval, never on theirs. Read-only. */}
      <MyPayPanel runId={run.id} />

      {error && (
        <div style={{
          marginTop: 14, padding: '10px 14px', background: 'var(--color-danger-light)',
          border: '1px solid #fca5a5', borderRadius: 8, fontSize: 13, color: 'var(--color-danger)',
        }}>
          ✕ {error}
        </div>
      )}

      {/* Decision box — reason required to reject, optional to approve */}
      {decision && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: 20,
        }}>
          <div role="dialog" aria-label={decision.action === 'approve' ? 'Approve pay' : 'Reject pay'} style={{
            background: 'var(--color-surface)', borderRadius: 16, padding: 28,
            width: '100%', maxWidth: 480,
            boxShadow: '0 25px 60px rgba(0,0,0,0.18)',
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 700, color: 'var(--color-ink)' }}>
              {decision.action === 'approve' ? 'Approve' : 'Reject'} the pay of {nameOf(decision.approval)}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--color-ink-muted)' }}>
              {decision.action === 'approve' ? (
                <>
                  Approving the pay of <strong>{(decision.approval.employeeIds || []).length}</strong> people for{' '}
                  <strong>{run.periodLabel}</strong>. A note is optional — it is recorded against your name in the approval history
                  either way.
                </>
              ) : (
                <>
                  Rejecting holds the run for <strong>{run.periodLabel}</strong> until HR fixes it; then it comes back to you to approve.
                  {' '}A reason is required and is recorded in the approval history.
                </>
              )}
            </p>
            <NoteField
              value={note}
              onChange={setNote}
              rows={4}
              autoFocus
              placeholder={decision.action === 'approve'
                ? 'Optional — e.g. checked LOP against the HRMS export before approving.'
                : 'e.g. Net pay for two people looks wrong — LOP days were not corrected...'}
              style={{
                width: '100%', boxSizing: 'border-box',
                border: '1px solid var(--color-hairline)', borderRadius: 10,
                padding: '10px 14px', fontSize: 13, color: 'var(--color-ink)',
                resize: 'vertical', outline: 'none', fontFamily: 'inherit',
                lineHeight: 1.6,
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                onClick={() => { setDecision(null); setNote(''); }}
                disabled={busy}
                style={{
                  background: 'var(--color-surface-sunken)', border: 'none', borderRadius: 8,
                  padding: '9px 20px', cursor: 'pointer', fontWeight: 600, fontSize: 13,
                }}
              >
                Cancel
              </button>
              {(() => {
                const blocked = decision.action === 'reject' && !note.trim();
                return (
                  <button
                    onClick={decide}
                    disabled={blocked || busy}
                    style={{
                      background: blocked ? 'var(--color-hairline)'
                        : decision.action === 'approve' ? 'var(--color-success)' : 'var(--color-danger)',
                      color: '#fff', border: 'none', borderRadius: 8,
                      padding: '9px 20px', cursor: blocked ? 'not-allowed' : 'pointer',
                      fontWeight: 700, fontSize: 13,
                    }}
                  >
                    {busy ? 'Sending…' : decision.action === 'approve' ? 'Confirm Approval' : 'Reject & Send Back'}
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// The three parts of a review, in the order they are done: the request, the calculations, the decision.
function ReviewStep({ n, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 10px' }}>
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--color-primary)', color: '#fff',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 }}>{n}</span>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: 'var(--color-ink)' }}>{children}</h3>
    </div>
  );
}

// ── One approval: the people who report to one Reporting Manager ─────────────
function TeamApproval({ approval, title, run, decisions, busy, acting, onDecide, myReportIds, onChanged, compensationPath }) {
  // what is waiting for a decision is laid open to be reviewed; what has been decided is folded away
  const pending = approval.status === 'PENDING';
  const [open, setOpen] = useState(pending);
  // a manager who approves their own pay may remove a payment from it, as for a report
  const own = holdsMe(approval);
  const me = (getEmployeeId() || '').toLowerCase();
  const changeable = own ? new Set([...myReportIds, ...approval.employeeIds.filter((id) => id.toLowerCase() === me)]) : myReportIds;
  const rows = rowsOf(approval, run.register);
  const leaveAsLop = rows.filter(r => r.leaveNote).map(r => leaveLine(r.employeeName, r.employeeId, r.leaveNote));
  const t = totalsOf(rows);
  const departments = approval.departments || [];
  const because = approval.status === 'PENDING' ? reopenedBecause(decisions, run.id, approval.approverName) : null;

  return (
    <section data-testid="team-approval" aria-label={title}
      style={{ border: '1px solid var(--color-hairline)', borderRadius: 12, padding: 16, marginTop: 14 }}>
      {pending && <ReviewStep n={1}>Approval request</ReviewStep>}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--color-ink)' }}>{title}</div>
          <div style={{ fontSize: 12.5, color: 'var(--color-ink-muted)', marginTop: 2, ...wrapText }}>
            {(approval.employeeIds || []).length} {(approval.employeeIds || []).length === 1 ? 'person' : 'people'}
            {departments.length > 0 && <> · {departments.join(', ')}</>}
            {holdsMe(approval) && ' · your own pay included: you have no manager above you'}
            {departments.length > 1 && !holdsMe(approval) && ' — you approve everyone who reports to you, whatever their department'}
          </div>
        </div>
        {pending ? (
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-warning-text)' }}>Waiting for your decision</span>
        ) : approval.status === 'APPROVED' ? (
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-success)' }}>
            ✓ You approved{fmtWhen(approval.approvedAt) ? ` — ${fmtWhen(approval.approvedAt)}` : ''}
          </span>
        ) : (
          <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, maxWidth: 320 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-danger)' }}>❌ Rejected — HR is fixing it</span>
            {approval.rejectionReason && (
              <span style={{ fontSize: 11.5, color: 'var(--color-ink-muted)', textAlign: 'right', fontStyle: 'italic', ...wrapText }}>
                "{approval.rejectionReason}"{fmtWhen(approval.rejectedAt) && ` — ${fmtWhen(approval.rejectedAt)}`}
              </span>
            )}
          </div>
        )}
      </div>

      {because && (
        <div data-testid="reopened-note" style={{ ...wrapText, marginTop: 8, fontSize: 12, fontWeight: 600, color: 'var(--color-warning-text)' }}>
          Reopened. {because} Please check it and approve again.
        </div>
      )}

      {rows.length > 0 && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '14px 0 10px' }}>
          {[
            { label: 'Headcount',      value: t.headcount },
            { label: 'Computed Gross', value: fmt(t.gross) },
            { label: 'Deductions',     value: fmt(t.deductions) },
            { label: 'Net Pay',        value: fmt(t.net), highlight: true },
            { label: 'Total LOP Days', value: t.lopDays, warn: t.lopDays > 0 },
          ].map(c => (
            <div key={c.label} style={{
              background: c.highlight ? 'var(--color-success-light)' : '#f8fafc',
              border: `1px solid ${c.highlight ? '#86efac' : 'var(--color-hairline)'}`,
              borderRadius: 10, padding: '10px 16px', minWidth: 110,
            }}>
              <div style={{ fontSize: 16, fontWeight: 800,
                            color: c.highlight ? 'var(--color-success)' : c.warn ? 'var(--color-danger)' : 'var(--color-ink)' }}>
                {c.value}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-ink-muted)', fontWeight: 600, textTransform: 'uppercase', marginTop: 2 }}>
                {c.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {approval.status === 'PENDING' && rows.length > 0 && (
        <PaidLeaveNotice lines={leaveAsLop} style={{ marginTop: 4 }}>
          {leaveAsLop.length > 0
            ? 'So the pay of the people below is lower. Approve if these days really were leave.'
            : 'None of your reports had a leave counted as LOP under this rule in this run.'}{' '}
          Reject, saying what is wrong, if a day was not a leave or an intern or probation employee is shown with paid leave.
        </PaidLeaveNotice>
      )}

      {pending && (
        <div style={{ borderTop: '1px solid var(--color-hairline)', marginTop: 16, paddingTop: 12 }}>
          <ReviewStep n={2}>Salary calculations by department</ReviewStep>
        </div>
      )}

      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer',
                 color: 'var(--color-primary)', fontWeight: 700, fontSize: 13 }}
      >
        {open ? '▾ Hide each person\'s calculation' : '▸ Show each person\'s calculation'}
      </button>
      {open && (
        <div style={{ marginTop: 8, border: '1px solid var(--color-hairline)', borderRadius: 10, background: 'var(--color-surface-page)' }}>
          <DeptEmployeeTable
            rows={rows}
            runId={run.id}
            inReview={run.status === 'MANAGER_REVIEW'}
            myReportIds={changeable}
            onChanged={onChanged}
            compensationPath={compensationPath}
            byDepartment
          />
        </div>
      )}

      {pending && (
        <div style={{ borderTop: '1px solid var(--color-hairline)', marginTop: 16, paddingTop: 12 }}>
          <ReviewStep n={3}>Your decision</ReviewStep>
          <div data-testid="decision" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap',
            gap: 12, padding: '12px 16px', border: '1px solid var(--color-hairline)', borderRadius: 10, background: '#f8fafc' }}>
            <div style={{ fontSize: 13, color: 'var(--color-ink)', ...wrapText }}>
              {rows.length > 0 && <>Net pay <strong>{fmt(t.net)}</strong> for {t.headcount} {t.headcount === 1 ? 'person' : 'people'}. </>}
              Your decision covers everyone above, in every department, together.
            </div>
            <div style={{ display: 'inline-flex', gap: 8 }}>
              <button onClick={() => onDecide('reject')} disabled={busy} style={pillBtn(busy, 'reject')}>Reject</button>
              <button onClick={() => onDecide('approve')} disabled={busy} style={pillBtn(busy, 'approve')}>
                {acting ? '…' : 'Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ── The caller's own pay in a run, read-only ───────────────────────────────────
// A manager can check their own calculation here. It is approved by their own Reporting Manager, or by themselves when they
// have no manager above them (owner, 2026-12-14). Only the status of that approval and who decides it are shown.
export function MyPayPanel({ runId }) {
  const [mine, setMine] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let gone = false;
    api.get(`/v1/payroll/runs/${runId}/my-pay`)
      .then(r => { if (!gone) setMine(r.data?.data || null); })
      .catch(() => { if (!gone) setMine(null); });
    return () => { gone = true; };
  }, [runId]);

  const row = mine?.row;
  if (!row) return null;
  const a = mine.approval;
  const status = !a ? 'Not yet with a Reporting Manager'
    : a.byYou ? (a.status === 'APPROVED' ? 'Approved by you' : a.status === 'REJECTED' ? 'You sent it back to HR to fix' : 'Waiting for your approval')
    : !a.approverEmail ? 'No manager is set as your Reporting Manager'
    : a.status === 'APPROVED' ? `Approved by ${a.approver}`
    : a.status === 'REJECTED' ? `${a.approver} sent it back to HR to fix`
    : `Waiting for ${a.approver}'s approval`;

  return (
    <section data-testid="my-pay" aria-label="Your own pay"
      style={{ border: '1px dashed var(--color-hairline)', borderRadius: 12, padding: 16, marginTop: 14, background: '#fbfcfe' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--color-ink)' }}>Your own pay in this run</div>
          <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 2 }}>
            {a?.byYou
              ? 'You have no manager above you, so you approve this yourself, with your team\'s pay. To remove a payment from it, use your own line in your approval.'
              : 'For you to check. You do not approve your own pay: your Reporting Manager does.'}
          </div>
        </div>
        <span data-testid="my-pay-status" style={{ fontSize: 12.5, fontWeight: 700,
          color: a?.status === 'APPROVED' ? 'var(--color-success)' : a?.status === 'REJECTED' ? 'var(--color-danger)' : 'var(--color-warning-text)' }}>
          {status}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 10, fontSize: 13 }}>
        <span>Gross <strong>{fmt(Number(row.grossEarnings) || 0)}</strong></span>
        <span>Deductions <strong style={{ color: 'var(--color-danger)' }}>{fmt(Number(row.totalDeductions) || 0)}</strong></span>
        <span>Net pay <strong style={{ color: 'var(--color-success)' }}>{fmt(Number(row.netPay) || 0)}</strong></span>
        <span>LOP days <strong>{Number(row.lopDays) || 0}</strong></span>
      </div>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        style={{ marginTop: 8, background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer',
                 color: 'var(--color-primary)', fontWeight: 700, fontSize: 12.5 }}
      >
        {open ? '▾ Hide the breakdown' : '▸ Show the breakdown'}
      </button>
      {open && (
        <div style={{ marginTop: 8, border: '1px solid var(--color-hairline)', borderRadius: 10, background: 'var(--color-surface)' }}>
          {/* read-only: not in review here, so no payment buttons and nothing to remove */}
          <DeptEmployeeTable rows={[row]} runId={runId} inReview={false} myReportIds={new Set()} onChanged={() => {}} />
        </div>
      )}
    </section>
  );
}

/** The rows of each department, departments in name order; the people keep their order within one. */
function departmentGroups(rows) {
  const by = new Map();
  for (const r of rows) {
    const name = r.department || 'No department';
    if (!by.has(name)) by.set(name, []);
    by.get(name).push(r);
  }
  return [...by.keys()].sort((a, b) => a.localeCompare(b)).map((name) => ({ name, rows: by.get(name) }));
}

// ── Per-employee register drill-in ─────────────────────────────────────────────
// Payslip-style money grid. Rows carrying a bonus / performance allowance / arrears > 0 get a green tint, and the specific
// cell is emphasised. Binds earnings/net to grossEarnings / netPay (the adjusted figures), NOT grossSalary.
//
// Nothing is added here. A bonus, performance allowance or arrears reaches a run through Compensation, where it is limited
// per month and per year, approved by HR above a threshold and kept as a request that can be traced; a second way in, beside
// it, skipped all of that (the server refuses a manager who tries). What a run holds can be looked at, and removed if wrong.
export function DeptEmployeeTable({ rows, runId, inReview, myReportIds, onChanged, compensationPath = '/manager/compensation',
  byDepartment = false }) {
  const [openEmp, setOpenEmp] = useState(null);   // employeeId whose payments are shown under their row
  // What this run already holds, so the manager can see where a figure came from and undo a wrong one. Without it a payment
  // was folded into gross, TDS and net with no way back short of reverting the entire run.
  const [existing, setExisting] = useState([]);
  const [removingId, setRemovingId] = useState(null);

  // The table is wider than the card and scrolls sideways, and a row that opens under a line is as wide as the table: its
  // contents ran off the visible edge. The panel is held to the width that is in view, and stays in view while scrolling.
  const scrollRef = useRef(null);
  const [viewWidth, setViewWidth] = useState(0);
  const hasRows = Array.isArray(rows) && rows.length > 0;   // the scroller is only rendered once there are rows
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(() => setViewWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [hasRows]);

  const loadExisting = useCallback(async () => {
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}/adjustments`);
      setExisting(r.data?.data || []);
    } catch {
      setExisting([]);
    }
  }, [runId]);

  useEffect(() => { if (inReview) loadExisting(); }, [inReview, loadExisting]);

  const removeLine = async (adj) => {
    if (!window.confirm(
      `Remove this ${adjustmentTypeLabel(adj.type)} of ${money(adj.amount)} for ${adj.employeeId}?\n\n`
      + 'Their pay is recalculated without it — gross, TDS and net all move back.'
    )) return;
    setRemovingId(adj.id);
    try {
      await api.delete(`/v1/payroll/runs/${runId}/adjustments/${adj.id}`);
      toast.success(`${adjustmentTypeLabel(adj.type)} removed for ${adj.employeeId}.`);
      await loadExisting();
      await onChanged();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to remove the payment.');
    } finally {
      setRemovingId(null);
    }
  };

  // grouped by department the table has to fit beside the sidebar: whole rupees and closer columns
  const pad = byDepartment ? '7px 5px' : '7px 10px';
  const show = byDepartment ? (v) => money(v).replace(/\.00$/, '') : money;
  const th = {
    padding: byDepartment ? '8px 5px' : '8px 10px', textAlign: 'right', fontSize: 10, fontWeight: 700,
    color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em',
    whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-hairline)',
  };
  const td = {
    padding: pad, textAlign: 'right', fontSize: byDepartment ? 11.5 : 12, color: 'var(--color-ink)',
    whiteSpace: 'nowrap', borderBottom: '1px solid #eef1f6',
  };

  // [label, register key, kind]  kind: 'text' = employee cell, 'adj' = adjustment cell
  const cols = [
    ['Emp', 'employeeName', 'text'],
    ['Basic', 'basic'], ['HRA', 'hra'], ['Conv', 'conveyance'], ['Medical', 'medical'],
    ['Special', 'specialAllowance'],
    ['Bonus', 'bonus', 'adj'], [byDepartment ? 'Perf.' : 'Perf. allowance', 'performanceAllowance', 'adj'], ['Arrears', 'arrears', 'adj'],
    ['Gross', 'grossEarnings'],
    ['PF', 'pf'], ['PT', 'professionalTax'], ['ESI', 'esi'], ['TDS', 'tds'], ['LOP', 'lopAmount'],
    [byDepartment ? 'Deduct.' : 'Deductions', 'totalDeductions'], ['Net', 'netPay'],
  ];

  if (!rows || rows.length === 0) {
    return (
      <div style={{ padding: '14px 16px', fontSize: 12, color: 'var(--color-ink-muted)' }}>
        Nobody to show.
      </div>
    );
  }

  // the people of one department together, each department closed by its own total, and everyone's total at the foot
  const groups = byDepartment ? departmentGroups(rows) : [{ name: null, rows }];
  const totalRow = (label, list, testId, strong) => (
    <tr data-testid={testId} style={{ background: strong ? 'var(--color-success-light)' : '#f8fafc' }}>
      {cols.map(([col, key, kind]) => (
        <td key={col} style={{ ...td, textAlign: kind === 'text' ? 'left' : 'right', fontWeight: 800,
          borderTop: strong ? '2px solid var(--color-success)' : '1px solid var(--color-hairline)' }}>
          {kind === 'text' ? label : show(list.reduce((sum, r) => sum + Math.round((Number(r[key]) || 0) * 100), 0) / 100)}
        </td>
      ))}
      {inReview && <td style={td} />}
    </tr>
  );

  return (
    <>
      {inReview && (
        <div data-testid="add-in-compensation" style={{ padding: '10px 16px 2px', fontSize: 11.5, color: 'var(--color-ink-muted)' }}>
          To add a bonus, performance allowance or arrears, use{' '}
          <Link to={compensationPath} style={{ color: 'var(--color-primary)', fontWeight: 700 }}>
            Compensation → Bonus &amp; allowances
          </Link>
          . Once it is approved it joins this run, and you will see it here.
        </div>
      )}
      {/* width 0 + min-width 100%: inside a table cell the wide table would otherwise widen the cell and the outer container would
          scroll instead, leaving this wrapper (and the panel that sticks to it) nothing to scroll. */}
      <div ref={scrollRef} style={{ overflowX: 'auto', padding: '6px 0', width: 0, minWidth: '100%' }}>
        <table style={{ borderCollapse: 'collapse', minWidth: byDepartment ? 940 : 1180, width: '100%' }}>
          <thead>
            <tr>
              {cols.map(([label], i) => (
                <th key={label} style={{ ...th, textAlign: i === 0 ? 'left' : 'right' }}>{label}</th>
              ))}
              {inReview && <th style={{ ...th, textAlign: 'right' }} />}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.name ?? 'all'}>
                {group.name && (
                  <tr data-testid="department-heading">
                    <th colSpan={cols.length + (inReview ? 1 : 0)} scope="colgroup" style={{ textAlign: 'left', padding: '10px 10px 6px',
                      fontSize: 12.5, fontWeight: 800, color: 'var(--color-primary)', background: 'var(--color-primary-light)' }}>
                      {group.name} · {group.rows.length} {group.rows.length === 1 ? 'person' : 'people'}
                    </th>
                  </tr>
                )}
                {group.rows.map((r) => {
              const bonus     = Number(r.bonus) || 0;
              const incentive = Number(r.performanceAllowance) || 0;
              const arrears   = Number(r.arrears) || 0;
              const adjusted  = bonus > 0 || incentive > 0 || arrears > 0;
              const isOpen    = inReview && adjusted && openEmp === r.employeeId;
              const lines     = existing.filter((a) => a.employeeId === r.employeeId);
              return (
                <Fragment key={r.id ?? r.employeeId}>
                  <tr style={{ background: adjusted ? 'var(--color-success-light)' : 'transparent' }}>
                    {cols.map(([label, key, kind]) => {
                      if (kind === 'text') {
                        return (
                          <td key={label} style={{ ...td, textAlign: 'left' }}>
                            <div style={{ fontWeight: 600, color: 'var(--color-ink)' }}>
                              {r.employeeName || r.employeeId}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--color-ink-muted)' }}>
                              {r.employeeId}{r.department && !group.name ? ` · ${r.department}` : ''}
                            </div>
                          </td>
                        );
                      }
                      const val = Number(r[key]) || 0;
                      const hot = kind === 'adj' && val > 0;
                      return (
                        <td key={label} style={{
                          ...td,
                          background: hot ? '#bbf7d0' : undefined,
                          fontWeight: hot ? 800 : (key === 'grossEarnings' || key === 'netPay') ? 700 : 500,
                          color: hot ? 'var(--color-success)'
                            : key === 'netPay' ? 'var(--color-success)'
                            : key === 'totalDeductions' ? 'var(--color-danger)'
                            : 'var(--color-ink)',
                        }}>
                          {show(val)}
                        </td>
                      );
                    })}
                    {inReview && (
                      <td style={{ ...td, textAlign: 'right' }}>
                        {!adjusted ? null : myReportIds.has(r.employeeId) ? (
                          <button
                            onClick={() => setOpenEmp(isOpen ? null : r.employeeId)}
                            aria-expanded={isOpen}
                            style={{
                              background: isOpen ? 'var(--color-surface-sunken)' : 'var(--color-primary-light)',
                              color: isOpen ? 'var(--color-ink-muted)' : 'var(--color-primary)',
                              border: '1px solid var(--color-hairline)', borderRadius: 6,
                              padding: '5px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isOpen ? 'Close' : 'Payments'}
                          </button>
                        ) : (
                          <span title={NOT_ADJUSTABLE_HINT}
                            style={{ fontSize: 11, color: 'var(--color-ink-muted)', whiteSpace: 'nowrap' }}>
                            —
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={cols.length + 1} style={{ padding: '12px 14px', background: '#f8fafc',
                                                              borderBottom: '1px solid #eef1f6' }}>
                        <div data-testid="payments-panel"
                          style={{ position: 'sticky', left: 14, width: viewWidth > 0 ? viewWidth - 28 : undefined }}>
                          {/* The columns above show only the summed totals, so without this a wrong entry was
                              invisible and unreachable once saved. */}
                          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                                        textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                            In this run for {r.employeeName || r.employeeId}
                          </div>
                          {lines.length === 0 && (
                            <div style={{ fontSize: 12, color: 'var(--color-ink-muted)' }}>Nothing to show yet.</div>
                          )}
                          {lines.map((a) => (
                            <div key={a.id} style={{
                              display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                              padding: '6px 10px', marginBottom: 4, borderRadius: 6,
                              background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                            }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-success)' }}>
                                {adjustmentTypeLabel(a.type)}
                              </span>
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-ink)' }}>
                                {money(a.amount)}
                              </span>
                              <span style={{ fontSize: 11.5, color: 'var(--color-ink-muted)', ...wrapText }}>
                                {a.reason}
                              </span>
                              {a.createdBy && (
                                <span style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>
                                  · by {a.createdBy}
                                </span>
                              )}
                              {a.canRemove === false ? (
                                // The server says this one is not the caller's to remove (the arrears a raise HR approved produced),
                                // so no button is offered only to be refused after a confirmation.
                                <span data-testid="not-removable" style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--color-ink-muted)' }}>
                                  From a raise HR approved. Ask HR to change it.
                                </span>
                              ) : (
                                <button
                                  onClick={() => removeLine(a)}
                                  disabled={removingId === a.id}
                                  style={{
                                    marginLeft: 'auto', background: 'transparent', color: 'var(--color-danger)',
                                    border: '1px solid var(--color-danger)', borderRadius: 6,
                                    padding: '3px 10px', fontSize: 11.5, fontWeight: 700,
                                    cursor: removingId === a.id ? 'wait' : 'pointer',
                                  }}
                                >
                                  {removingId === a.id ? 'Removing…' : 'Remove'}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
                {group.name && totalRow(`${group.name} total`, group.rows, 'department-total', false)}
              </Fragment>
            ))}
            {byDepartment && totalRow(`All departments (${rows.length})`, rows, 'grand-total', true)}
          </tbody>
        </table>
      </div>
    </>
  );
}
