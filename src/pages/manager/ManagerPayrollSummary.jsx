import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { formatINR } from '../../utils/formatINR';

// Money is shown to the paisa and totals are added in paise: whole-rupee rows plus a once-rounded total could not be
// checked against each other, and Gross - Deductions = Net did not hold on screen (MGR-PAY-001).
const COMPUTED = ['COMPUTED', 'MANAGER_REVIEW', 'APPROVED', 'PAYMENT_INITIATED', 'PAID'];
const fmt = (v) => formatINR(v, { paise: true });
const paise = (v) => Math.round((Number(v) || 0) * 100);

/**
 * Manager portal — Department Payroll Summary. Read-only report of computed payroll
 * totals grouped by department, browsable across any payroll period — not just the
 * run currently awaiting the manager's approval (that live workflow stays on
 * Payroll Approvals; this page is the reporting view).
 */
export default function ManagerPayrollSummary() {
  const [runs, setRuns]         = useState([]);
  const [runId, setRunId]       = useState('');
  const [rows, setRows]         = useState([]);
  const [loadingRuns, setLoadingRuns]     = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError]       = useState(null);

  useEffect(() => {
    (async () => {
      setLoadingRuns(true);
      try {
        const r = await api.get('/v1/payroll/runs');
        const all = (r.data?.data || r.data || [])
          .filter(run => run.status !== 'DRAFT')
          .slice()
          .sort((a, b) => String(b.cycleStart || '').localeCompare(String(a.cycleStart || '')));
        setRuns(all);
        // Open on the newest run that has computed payroll; a run still in attendance review has nothing to summarise.
        const computed = all.find(r => COMPUTED.includes(r.status));
        if (all.length > 0) setRunId((computed || all[0]).id);
      } catch {
        setRuns([]);
      } finally {
        setLoadingRuns(false);
      }
    })();
  }, []);

  const loadSummary = useCallback(async (id) => {
    if (!id) return;
    setLoadingSummary(true);
    setError(null);
    try {
      const r = await api.get(`/v1/payroll/runs/${id}/department-summary`);
      setRows(r.data?.data || []);
    } catch {
      setError('Failed to load the department payroll summary for this period.');
      setRows([]);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => { if (runId) loadSummary(runId); }, [runId, loadSummary]);

  const totalsPaise = rows.reduce((acc, r) => ({
    headcount:   acc.headcount + (r.employeeCount || 0),
    gross:       acc.gross + paise(r.totalGross),
    deductions:  acc.deductions + paise(r.totalDeductions),
    net:         acc.net + paise(r.totalNet),
    lopDays:     acc.lopDays + (r.totalLopDays || 0),
  }), { headcount: 0, gross: 0, deductions: 0, net: 0, lopDays: 0 });
  const totals = { ...totalsPaise, gross: totalsPaise.gross / 100, deductions: totalsPaise.deductions / 100, net: totalsPaise.net / 100 };

  const selectedRun = runs.find(r => r.id === runId);

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-ink)' }}>
            Department Payroll Summary
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-ink-muted)' }}>
            Computed payroll totals by department for any pay period — your direct
            reports only, so the totals match Team Net Pay and Team Payslips.
          </p>
        </div>
        {runs.length > 0 && (
          <select
            value={runId}
            onChange={e => setRunId(e.target.value)}
            style={{
              border: '1px solid var(--color-hairline)', borderRadius: 10,
              padding: '10px 16px', fontSize: 13, fontWeight: 600, color: 'var(--color-ink)',
              background: 'var(--color-surface)', cursor: 'pointer',
            }}
          >
            {runs.map(r => (
              <option key={r.id} value={r.id}>{r.periodLabel}</option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div style={{
          padding: '12px 16px', background: 'var(--color-danger-light)', border: '1px solid #fca5a5',
          borderRadius: 8, fontSize: 13, color: 'var(--color-danger)', marginBottom: 16,
        }}>
          ✕ {error}
        </div>
      )}

      {loadingRuns ? (
        <div style={{
          background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
          padding: '60px 24px', textAlign: 'center', color: 'var(--color-ink-muted)', fontSize: 14,
        }}>
          Loading payroll periods…
        </div>
      ) : runs.length === 0 ? (
        <div style={{
          background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
          padding: '60px 24px', textAlign: 'center',
        }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>📊</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--color-ink)' }}>No payroll periods yet</div>
          <div style={{ fontSize: 14, color: 'var(--color-ink-muted)', marginTop: 4 }}>
            Once a payroll run has been computed, its department summary will appear here.
          </div>
        </div>
      ) : (
        <>
          {selectedRun && (
            <div style={{ marginBottom: 16, fontSize: 13, color: 'var(--color-ink-muted)' }}>
              Cycle: {selectedRun.cycleStart} → {selectedRun.cycleEnd}
              {selectedRun.payDate ? <> · Pay date: {selectedRun.payDate}</> : null}
            </div>
          )}

          {loadingSummary ? (
            <div style={{
              background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
              padding: '60px 24px', textAlign: 'center', color: 'var(--color-ink-muted)', fontSize: 14,
            }}>
              Loading department summary…
            </div>
          ) : rows.length === 0 ? (
            <div style={{
              background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16,
              padding: '60px 24px', textAlign: 'center',
            }}>
              <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--color-ink)' }}>
                No computed payroll for this period
              </div>
              <div style={{ fontSize: 14, color: 'var(--color-ink-muted)', marginTop: 4 }}>
                This run has not been computed yet — nothing to summarize.
              </div>
            </div>
          ) : (
            <>
              {/* Totals across your direct reports, grouped by department (the backend scopes the summary to them) */}
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 20 }}>
                {[
                  { label: 'Total Headcount',   value: totals.headcount },
                  { label: 'Total Gross',       value: fmt(totals.gross) },
                  { label: 'Total Deductions',  value: fmt(totals.deductions) },
                  { label: 'Total Net Pay',     value: fmt(totals.net), highlight: true },
                  { label: 'Total LOP Days',    value: totals.lopDays, warn: totals.lopDays > 0 },
                ].map(c => (
                  <div key={c.label} style={{
                    background: c.highlight ? 'var(--color-success-light)' : '#f8fafc',
                    border: `1px solid ${c.highlight ? '#86efac' : 'var(--color-hairline)'}`,
                    borderRadius: 10, padding: '12px 18px', minWidth: 130,
                  }}>
                    <div style={{
                      fontSize: 17, fontWeight: 800,
                      color: c.highlight ? 'var(--color-success)' : c.warn ? 'var(--color-danger)' : 'var(--color-ink)',
                    }}>
                      {c.value}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-ink-muted)', fontWeight: 600,
                                  textTransform: 'uppercase', marginTop: 2 }}>
                      {c.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Per-department breakdown */}
              <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)',
                            borderRadius: 12, overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'var(--color-surface-page)', borderBottom: '1px solid var(--color-hairline)' }}>
                      {['Department', 'Headcount', 'Gross', 'Deductions', 'Net Pay', 'LOP Days'].map((h, i) => (
                        <th key={h} style={{
                          padding: '10px 14px', textAlign: i === 0 ? 'left' : 'right',
                          fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                          textTransform: 'uppercase', letterSpacing: '0.05em',
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.department} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--color-ink)' }}>{r.department}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: 'var(--color-ink)' }}>{r.employeeCount}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: 'var(--color-ink)' }}>{fmt(r.totalGross)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: 'var(--color-danger)' }}>{fmt(r.totalDeductions)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>{fmt(r.totalNet)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right',
                                     color: r.totalLopDays > 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)' }}>
                          {r.totalLopDays}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
