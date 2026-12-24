import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { StageHeader, ReadOnlyNotice, ErrBox, NoRun, Card } from './wizardUi';
import { primaryBtn, fmtINR } from './wizardStyles';
import SalaryRevisedBadge from '../../../components/common/SalaryRevisedBadge';
import { REVISED_ROW_BG } from '../../../utils/salaryRevised';

const pct = (part, total) => total > 0 ? ((part / total) * 100).toFixed(1) + '%' : '0%';

// the line between what the employee is paid and what the company pays on top
const APART = { borderLeft: '2px solid var(--color-hairline)' };

const dash = (v) => (Number(v) > 0 ? fmtINR(v) : '—');
const dayCount = (v) => (v == null ? '—' : Number(v));

// Left to right in the order the pay is worked out, so that a row can be checked across: the month's rate and days, the
// earnings (they add up to Gross), the deductions (they add up to Total Ded.), Net Pay, then what the company pays on top.
const registerColumns = (rows) => {
  const some = (key) => rows.some((r) => Number(r[key]) > 0);
  return [
    { col: 'employeeName', label: 'Employee', who: true },
    { col: 'department', label: 'Dept', text: true },
    { col: 'monthlyGross', label: 'Monthly Gross', show: (v) => (v == null ? '—' : fmtINR(v)), total: true },
    { col: 'cycleDays', label: 'Total Days', show: dayCount },
    { col: 'paidDays', label: 'Paid Days', show: dayCount },
    { col: 'lopDays', label: 'LOP Days', show: dayCount, total: true, count: true, alert: true },
    { col: 'basic', label: 'Basic', total: true },
    { col: 'hra', label: 'HRA', total: true },
    ...(some('da') ? [{ col: 'da', label: 'DA', total: true }] : []),
    { col: 'conveyance', label: 'Conv', total: true },
    { col: 'medical', label: 'Medical', total: true },
    { col: 'specialAllowance', label: 'Sp Allow', total: true },
    // this month's extras: part of Gross, so without them the earnings columns of a row do not add up to it
    { col: 'bonus', label: 'Bonus', show: dash, total: true },
    { col: 'performanceAllowance', label: 'Perf. Allow', show: dash, total: true },
    { col: 'arrears', label: 'Arrears', show: dash, total: true },
    { col: 'grossEarnings', label: 'Gross', total: true, strong: true },
    { col: 'pf', label: 'PF', total: true },
    { col: 'professionalTax', label: 'PT', total: true },
    { col: 'esi', label: 'ESI', total: true },
    { col: 'tds', label: 'TDS', show: dash, total: true },
    { col: 'lopAmount', label: 'LOP Amt', show: dash, total: true, alert: true },
    { col: 'totalDeductions', label: 'Total Ded.', total: true, tone: 'var(--color-danger)' },
    { col: 'netPay', label: 'Net Pay', total: true, tone: 'var(--color-success)', strong: true },
    { col: 'employerPf', label: 'Employer PF', total: true, apart: true },
    // the company pays no ESI share unless ESI is on: no column of zeros
    ...(some('employerEsi') ? [{ col: 'employerEsi', label: 'Employer ESI', total: true }] : []),
  ];
};

// the name stays in view while the figures are scrolled
const FROZEN = { position: 'sticky', left: 0, boxShadow: '1px 0 0 var(--color-hairline)' };

// added in paise, so that money arriving as text does not drift
const columnTotal = (rows, { col, count, show }) => {
  if (col === 'monthlyGross' && rows.some((r) => r[col] == null)) return '—';
  const sum = rows.reduce((s, r) => s + Math.round((Number(r[col]) || 0) * 100), 0) / 100;
  if (count) return sum;
  return show === dash ? dash(sum) : fmtINR(sum);
};

/**
 * Stage 4 — Review Results (FSM: COMPUTED → MANAGER_REVIEW).
 * HR/Admin review the payroll register, computation summary and anomalies,
 * then send the computed run for per-department manager review.
 */
export default function StageVerify() {
  const navigate = useNavigate();
  const { runId, currentRun, refreshRun } = usePayrollRun();
  const { user } = useAuth();

  const [register, setRegister]   = useState(null);
  const [compSummary, setCompSummary] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);
  const [sending, setSending]     = useState(false);
  const [sendError, setSendError] = useState(null);
  const [sortCol, setSortCol]     = useState(null);
  const [sortDir, setSortDir]     = useState('asc');
  const [search, setSearch]       = useState('');

  const role = user?.role?.toLowerCase();
  const canActRole = role === 'hr' || role === 'admin';
  const status   = currentRun?.status;
  const canSend  = status === 'COMPUTED' && canActRole;

  useEffect(() => {
    if (runId) refreshRun(runId);
  }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    if (!runId) return;
    setLoading(true);
    setError(null);
    try {
      const [regResp, sumResp, anomResp] = await Promise.allSettled([
        api.get(`/v1/payroll/runs/${runId}/payroll-register`),
        api.get(`/v1/payroll/runs/${runId}/computation-summary`),
        api.get(`/v1/payroll/runs/${runId}/pre-run-anomalies`),
      ]);
      if (regResp.status === 'fulfilled') setRegister(regResp.value.data.data || []);
      else throw regResp.reason;
      if (sumResp.status === 'fulfilled') setCompSummary(sumResp.value.data.data || null);
      if (anomResp.status === 'fulfilled') setAnomalies(anomResp.value.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load verification data');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => { load(); }, [load]);

  // ── Send for manager review: COMPUTED → MANAGER_REVIEW ─────────────────────
  // Must go through /confirm-calculations (NOT the generic /status transition,
  // and NOT the lower-level /submit-for-approval this used to call): the generic
  // transition only flips the FSM state, leaving managers with nothing to approve.
  // /confirm-calculations does everything /submit-for-approval does (seeds one
  // PENDING payroll_approvals row per department) but ALSO re-checks math
  // verification first and refuses (422) to send an unresolved mismatch to
  // manager review — a run whose numbers still don't reconcile after the
  // automatic recompute must not be allowed to proceed silently.
  const handleSendForReview = async () => {
    if (!canSend) return;
    setSending(true);
    setSendError(null);
    try {
      await api.post(`/v1/payroll/runs/${runId}/confirm-calculations`);
      await refreshRun();
      toast.success('Calculations confirmed and sent for manager review.');
      navigate('/admin/payroll/run/approval');
    } catch (err) {
      setSendError(err.response?.data?.message || err.message || 'Failed to send for manager review');
      // 409: the run has moved since this page loaded (a second click, another tab, another user). Show where it is now, so the
      // step that no longer applies is replaced by the one that does, instead of leaving this page offering it again.
      if (err.response?.status === 409) { try { await refreshRun(); } catch { /* the sentence above already says what happened */ } }
    } finally {
      setSending(false);
    }
  };

  // ── Sorting + filtering ─────────────────────────────────────────────────────
  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('asc'); }
  };

  const sortedRows = register
    ? [...register]
        .filter(r => !search || r.employeeName?.toLowerCase().includes(search.toLowerCase())
                             || r.employeeId?.toLowerCase().includes(search.toLowerCase())
                             || r.department?.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => {
          if (!sortCol) return 0;
          const va = a[sortCol] ?? 0;
          const vb = b[sortCol] ?? 0;
          // money arrives as text ("10000.00"), so anything that reads as a number is compared as one
          const cmp = Number.isNaN(Number(va)) || Number.isNaN(Number(vb)) ? String(va).localeCompare(String(vb)) : va - vb;
          return sortDir === 'asc' ? cmp : -cmp;
        })
    : [];

  const totalNetPay = register?.reduce((s, r) => s + (Number(r.netPay) || 0), 0) ?? 0;
  const totalGross  = register?.reduce((s, r) => s + (Number(r.grossEarnings) || 0), 0) ?? 0;
  const totalDed    = register?.reduce((s, r) => s + (Number(r.totalDeductions) || 0), 0) ?? 0;
  const columns = registerColumns(register || []);
  const hasDa = columns.some((c) => c.col === 'da');

  if (!runId) return <NoRun />;

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-ink-muted)', fontSize: 15 }}>
        Loading verification data…
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: 600, margin: '60px auto', background: 'var(--color-danger-light)',
                    border: '1px solid #fca5a5', borderRadius: 12, padding: 24,
                    color: 'var(--color-danger-text)', fontSize: 14 }}>
        {error}
      </div>
    );
  }

  const SortArrow = ({ col }) => {
    if (sortCol !== col) return <span style={{ color: 'var(--color-hairline)' }}> ↕</span>;
    return <span style={{ color: 'var(--color-primary-hover)' }}>{sortDir === 'asc' ? ' ↑' : ' ↓'}</span>;
  };

  // Text columns (name, department) stay left-aligned on both header and cell; every figure is right-aligned on both.
  const thStyle = (c) => ({
    padding: '10px 12px', fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
    textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap',
    cursor: 'pointer', userSelect: 'none', borderBottom: '2px solid var(--color-hairline)',
    background: 'var(--color-surface-page)', textAlign: c.who || c.text ? 'left' : 'right',
    ...(c.apart ? APART : {}), ...(c.who ? { ...FROZEN, zIndex: 2 } : {}),
  });
  const tdStyle = (c) => ({
    padding: '10px 12px', fontSize: 13, color: 'var(--color-ink)', borderBottom: '1px solid #f1f5f9',
    textAlign: c.who || c.text ? 'left' : 'right', whiteSpace: 'nowrap', ...(c.apart ? APART : {}),
  });
  const cellColour = (c, v) => {
    if (c.alert) return Number(v) > 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)';
    return c.tone || 'var(--color-ink)';
  };

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <StageHeader
        title="Verify Results"
        subtitle={`${currentRun?.periodLabel || ''} · Review computed payroll before sending for manager approval.`}
      />

      {status !== 'COMPUTED' && (
        <ReadOnlyNotice
          status={status}
          expected="COMPUTED"
          message={
            status === 'MANAGER_REVIEW'
              ? <>This run has already been sent for manager review.</>
              : undefined
          }
        />
      )}
      {status === 'COMPUTED' && !canActRole && (
        <ReadOnlyNotice message="Only HR and Admin can send a run for manager review." />
      )}

      {/* ── Summary Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Total Gross Earnings', value: fmtINR(totalGross), sub: `${register?.length || 0} employees` },
          { label: 'Total Deductions',     value: fmtINR(totalDed),   sub: pct(totalDed, totalGross) + ' of gross' },
          { label: 'Total Net Pay',        value: fmtINR(totalNetPay), sub: pct(totalNetPay, totalGross) + ' of gross', highlight: true },
        ].map(c => (
          <div key={c.label} style={{
            background: 'var(--color-surface)', border: `1px solid ${c.highlight ? '#86efac' : 'var(--color-hairline)'}`,
            borderRadius: 12, padding: '20px 24px',
          }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                          textTransform: 'uppercase', letterSpacing: '0.06em' }}>{c.label}</div>
            <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6,
                          color: c.highlight ? 'var(--color-success)' : 'var(--color-ink)' }}>{c.value}</div>
            <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 4 }}>{c.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Computation summary ── */}
      {compSummary && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 16 }}>
            Computation Summary
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
            {[
              { label: 'Computed',    value: compSummary.computedCount ?? '—' },
              { label: 'Failed',      value: compSummary.failedCount ?? 0,
                warn: (compSummary.failedCount ?? 0) > 0 },
              { label: 'LOP Formula', value: compSummary.lopFormulaKey?.replace(/_/g, ' ') || '—' },
              { label: 'Net Payout',  value: fmtINR(compSummary.totalNetPay) },
            ].map(c => (
              <div key={c.label} style={{
                background: 'var(--color-surface-page)', border: '1px solid var(--color-hairline)',
                borderRadius: 10, padding: '14px 16px',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                              textTransform: 'uppercase', letterSpacing: '0.05em' }}>{c.label}</div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 6,
                              color: c.warn ? 'var(--color-danger)' : 'var(--color-ink)' }}>{c.value}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── Anomalies ── */}
      <Card>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 12 }}>
          Anomalies
        </h2>
        {anomalies.length === 0 ? (
          <div style={{ background: 'var(--color-success-light)', border: '1px solid #86efac', borderRadius: 8,
                        padding: '12px 16px', color: 'var(--color-success-text)', fontSize: 14, fontWeight: 600 }}>
            ✓ No anomalies flagged for this run.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {anomalies.map((a, i) => (
              <div key={i} style={{ background: 'var(--color-warning-light)', border: '1px solid #fcd34d',
                                    borderRadius: 8, padding: '10px 14px',
                                    display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ background: 'var(--color-warning-light)', color: 'var(--color-brand-amber-deep)', fontSize: 11,
                              fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                              whiteSpace: 'nowrap', marginTop: 2 }}>
                  {(a.anomalyType || 'ANOMALY').replace(/_/g, ' ')}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-warning-text)' }}>
                    {a.employeeName} <span style={{ fontWeight: 400 }}>({a.employeeId})</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 2 }}>
                    {a.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ── Deduction compliance ── */}
      {register && register.length > 0 && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 16 }}>
            Deduction Compliance
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
            {[
              {
                label: 'PF Coverage',
                value: register.filter(r => (r.pf || 0) > 0).length + ' / ' + register.length,
                sub: 'employees with PF deducted',
                ok: true,
              },
              {
                label: 'PF Cap Applied',
                value: register.filter(r => Number(r.pf) === 1800).length,
                sub: 'employees capped at ₹1,800',
                ok: null,
              },
              {
                label: 'PT Deducted',
                value: register.filter(r => (r.professionalTax || 0) > 0).length,
                sub: 'employees with Professional Tax',
                ok: null,
              },
              {
                label: 'ESI (Policy Override)',
                value: register.every(r => (Number(r.esi) || 0) === 0) ? 'All Zero ✓' : 'Check ESI',
                sub: 'ESI = ₹0.00 per company policy',
                ok: register.every(r => (Number(r.esi) || 0) === 0),
              },
            ].map(c => (
              <div key={c.label} style={{
                background: c.ok === true ? 'var(--color-success-light)' : c.ok === false ? 'var(--color-danger-light)' : '#f8fafc',
                border: `1px solid ${c.ok === true ? '#86efac' : c.ok === false ? '#fca5a5' : 'var(--color-hairline)'}`,
                borderRadius: 10, padding: '14px 16px',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                              textTransform: 'uppercase', letterSpacing: '0.05em' }}>{c.label}</div>
                <div style={{ fontSize: 20, fontWeight: 800, marginTop: 6, color: 'var(--color-ink)' }}>{c.value}</div>
                <div style={{ fontSize: 11, color: 'var(--color-ink-muted)', marginTop: 4 }}>{c.sub}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── Payroll Register Table ── */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      marginBottom: 16 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', margin: 0 }}>
            Payroll Register
          </h2>
          <input
            placeholder="Search employee / dept…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ padding: '7px 12px', border: '1px solid var(--color-hairline)', borderRadius: 8,
                     fontSize: 13, width: 220, outline: 'none' }}
          />
        </div>

        <p style={{ fontSize: 12, color: 'var(--color-ink-muted)', margin: '-8px 0 6px' }}>
          {`Gross = Basic + HRA${hasDa ? ' + DA' : ''} + Conv + Medical + Sp Allow + Bonus + Perf. Allow + Arrears.  Total Ded. = PF + PT + ESI + TDS + LOP Amt.  Net Pay = Gross − Total Ded.`}
        </p>
        <p style={{ fontSize: 12, color: 'var(--color-ink-muted)', margin: '0 0 12px' }}>
          Employer contributions are paid by the company on top. They are not part of Gross, Total Ded. or Net Pay, and are not printed on the payslip.
        </p>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.col} onClick={() => handleSort(c.col)} style={thStyle(c)}>
                    {c.label}<SortArrow col={c.col} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, i) => {
                const rowBg = row.salaryRevised ? REVISED_ROW_BG : i % 2 === 0 ? '#fff' : '#fafafa';
                return (
                  <tr key={row.id || i} style={{ background: rowBg }}>
                    {columns.map((c) => c.who ? (
                      <td key={c.col} style={{ ...tdStyle(c), ...FROZEN, background: rowBg }}>
                        <div style={{ fontWeight: 600 }}>{row.employeeName}</div>
                        <div style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>{row.employeeId}</div>
                        <SalaryRevisedBadge revised={row.salaryRevised} block />
                      </td>
                    ) : (
                      <td key={c.col} style={{ ...tdStyle(c), color: cellColour(c, row[c.col]), fontWeight: c.strong ? 700 : 400 }}>
                        {c.text ? row[c.col] || '—' : (c.show || fmtINR)(row[c.col])}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {sortedRows.length === 0 && (
                <tr>
                  <td colSpan={columns.length} style={{ textAlign: 'center', padding: 32, color: 'var(--color-ink-muted)' }}>
                    No records found.
                  </td>
                </tr>
              )}
            </tbody>
            {sortedRows.length > 0 && (
              <tfoot>
                <tr style={{ background: 'var(--color-surface-page)', fontWeight: 700 }}>
                  {columns.map((c) => (
                    <td key={c.col} style={{ ...tdStyle(c), color: c.tone || 'var(--color-ink)',
                                             ...(c.who ? { ...FROZEN, background: 'var(--color-surface-page)' } : {}) }}>
                      {c.who ? `Totals (${sortedRows.length} employees)` : c.total ? columnTotal(sortedRows, c) : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {/* ── Send for manager review ── */}
      <Card>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 8 }}>
          Send for Manager Review
        </h2>
        <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', marginBottom: 16 }}>
          Department managers will review and approve the computed payroll for
          their teams. The run advances automatically once all departments approve.
        </p>

        <ErrBox msg={sendError} />

        {canSend && (
          <div style={{ display: 'flex', gap: 12, marginTop: sendError ? 16 : 0 }}>
            <button
              onClick={handleSendForReview}
              disabled={sending}
              style={primaryBtn(sending, 'var(--color-success)')}
            >
              {sending ? 'Sending…' : '✓ Send for Manager Review'}
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
