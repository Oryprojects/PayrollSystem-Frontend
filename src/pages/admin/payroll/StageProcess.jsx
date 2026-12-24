import { useState, useEffect, useCallback, useRef } from 'react';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { StageHeader, ReadOnlyNotice, ErrBox, NoRun, Card } from './wizardUi';
import { primaryBtn, fmtINR } from './wizardStyles';
import PayChangeCheck from './PayChangeCheck';

const ANOMALY_COLORS = {
  MISSING_EMPLOYEE:  { bg: 'var(--color-danger-light)', border: '#fca5a5', text: 'var(--color-danger-text)', badge: 'var(--color-danger-light)', badgeText: 'var(--color-danger)' },
  MISSING_SALARY:    { bg: 'var(--color-warning-light)', border: '#fcd34d', text: 'var(--color-warning-text)', badge: 'var(--color-warning-light)', badgeText: 'var(--color-brand-amber-deep)' },
  ATTENDANCE_ANOMALY:{ bg: 'var(--color-primary-light)', border: '#93c5fd', text: '#1e3a5f', badge: 'var(--color-primary-light)', badgeText: 'var(--color-primary-hover)' },
};

const POLL_INTERVAL_MS = 3000;

/**
 * Stage 3 — Process (FSM: ATTENDANCE_LOCKED → PROCESSING → COMPUTED).
 * Admin triggers computation; the page polls run status until the system
 * reports COMPUTED (or drops back to ATTENDANCE_LOCKED on failure).
 */
export default function StageProcess() {
    const { isMobile } = useBreakpoint();
  const { runId, currentRun, refreshRun } = usePayrollRun();
  const { user } = useAuth();

  const [anomalies, setAnomalies]     = useState(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError]     = useState(null);
  const [starting, setStarting]       = useState(false);
  const [result, setResult]           = useState(null);
  const [register, setRegister]       = useState(null);
  const [runError, setRunError]       = useState(null);
  const pollRef = useRef(null);

  const role = user?.role?.toLowerCase();
  const isAdmin = role === 'admin';

  const status       = currentRun?.status;
  const isLocked     = status === 'ATTENDANCE_LOCKED';
  const isProcessing = status === 'PROCESSING';
  const isComputed   = status === 'COMPUTED';
  const canRun       = isLocked && isAdmin;

  useEffect(() => {
    if (runId) refreshRun(runId);
  }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Poll run status while PROCESSING ───────────────────────────────────────
  useEffect(() => {
    if (isProcessing && runId) {
      pollRef.current = setInterval(() => refreshRun(runId), POLL_INTERVAL_MS);
      return () => clearInterval(pollRef.current);
    }
    return undefined;
  }, [isProcessing, runId, refreshRun]);

  // ── Pre-run anomaly scan ────────────────────────────────────────────────────
  const scanAnomalies = useCallback(async () => {
    if (!runId) return;
    setScanLoading(true);
    setScanError(null);
    try {
      const { data: resp } = await api.get(`/v1/payroll/runs/${runId}/pre-run-anomalies`);
      setAnomalies(resp.data || []);
    } catch (err) {
      setScanError(err.response?.data?.message || 'Failed to scan anomalies');
    } finally {
      setScanLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    if (isLocked) scanAnomalies();
  }, [isLocked, scanAnomalies]);

  // ── Load computation summary + register once computed ──────────────────────
  // The register gives a deduction-component and department breakdown right
  // here — previously this stage only showed 5 top-line numbers ("Employees
  // Processed", "Failed", 3 totals) and the admin had to click through to
  // Verify Results just to see where the deduction money went.
  useEffect(() => {
    if (isComputed && runId) {
      api.get(`/v1/payroll/runs/${runId}/computation-summary`)
        .then(r => {
          const s = r.data.data;
          if (s) {
            setResult({
              successCount:       s.computedCount,
              failedCount:        s.failedCount,
              totalGrossEarnings: s.totalGrossEarnings,
              totalDeductions:    s.totalDeductions,
              totalNetPay:        s.totalNetPay,
            });
          }
        }).catch(() => {});
      api.get(`/v1/payroll/runs/${runId}/payroll-register`)
        .then(r => setRegister(r.data?.data || r.data || []))
        .catch(() => {});
    }
  }, [isComputed, runId]);

  // ── Derived breakdowns (register-sourced, empty-safe) ───────────────────────
  const deductionTotals = (register || []).reduce((acc, r) => {
    acc.pf  += Number(r.pf) || 0;
    acc.pt  += Number(r.professionalTax) || 0;
    acc.esi += Number(r.esi) || 0;
    acc.tds += Number(r.tds) || 0;
    acc.lop += Number(r.lopAmount) || 0;
    return acc;
  }, { pf: 0, pt: 0, esi: 0, tds: 0, lop: 0 });

  const deptBreakdown = Object.values((register || []).reduce((acc, r) => {
    const dept = r.department || 'Unassigned';
    if (!acc[dept]) acc[dept] = { department: dept, headcount: 0, gross: 0, net: 0 };
    acc[dept].headcount += 1;
    acc[dept].gross += Number(r.grossEarnings) || 0;
    acc[dept].net   += Number(r.netPay) || 0;
    return acc;
  }, {})).sort((a, b) => b.net - a.net);

  // ── Trigger computation ──────────────────────────────────────────────────────
  const handleCompute = async () => {
    if (!canRun) return;
    if (anomalies?.some(a => a.anomalyType === 'MISSING_EMPLOYEE' || a.anomalyType === 'MISSING_SALARY')) {
      if (!window.confirm('There are critical anomalies. Run computation anyway?')) return;
    }
    setStarting(true);
    setRunError(null);
    setResult(null);
    try {
      const { data: resp } = await api.post(`/v1/payroll/runs/${runId}/compute`);
      if (resp.success === false) throw new Error(resp.message);
      // The backend moves the run ATTENDANCE_LOCKED → PROCESSING → COMPUTED.
      await refreshRun(runId);
    } catch (err) {
      setRunError(err.response?.data?.message || err.message || 'Payroll computation failed');
    } finally {
      setStarting(false);
    }
  };

  if (!runId) return <NoRun />;

  const blockers = anomalies?.filter(a =>
    a.anomalyType === 'MISSING_EMPLOYEE' || a.anomalyType === 'MISSING_SALARY') ?? [];

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <StageHeader
        title="Calculate Salaries"
        subtitle={`${currentRun?.periodLabel || ''} · Cycle ${currentRun?.cycleStart || ''} → ${currentRun?.cycleEnd || ''}`}
      />

      {/* ── Read-only / wrong-state notices ── */}
      {!isAdmin && !isProcessing && !isComputed && (
        <ReadOnlyNotice message="Only Admin can trigger payroll computation." />
      )}
      {isAdmin && !isLocked && !isProcessing && !isComputed && (
        <ReadOnlyNotice
          status={status}
          expected="ATTENDANCE_LOCKED"
          message={
            <>Computation can be triggered once attendance is locked (state{' '}
            <strong>ATTENDANCE_LOCKED</strong>) — the run is currently{' '}
            <strong>{status}</strong>.</>
          }
        />
      )}

      {isComputed && <PayChangeCheck runId={runId} />}

      {/* ── Pre-Run Anomaly Scanner ── */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', margin: 0 }}>
              Pre-Run Anomaly Scanner
            </h2>
            <p style={{ color: 'var(--color-ink-muted)', fontSize: 13, marginTop: 4 }}>
              Checks for missing salary configs, unmapped employees, and flagged attendance.
            </p>
          </div>
          <button onClick={scanAnomalies} disabled={scanLoading || !isLocked}
            style={{ padding: '8px 16px', background: 'var(--color-surface-sunken)', border: '1px solid var(--color-hairline)',
                     borderRadius: 8, fontSize: 13, fontWeight: 600, color: 'var(--color-ink)',
                     cursor: isLocked ? 'pointer' : 'default', opacity: !isLocked ? 0.5 : 1 }}>
            {scanLoading ? 'Scanning…' : 'Re-scan'}
          </button>
        </div>

        {scanError && (
          <div style={{ background: 'var(--color-danger-light)', border: '1px solid #fca5a5', borderRadius: 8,
                        padding: '10px 14px', color: 'var(--color-danger-text)', fontSize: 13 }}>
            {scanError}
          </div>
        )}

        {anomalies === null && !scanLoading && (
          <div style={{ color: 'var(--color-ink-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>
            Anomaly scan runs automatically when attendance is locked.
          </div>
        )}

        {scanLoading && (
          <div style={{ color: 'var(--color-ink-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>
            Scanning…
          </div>
        )}

        {anomalies !== null && !scanLoading && (
          anomalies.length === 0 ? (
            <div style={{ background: 'var(--color-success-light)', border: '1px solid #86efac', borderRadius: 8,
                          padding: '12px 16px', color: 'var(--color-success-text)', fontSize: 14, fontWeight: 600 }}>
              ✓ No anomalies detected — all employees are ready for payroll.
            </div>
          ) : (
            <div>
              <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--color-ink-muted)' }}>
                {blockers.length > 0 && (
                  <span style={{ color: 'var(--color-danger)', fontWeight: 600 }}>
                    {blockers.length} critical issue(s) require attention.{' '}
                  </span>
                )}
                {anomalies.length} total anomalies found.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {anomalies.map((a, i) => {
                  const c = ANOMALY_COLORS[a.anomalyType] || ANOMALY_COLORS.ATTENDANCE_ANOMALY;
                  return (
                    <div key={i} style={{ background: c.bg, border: `1px solid ${c.border}`,
                                          borderRadius: 8, padding: '10px 14px',
                                          display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <div style={{ background: c.badge, color: c.badgeText, fontSize: 11,
                                    fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                                    whiteSpace: 'nowrap', marginTop: 2 }}>
                        {a.anomalyType.replace(/_/g, ' ')}
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: c.text }}>
                          {a.employeeName} <span style={{ fontWeight: 400 }}>({a.employeeId})</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 2 }}>
                          {a.description}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}
      </Card>

      {/* ── Compute ── */}
      <Card>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 4 }}>
          Run Computation
        </h2>
        <p style={{ color: 'var(--color-ink-muted)', fontSize: 13, marginBottom: 18 }}>
          Computes salary for all employees using the locked attendance and the
          company LOP formula (configurable by Admin in Settings → Payroll).
          The run is idempotent — recomputing overwrites previous records.
        </p>

        {runError && (
          <div style={{ background: 'var(--color-danger-light)', border: '1px solid #fca5a5', borderRadius: 8,
                        padding: '12px 16px', color: 'var(--color-danger-text)', fontSize: 14, marginBottom: 16 }}>
            {runError}
          </div>
        )}

        {/* Progress while PROCESSING */}
        {(isProcessing || starting) && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ height: 8, borderRadius: 4, background: 'var(--color-hairline)', overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: '60%', background: 'var(--color-primary-hover)', borderRadius: 4,
                animation: 'ofps-progress 1.4s ease-in-out infinite',
              }} />
            </div>
            <style>{`@keyframes ofps-progress {
              0% { margin-left: -60%; } 100% { margin-left: 100%; }
            }`}</style>
            <p style={{ fontSize: 13, color: 'var(--color-primary-hover)', marginTop: 8, fontWeight: 600 }}>
              ⏳ Computing payroll… status refreshes automatically every few seconds.
            </p>
          </div>
        )}

        {/* Result summary once COMPUTED */}
        {isComputed && result && (
          <div style={{ background: 'var(--color-success-light)', border: '1px solid #86efac', borderRadius: 10,
                        padding: 20, marginBottom: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-success-text)', marginBottom: 12 }}>
              ✓ Payroll Computed
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 16 }}>
              {[
                { label: 'Employees Processed', value: result.successCount },
                { label: 'Failed', value: result.failedCount, warn: result.failedCount > 0 },
                { label: 'Total Gross', value: fmtINR(result.totalGrossEarnings) },
                { label: 'Total Deductions', value: fmtINR(result.totalDeductions) },
                { label: 'Total Net Pay', value: fmtINR(result.totalNetPay) },
              ].map(({ label, value, warn }) => (
                <div key={label} style={{ background: 'var(--color-surface)', borderRadius: 8,
                                          padding: '12px 16px', border: '1px solid var(--color-hairline)' }}>
                  <div style={{ fontSize: 11, color: 'var(--color-ink-muted)', fontWeight: 600,
                                textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4,
                                color: warn ? 'var(--color-danger)' : 'var(--color-ink)' }}>{value}</div>
                </div>
              ))}
            </div>

            {/* Deduction breakdown — where "Total Deductions" above actually goes */}
            {register && register.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-success-text)',
                              textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                  Deduction Breakdown
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(5, 1fr)', gap: 12 }}>
                  {[
                    { label: 'PF',  value: deductionTotals.pf },
                    { label: 'PT',  value: deductionTotals.pt },
                    { label: 'ESI', value: deductionTotals.esi },
                    { label: 'TDS', value: deductionTotals.tds },
                    { label: 'LOP', value: deductionTotals.lop },
                  ].map(({ label, value }) => (
                    <div key={label} style={{ background: 'var(--color-surface)', borderRadius: 8,
                                              padding: '10px 14px', border: '1px solid var(--color-hairline)' }}>
                      <div style={{ fontSize: 10, color: 'var(--color-ink-muted)', fontWeight: 700,
                                    textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
                      <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2, color: 'var(--color-ink)' }}>
                        {fmtINR(value)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* By department — quick preview before the full register in Verify Results */}
            {deptBreakdown.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-success-text)',
                              textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                  By Department
                </div>
                <div style={{ background: 'var(--color-surface)', borderRadius: 8, border: '1px solid var(--color-hairline)', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: 'var(--color-surface-page)' }}>
                        {['Department', 'Headcount', 'Gross', 'Net Pay'].map((h, i) => (
                          <th key={h} style={{ padding: '8px 14px', textAlign: i === 0 ? 'left' : 'right',
                                               fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                                               textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {deptBreakdown.map(d => (
                        <tr key={d.department} style={{ borderTop: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px 14px', fontWeight: 600, color: 'var(--color-ink)' }}>{d.department}</td>
                          <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--color-ink-muted)' }}>{d.headcount}</td>
                          <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--color-ink)' }}>{fmtINR(d.gross)}</td>
                          <td style={{ padding: '8px 14px', textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>{fmtINR(d.net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 12 }}>
          {canRun && (
            <button
              onClick={handleCompute}
              disabled={starting || isProcessing}
              style={primaryBtn(starting || isProcessing)}
            >
              {starting || isProcessing ? '⏳ Computing…' : '▶ Compute Payroll'}
            </button>
          )}
        </div>
      </Card>
    </div>
  );
}
