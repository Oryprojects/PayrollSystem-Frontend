import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import api from '../../../services/api';
import { StageHeader, ReadOnlyNotice, ErrBox, NoRun, Card } from './wizardUi';
import PayChangeCheck from './PayChangeCheck';
import { primaryBtn } from './wizardStyles';
import { formatDate, formatDateTime } from '../../../utils/dateTime';

const STATUS_ICON = {
  APPROVED: { icon: '✅', bg: 'var(--color-success-light)', border: '#86efac', color: 'var(--color-success)' },
  PENDING:  { icon: '⏳', bg: '#fef9c3', border: '#fde047', color: 'var(--color-warning-text)' },
  REJECTED: { icon: '❌', bg: 'var(--color-danger-light)', border: '#fca5a5', color: 'var(--color-danger)' },
};

const REFRESH_MS = 15000;

/**
 * Stage 5 — Manager Approval (FSM: MANAGER_REVIEW → APPROVED).
 * Read-only progress view for Admin/HR: one approval per Reporting Manager (owner rule 2026-11-30, restated 2026-12-08 — the
 * Reporting Manager alone approves the pay of the people who report to them, whatever department anyone sits in). The approve and
 * reject actions live on the manager's Payroll Approvals (/manager/approvals); an Admin approves nobody's pay. The run advances to APPROVED when every Reporting Manager has approved. A rejection holds the run in MANAGER_REVIEW until
 * HR corrects those people's pay and sends it back to the same Reporting Manager.
 */
const labelOf = (a) => a?.approverName || a?.departmentName;
const peopleOf = (a) => {
  const n = (a?.employeeIds || []).length;
  const depts = (a?.departments || []).join(', ');
  return `${n} ${n === 1 ? 'person' : 'people'}${depts ? ` · ${depts}` : ''}`;
};

export default function StageManagerApproval() {
  const { currentRun, runId, refreshRun } = usePayrollRun();

  const [approvals, setApprovals] = useState(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);
  const [seeding, setSeeding]     = useState(false);
  const intervalRef = useRef(null);

  const status = currentRun?.status;
  const inReview = status === 'MANAGER_REVIEW';

  const loadApprovals = useCallback(async () => {
    if (!runId) return;
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}/approvals`);
      setApprovals(r.data.data || null);
    } catch {
      setError('Failed to load approval status.');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  // Recovery: create the approval rows (one per Reporting Manager) for a run that reached MANAGER_REVIEW without them
  // (idempotent — only fills what is missing).
  const handleSeedApprovals = useCallback(async () => {
    if (!runId) return;
    setSeeding(true);
    setError(null);
    try {
      await api.post(`/v1/payroll/runs/${runId}/submit-for-approval`);
      await loadApprovals();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not generate the approvals.');
    } finally {
      setSeeding(false);
    }
  }, [runId, loadApprovals]);

  useEffect(() => {
    loadApprovals();
    if (inReview) {
      intervalRef.current = setInterval(() => {
        loadApprovals();
        refreshRun(runId);
      }, REFRESH_MS);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [loadApprovals, inReview, refreshRun, runId]);

  if (!runId) return <NoRun />;

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-ink-muted)', fontSize: 15 }}>
        Loading approval status…
      </div>
    );
  }

  const list = approvals?.approvals || [];
  const approvedCount = list.filter(a => a.status === 'APPROVED').length;
  const rejected = list.find(a => a.status === 'REJECTED');

  // ── Fully approved ──────────────────────────────────────────────────────────
  // Never show while an approval is REJECTED — it holds the run in MANAGER_REVIEW until it is corrected and re-approved.
  if (!rejected && (status === 'APPROVED' || (list.length > 0 && approvedCount === list.length && inReview))) {
    return (
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div style={{
          background: 'linear-gradient(160deg, var(--color-success-light), #ffffff)',
          border: '1px solid #86efac', borderRadius: 16, padding: '36px 32px', textAlign: 'center',
          boxShadow: '0 10px 30px rgba(16,164,127,0.12)',
        }}>
          <div style={{
            width: 72, height: 72, margin: '0 auto 16px', borderRadius: '50%',
            background: 'var(--color-success)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: 38, color: '#fff',
            boxShadow: '0 8px 20px rgba(16,164,127,0.35)',
          }}>✓</div>
          <h2 style={{ color: 'var(--color-success)', margin: '0 0 6px', fontSize: 22, fontWeight: 800 }}>
            Payroll Approved
          </h2>
          <p style={{ color: 'var(--color-success-text)', margin: '0 0 22px', fontSize: 14 }}>
            All {list.length} Reporting Manager{list.length === 1 ? '' : 's'} approved the computed payroll
            for <strong>{currentRun?.periodLabel}</strong>. Ready for payment.
          </p>

          {list.length > 0 && (
            <div style={{ display: 'grid', gap: 8, textAlign: 'left', marginBottom: 24 }}>
              {list.map(d => (
                <div key={d.departmentName} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  background: '#fff', border: '1px solid #bbf7d0', borderRadius: 10,
                  padding: '10px 14px',
                }}>
                  <span style={{ fontSize: 16 }}>✅</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-ink)', fontSize: 14 }}>
                    {labelOf(d)}
                  </span>
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--color-success-text)' }}>
                    {d.approvedBy ? <>by <strong>{d.approvedBy}</strong></> : 'approved'}
                    {d.approvedAt ? ` · ${formatDate(d.approvedAt)}` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <StageHeader
        title="Manager Approval"
        subtitle={`Period ${currentRun?.periodLabel || ''} · Each Reporting Manager approves the computed pay of the people who report to them.`}
      />

      <PayChangeCheck runId={runId} refreshKey={currentRun?.status} />

      {!inReview && (
        <ReadOnlyNotice
          status={status}
          expected="MANAGER_REVIEW"
          message={
            <>This run is not awaiting manager review (current state{' '}
            <strong>{status}</strong>). Send it for review from the
            Review Results stage first.</>
          }
        />
      )}

      {/* Blocked banner: a rejected approval holds the run in MANAGER_REVIEW */}
      {inReview && rejected && (
        <div style={{
          background: 'var(--color-danger-light)', border: '1px solid #fca5a5',
          borderRadius: 12, padding: '16px 20px', marginBottom: 24,
          display: 'flex', alignItems: 'flex-start', gap: 14,
        }}>
          <div style={{ fontSize: 24, flexShrink: 0, lineHeight: 1.2 }}>⛔</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, color: 'var(--color-danger)', fontSize: 15 }}>
              Blocked — {labelOf(rejected)} rejected
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#7f1d1d' }}>
              Reason: <em>"{rejected.rejectionReason}"</em>
            </p>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-ink-muted)' }}>
              The run is held in <strong>MANAGER_REVIEW</strong> and cannot advance until{' '}
              the pay of <strong>{labelOf(rejected)}</strong> is corrected and approved again by that Reporting Manager — the
              other approvals will not move it forward.
            </p>
          </div>
        </div>
      )}

      {inReview && (
        <div style={{
          background: 'linear-gradient(135deg, #eef2ff, #ffffff)', border: '1px solid #c7d2fe',
          borderRadius: 12, padding: '16px 20px', marginBottom: 24,
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{
            width: 44, height: 44, borderRadius: '50%', background: 'var(--color-primary-hover)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0,
          }}>📤</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, color: 'var(--color-ink)', fontSize: 15 }}>
                Sent to the Reporting Managers
              </span>
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 999,
                background: 'var(--color-warning-light)', color: 'var(--color-warning-text)',
                letterSpacing: '0.04em',
              }}>
                {approvedCount > 0 ? `${approvedCount} OF ${list.length} APPROVED` : 'AWAITING APPROVAL'}
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--color-ink-muted)' }}>
              The computed payroll was sent to {list.length || 'the'} Reporting Manager{list.length === 1 ? '' : 's'}, each
              for the people who report to them. They act on <strong>Payroll Approvals</strong>;
              this view updates automatically.
            </p>
          </div>
        </div>
      )}

      {/* Progress bar */}
      {list.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-ink)' }}>
              Approval Progress
            </span>
            <span style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>
              {approvedCount} of {list.length} approved
            </span>
          </div>
          <div style={{ height: 8, background: 'var(--color-hairline)', borderRadius: 99 }}>
            <div style={{
              height: '100%', borderRadius: 99,
              background: approvedCount === list.length ? 'var(--color-success)' : 'var(--color-primary-hover)',
              width: `${list.length > 0 ? Math.round((approvedCount / list.length) * 100) : 0}%`,
              transition: 'width 0.5s ease',
            }} />
          </div>
        </div>
      )}

      {/* One card per Reporting Manager */}
      {list.length === 0 ? (
        <Card>
          <div style={{ textAlign: 'center', padding: 20 }}>
            <p style={{ margin: '0 0 14px', color: 'var(--color-ink-muted)', fontSize: 14 }}>
              No approvals exist for this run yet.
              {inReview && <> This run reached manager review without them — generate them now.</>}
            </p>
            {inReview && (
              <button
                onClick={handleSeedApprovals}
                disabled={seeding}
                style={primaryBtn(seeding)}
              >
                {seeding ? 'Generating…' : 'Generate approvals'}
              </button>
            )}
          </div>
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', marginBottom: 24 }}>
          {list.map(dept => {
            const s = STATUS_ICON[dept.status] || STATUS_ICON.PENDING;
            return (
              <div key={dept.departmentName} style={{
                background: s.bg, border: `1px solid ${s.border}`,
                borderRadius: 12, padding: 20,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 22 }}>{s.icon}</span>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-ink)', fontSize: 15 }}>
                      {labelOf(dept)}
                    </div>
                    {dept.team && (
                      <div style={{ fontSize: 11.5, color: 'var(--color-ink-muted)', overflowWrap: 'anywhere' }}>{peopleOf(dept)}</div>
                    )}
                    <div style={{ fontSize: 12, color: s.color, fontWeight: 600 }}>
                      {dept.status}
                    </div>
                  </div>
                </div>
                {dept.status === 'APPROVED' && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-success-text)' }}>
                    Approved by <strong>{dept.approvedBy}</strong>
                    {dept.approvedAt && (
                      <>&nbsp;on {formatDateTime(dept.approvedAt)}</>
                    )}
                  </p>
                )}
                {dept.status === 'REJECTED' && (
                  <>
                    <p style={{ margin: 0, fontSize: 12, color: '#7f1d1d' }}>
                      Rejected: <em>"{dept.rejectionReason}"</em>
                    </p>
                    {inReview && (
                      <RejectedDeptCorrection
                        runId={runId}
                        approval={dept}
                        onChanged={loadApprovals}
                      />
                    )}
                  </>
                )}
                {dept.status === 'PENDING' && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-warning-text)', overflowWrap: 'anywhere' }}>
                    {dept.waitingFor?.length ? <>Awaiting <strong>{dept.waitingFor.join(', ')}</strong></> : 'Awaiting the Reporting Manager'}
                    {dept.signedOffBy?.length > 0 && <><br />Approved so far: {dept.signedOffBy.join(', ')}</>}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {inReview && (
        <p style={{ fontSize: 12, color: 'var(--color-ink-muted)', textAlign: 'right' }}>
          Auto-refreshing every 15 seconds
        </p>
      )}

      <ErrBox msg={error} />
    </div>
  );
}

// ── Correction controls for a REJECTED approval (Stage 5 gated) ──
// Expands to the people of that approval (the rejecting Reporting Manager's reports); per row an admin can correct the LOP
// days and/or apply a one-run monthly CTC override (server recomputes + preserves
// adjustments). "Mark corrected" clears the rejection back to PENDING
// so the same Reporting Manager can approve again. Uses the live /correct + /mark-corrected endpoints.
function RejectedDeptCorrection({ runId, approval, onChanged }) {
  const key = approval.departmentName;
  const label = labelOf(approval);
  const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const [open, setOpen]       = useState(false);
  const [rows, setRows]       = useState(null);   // null = not loaded yet
  const [loading, setLoading] = useState(false);
  const [err, setErr]         = useState(null);
  const [drafts, setDrafts]   = useState({});     // employeeId → { lop, ctc }
  const [savingId, setSavingId] = useState(null);
  const [marking, setMarking] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');

  const loadRows = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}/payroll-register`);
      const all = r.data?.data || r.data || [];
      // the people this approval covers; a department row from before a run was decided per Reporting Manager has no list
      const ids = new Set(approval.employeeIds || []);
      setRows((all || []).filter(row => (approval.team ? ids.has(row.employeeId) : (row.department || 'Unassigned') === key)));
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load the employees.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [runId, key, approval.team, approval.employeeIds]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && rows === null) loadRows();
  };

  const setDraft = (id, key, val) =>
    setDrafts(d => ({ ...d, [id]: { ...d[id], [key]: val } }));

  const applyRow = async (employeeId) => {
    setErr(null);
    const d = drafts[employeeId] || {};
    const lopStr = (d.lop ?? '').toString().trim();
    const ctcStr = (d.ctc ?? '').toString().trim();
    const hasLop = lopStr !== '';
    const hasCtc = ctcStr !== '' && Number(ctcStr) > 0;
    if (!hasLop && !hasCtc) {
      setErr(`Enter a corrected LOP and/or a CTC override for ${employeeId}.`);
      return;
    }
    if (hasLop && Number(lopStr) < 0) {
      setErr('LOP days cannot be negative.');
      return;
    }
    const body = { employeeId };
    if (hasLop) body.correctedLopDays = Number(lopStr);
    if (hasCtc) body.ctcOverrideMonthly = Number(ctcStr);
    body.source = hasLop && hasCtc ? 'LOP+CTC' : hasLop ? 'LOP_B' : 'CTC';

    setSavingId(employeeId);
    try {
      await api.post(`/v1/payroll/runs/${runId}/correct`, body);
      toast.success(`Correction applied for ${employeeId}.`);
      setDrafts(prev => ({ ...prev, [employeeId]: {} }));
      await loadRows();
    } catch (e) {
      setErr(e.response?.data?.message || `Correction failed for ${employeeId}.`);
    } finally {
      setSavingId(null);
    }
  };

  const markCorrected = async () => {
    setErr(null);
    setMarking(true);
    try {
      // The note is optional but worth asking for: this reset wipes the manager's
      // rejection reason off the approval row, so without it the trail would show the
      // objection vanishing with no record of what answered it.
      await api.post(`/v1/payroll/runs/${runId}/mark-corrected`, {
        teamKey: key,
        note: correctionNote.trim() || undefined,
      });
      toast.success(`${label} marked corrected — back to the Reporting Manager for approval.`);
      await onChanged();
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not mark it corrected.');
      setMarking(false);
    }
  };

  const th = {
    padding: '6px 8px', textAlign: 'left', fontSize: 10, fontWeight: 700,
    color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em',
    borderBottom: '1px solid var(--color-hairline)', whiteSpace: 'nowrap',
  };
  const td = { padding: '6px 8px', fontSize: 12, color: 'var(--color-ink)', borderBottom: '1px solid #f1f5f9' };
  const input = {
    width: 92, border: '1px solid var(--color-hairline)', borderRadius: 6,
    padding: '4px 8px', fontSize: 12, color: 'var(--color-ink)', outline: 'none', fontFamily: 'inherit',
  };

  return (
    <div style={{ marginTop: 12 }}>
      <button
        onClick={toggle}
        style={{
          background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit',
          color: 'var(--color-danger)', fontWeight: 700, fontSize: 12,
          display: 'inline-flex', alignItems: 'center', gap: 6,
        }}
      >
        <span style={{ fontSize: 10 }}>{open ? '▾' : '▸'}</span>
        Correct the pay of these people
      </button>

      {open && (
        <div style={{
          marginTop: 10, background: '#fff', border: '1px solid var(--color-hairline)',
          borderRadius: 10, padding: 12,
        }}>
          {loading ? (
            <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', padding: 8 }}>Loading employees…</div>
          ) : (rows && rows.length > 0) ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
                <thead>
                  <tr>
                    {['Employee', 'LOP', 'Net', 'Prev Net', 'Δ vs prev', 'Correct LOP', 'CTC override /mo', ''].map((h, i) => (
                      <th key={h || i} style={{ ...th, textAlign: i >= 5 ? 'left' : (i >= 1 && i <= 4) ? 'right' : 'left' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => {
                    const d = drafts[row.employeeId] || {};
                    const busy = savingId === row.employeeId;
                    return (
                      <tr key={row.employeeId}>
                        <td style={td}>
                          <div style={{ fontWeight: 600 }}>{row.employeeName || row.employeeId}</div>
                          <div style={{ fontSize: 10, color: 'var(--color-ink-muted)' }}>{row.employeeId}</div>
                        </td>
                        <td style={{ ...td, textAlign: 'right' }}>{Number(row.lopDays || 0)}</td>
                        <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{money(row.netPay)}</td>
                        <td style={{ ...td, textAlign: 'right', color: 'var(--color-ink-muted)' }}>
                          {row.previousNetPay != null ? money(row.previousNetPay) : '—'}
                        </td>
                        <td style={{ ...td, textAlign: 'right', fontWeight: 600,
                                     color: row.netPayDelta == null ? 'var(--color-ink-muted)'
                                          : Number(row.netPayDelta) > 0 ? 'var(--color-success)'
                                          : Number(row.netPayDelta) < 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)' }}
                            title="Change vs the previous month's net — investigate large swings before approving">
                          {row.netPayDelta == null ? '—'
                            : Number(row.netPayDelta) === 0 ? '±0'
                            : `${Number(row.netPayDelta) > 0 ? '+' : '−'}${money(Math.abs(Number(row.netPayDelta)))}`}
                        </td>
                        <td style={td}>
                          <input
                            type="number" min="0" step="0.5"
                            placeholder={`${Number(row.lopDays || 0)}`}
                            value={d.lop ?? ''}
                            onChange={e => setDraft(row.employeeId, 'lop', e.target.value)}
                            style={input}
                          />
                        </td>
                        <td style={td}>
                          <input
                            type="number" min="0" step="1000"
                            placeholder="master"
                            value={d.ctc ?? ''}
                            onChange={e => setDraft(row.employeeId, 'ctc', e.target.value)}
                            style={input}
                          />
                        </td>
                        <td style={{ ...td, textAlign: 'right' }}>
                          <button
                            onClick={() => applyRow(row.employeeId)}
                            disabled={busy}
                            style={{
                              background: busy ? 'var(--color-hairline)' : 'var(--color-primary)',
                              color: '#fff', border: 'none', borderRadius: 6, padding: '5px 12px',
                              fontSize: 12, fontWeight: 700, cursor: busy ? 'not-allowed' : 'pointer',
                            }}
                          >
                            {busy ? 'Applying…' : 'Apply'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', padding: 8 }}>
              No employees found for this approval.
            </div>
          )}

          {err && (
            <div style={{ marginTop: 10, fontSize: 12, fontWeight: 600, color: 'var(--color-danger)' }}>
              ✕ {err}
            </div>
          )}

          <div style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center',
                        justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={correctionNote}
              onChange={e => setCorrectionNote(e.target.value)}
              placeholder="What did you fix? (optional, recorded in approval history)"
              style={{
                flex: '1 1 280px', minWidth: 200, boxSizing: 'border-box',
                border: '1px solid var(--color-hairline)', borderRadius: 8,
                padding: '8px 12px', fontSize: 12.5, color: 'var(--color-ink)',
                outline: 'none', fontFamily: 'inherit',
              }}
            />
            <button
              onClick={markCorrected}
              disabled={marking}
              style={{
                background: marking ? 'var(--color-hairline)' : 'var(--color-success)',
                color: '#fff', border: 'none', borderRadius: 8, padding: '8px 16px',
                fontSize: 13, fontWeight: 700, cursor: marking ? 'not-allowed' : 'pointer',
              }}
            >
              {marking ? 'Marking…' : '✓ Mark corrected → back to the Reporting Manager'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
