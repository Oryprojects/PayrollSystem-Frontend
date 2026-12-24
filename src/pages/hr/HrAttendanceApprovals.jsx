import NoteField from '../../components/common/NoteField';
import { wrapText } from '../../utils/textLimits';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { formatDateTimeIST } from '../../utils/dateTime';

/**
 * HR portal — Attendance Approvals (FSM: ATTENDANCE_REVIEW → ATTENDANCE_LOCKED / → DRAFT).
 * Lists payroll runs whose synced attendance was submitted by Admin and is awaiting HR
 * review. Each run drills into a preview page where HR reviews/edits rows, then approves
 * (locks) or rejects (back to DRAFT). Mirrors the manager Payroll Approvals pattern.
 */
export default function HrAttendanceApprovals() {
  const navigate = useNavigate();

  const [runs, setRuns]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  // HR's own decisions. Without this the page was a pending queue only — the moment HR
  // approved or rejected a run it disappeared from their view with no record anywhere.
  const [decisions, setDecisions] = useState([]);
  // Attendance anomalies managers flagged from Team Attendance (MGR-ATT-003): a real queue HR works from.
  const [flags, setFlags] = useState([]);
  const [resolveFor, setResolveFor] = useState(null);   // flag id whose resolve note box is open
  const [resolveNote, setResolveNote] = useState('');
  const [resolving, setResolving] = useState(false);

  // ── Load runs awaiting HR review (server already filters to ATTENDANCE_REVIEW) ──
  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await api.get('/v1/payroll/runs/awaiting-review');
      setRuns(r.data?.data || []);
    } catch {
      setError('Failed to load runs awaiting review.');
      setRuns([]);
    } finally {
      setLoading(false);
    }

    // Independent of the queue — a failure here must not hide the work still to action.
    try {
      const h = await api.get('/v1/payroll/review/history', { params: { limit: 100, mine: true } });
      setDecisions(h.data?.data || []);
    } catch {
      setDecisions([]);
    }

    try {
      const f = await api.get('/hr/attendance-flags', { params: { status: 'all' } });
      setFlags(f.data?.data || []);
    } catch {
      setFlags([]);
    }
  }, []);

  const resolveFlag = async (id) => {
    setResolving(true);
    try {
      await api.post(`/hr/attendance-flags/${id}/resolve`, { note: resolveNote.trim() || undefined });
      setResolveFor(null);
      setResolveNote('');
      const f = await api.get('/hr/attendance-flags', { params: { status: 'all' } });
      setFlags(f.data?.data || []);
    } catch {
      setError('Could not mark the flag as resolved.');
    } finally {
      setResolving(false);
    }
  };

  useEffect(() => { loadRuns(); }, [loadRuns]);

  // Audit-style timestamp: always IST, with the zone written out (HR-APR-001).
  const fmtWhen = (iso) => formatDateTimeIST(iso) || '—';

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-ink)' }}>
            Attendance Approvals
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-ink-muted)' }}>
            Review the <strong>synced attendance</strong> submitted for each payroll run, then
            approve (lock) or reject it back for corrections.
          </p>
        </div>
        <button
          onClick={loadRuns}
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
          Loading runs awaiting review…
        </div>
      ) : runs.length === 0 ? (
        <div style={{
          background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
          padding: '60px 24px', textAlign: 'center',
        }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--color-ink)' }}>All caught up!</div>
          <div style={{ fontSize: 14, color: 'var(--color-ink-muted)', marginTop: 4 }}>
            No payroll runs are waiting for attendance review.
          </div>
        </div>
      ) : (
        runs.map(run => (
          <div key={run.id} style={{
            background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
            padding: 24, marginBottom: 16,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 16,
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--color-ink)' }}>
                  {run.periodLabel}
                </h2>
                <span style={{
                  background: 'var(--color-warning-light)', color: 'var(--color-warning-text)',
                  border: '1px solid #fde68a', borderRadius: 999, padding: '2px 12px',
                  fontSize: 11, fontWeight: 700,
                }}>
                  ATTENDANCE_REVIEW
                </span>
              </div>
              {run.cycleStart && run.cycleEnd && (
                <div style={{ marginTop: 4, fontSize: 13, color: 'var(--color-ink-muted)' }}>
                  Cycle: {run.cycleStart} → {run.cycleEnd}
                  {run.payDate ? <> · Pay date: {run.payDate}</> : null}
                </div>
              )}
            </div>
            <button
              onClick={() => navigate(`/hr/attendance-review/${run.id}`)}
              style={{
                background: 'var(--color-primary-hover)', color: '#fff', border: 'none',
                borderRadius: 8, padding: '10px 22px', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}
            >
              Preview &amp; Review →
            </button>
          </div>
        ))
      )}

      {/* ── Flagged by managers ──────────────────────────────────────────────
          A manager's "Flag to HR" on Team Attendance lands here as a stored entry: employee, period, the manager's
          note and when it was raised. HR closes it with an optional resolution note. */}
      {(() => {
        const open = flags.filter(f => f.status === 'OPEN');
        const done = flags.filter(f => f.status !== 'OPEN');
        if (flags.length === 0) return null;
        return (
          <div style={{ marginTop: 28 }} data-testid="manager-flags">
            <h2 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 800, color: 'var(--color-ink)' }}>
              Flagged by managers
              <span style={{ marginLeft: 10, background: open.length ? 'var(--color-warning-light)' : 'var(--color-surface)',
                             color: 'var(--color-warning-text)', border: '1px solid #fde68a', borderRadius: 999,
                             padding: '2px 12px', fontSize: 11, fontWeight: 700 }}>
                {open.length} open
              </span>
            </h2>
            {open.length === 0 && (
              <div style={{ fontSize: 13, color: 'var(--color-ink-muted)', marginBottom: 12 }}>No open flags.</div>
            )}
            {open.map(f => (
              <div key={f.id} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                                       borderRadius: 14, padding: 18, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-ink)' }}>
                      {f.employeeName} <span style={{ fontWeight: 500, color: 'var(--color-ink-muted)' }}>({f.employeeId})</span>
                      {' · '}{f.period}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 3 }}>
                      Flagged by {f.managerEmail} · {formatDateTimeIST(f.flaggedAt) || '—'}
                    </div>
                  </div>
                  {resolveFor !== f.id && (
                    <button onClick={() => { setResolveFor(f.id); setResolveNote(''); }}
                      style={{ background: 'transparent', border: '1px solid var(--color-hairline)', borderRadius: 8,
                               padding: '8px 16px', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                      Mark resolved
                    </button>
                  )}
                </div>
                <div style={{ marginTop: 10, fontSize: 14, color: 'var(--color-ink)', ...wrapText }}>{f.managerNote}</div>
                {resolveFor === f.id && (
                  <div style={{ marginTop: 12 }}>
                    <NoteField value={resolveNote} onChange={setResolveNote} rows={2} aria-label="Resolution note"
                      placeholder="What was done? (optional)"
                      style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 8,
                               border: '1px solid var(--color-hairline)', fontFamily: 'inherit', fontSize: 13 }} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button disabled={resolving} onClick={() => resolveFlag(f.id)}
                        style={{ background: 'var(--color-primary-hover)', color: '#fff', border: 'none', borderRadius: 8,
                                 padding: '8px 18px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                        {resolving ? 'Saving…' : 'Confirm resolved'}
                      </button>
                      <button onClick={() => setResolveFor(null)}
                        style={{ background: 'transparent', border: '1px solid var(--color-hairline)', borderRadius: 8,
                                 padding: '8px 14px', fontSize: 13, cursor: 'pointer' }}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {done.length > 0 && (
              <details style={{ marginTop: 6 }}>
                <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--color-ink-muted)' }}>
                  Resolved ({done.length})
                </summary>
                {done.map(f => (
                  <div key={f.id} style={{ fontSize: 13, color: 'var(--color-ink-muted)', padding: '8px 0',
                                           borderBottom: '1px solid var(--color-hairline)', ...wrapText }}>
                    <strong style={{ color: 'var(--color-ink)' }}>{f.employeeName}</strong> · {f.period} — "{f.managerNote}"
                    {' '}· resolved by {f.resolvedBy} on {formatDateTimeIST(f.resolvedAt) || '—'}
                    {f.resolutionNote ? ` — ${f.resolutionNote}` : ''}
                  </div>
                ))}
              </details>
            )}
          </div>
        );
      })()}

      {/* ── Review History — HR's OWN decisions ────────────────────────────────
          An HR decision has no approvals row of its own: approving locks the run
          (ATTENDANCE_REVIEW → ATTENDANCE_LOCKED) and rejecting sends it back to
          DRAFT, so the FSM audit trail is the only record. Reading it back here is
          what turns this page from a pending-only queue into HR's own results. */}
      {!loading && decisions.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-ink)', margin: '0 0 4px' }}>
            Review History
          </h2>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 12px' }}>
            Every attendance review you have approved or rejected, newest first.
          </p>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                        borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--color-surface-page)', borderBottom: '1px solid var(--color-hairline)' }}>
                  {['Period', 'Decision', 'By', 'When', 'Details'].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700,
                                         color: 'var(--color-ink-muted)', textTransform: 'uppercase',
                                         letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {decisions.map((d, i) => {
                  const rejected = d.decision === 'Rejected';
                  const color = rejected ? 'var(--color-danger)' : 'var(--color-success)';
                  return (
                    <tr key={`${d.runId}-${i}`} style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--color-ink)' }}>{d.period}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ padding: '2px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                                       background: `${color}1a`, color }}>
                          {rejected ? 'Rejected — sent back' : 'Approved & locked'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{d.decidedBy || '—'}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{fmtWhen(d.decidedAt)}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--color-ink-muted)' }}>{d.reason || d.notes || '—'}</td>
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
