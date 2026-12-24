import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { formatDateTimeIST } from '../../../utils/dateTime';
import SalaryRevisedBadge from '../../../components/common/SalaryRevisedBadge';
import { StageHeader, ReadOnlyNotice, ErrBox, NoRun, Card, ConfirmDialog } from './wizardUi';
import { primaryBtn, ghostBtn, fmtINR, thStyle, tdStyle } from './wizardStyles';
import { payPeriodOf, runStatusLabel, dayAfter, dayLabel, maskId, todayText } from './runDisplay';

// The bank's reference for a payment (a NEFT batch number or UTR). Same rule the server applies.
const REFERENCE_RULE = /^[A-Za-z0-9][A-Za-z0-9 ._/#-]{0,59}$/;

const num = (v) => Number(v) || 0;

/** What each audit row says, in words: a move between two statuses, or the action's own name. */
const auditWhat = (row) => (row.fromStatus && row.toStatus
  ? `${runStatusLabel(row.fromStatus)} → ${runStatusLabel(row.toStatus)}`
  : String(row.action || '').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()));

const tile = (label, value, { highlight = false, warn = false } = {}) => (
  <div key={label} style={{
    padding: '12px 16px', borderRadius: 8,
    background: highlight ? 'var(--color-success-light)' : 'var(--color-surface-page)',
    border: `1px solid ${highlight ? '#86efac' : 'var(--color-hairline)'}`,
  }}>
    <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</p>
    <p style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 800, color: highlight ? 'var(--color-success)' : warn ? 'var(--color-danger)' : 'var(--color-ink)' }}>{value}</p>
  </div>
);

/**
 * Step 7 — Finalize (FSM: PAYMENT_INITIATED → PAID).
 * The Admin confirms the money went out (the day, and the bank's reference for it); the payslips become visible to employees
 * in their portal and the run becomes immutable. Also the cycle's outputs: the bank (NEFT) file and the PF / PT / TDS reports,
 * a payslip preview, what the run cost, and the trail of who did what. Corrections are arrears in a later cycle.
 *
 * Emailing the payslips is NOT here, on purpose: a run is worked between the 21st and the last working day of the month, but the
 * payslips go to employees on that last working day, so the send lives in Payroll Management, where it can be done on that day.
 */
export default function StagePaid() {
  const { isMobile } = useBreakpoint();
  const navigate = useNavigate();
  const { currentRun, runId, refreshRun, clearRun } = usePayrollRun();
  const { user } = useAuth();

  const [summary, setSummary]       = useState(null);
  const [register, setRegister]     = useState(null);   // payroll-register rows: the roster, the department split, the preview
  const [registerLoading, setRegisterLoading] = useState(false);
  const [audit, setAudit]           = useState(null);
  const [auditOpen, setAuditOpen]   = useState(false);
  const [next, setNext]             = useState(null);   // initiate-summary: the month that is due now
  const [error, setError]           = useState(null);
  const [busyKey, setBusyKey]       = useState(null);   // which output is downloading
  const [pdfBusyId, setPdfBusyId]   = useState(null);   // employeeId whose payslip PDF is being fetched
  const [passwords, setPasswords]   = useState(null);
  const [showPasswords, setShowPasswords] = useState(false);
  const [loadingPasswords, setLoadingPasswords] = useState(false);
  const [shownPassword, setShownPassword] = useState(null);   // the one employeeId whose password is on screen
  const [q, setQ]                   = useState('');
  const [sort, setSort]             = useState({ key: 'employeeName', dir: 'asc' });
  // confirming the payment
  const [paidOn, setPaidOn]         = useState(todayText());
  const [reference, setReference]   = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const role = user?.role?.toLowerCase();
  const isAdmin = role === 'admin';
  const status = currentRun?.status;
  const isInitiated = status === 'PAYMENT_INITIATED';
  const isPaid = status === 'PAID';
  const canAct = isInitiated && isAdmin;
  const label = currentRun?.periodLabel || '';

  useEffect(() => { if (runId) refreshRun(runId); }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!runId) return;
    api.get(`/v1/payroll/runs/${runId}/computation-summary`).then((r) => setSummary(r.data.data || null)).catch(() => {});
    api.get(`/v1/payroll/runs/${runId}/audit`).then((r) => setAudit(r.data?.data || [])).catch(() => setAudit([]));
  }, [runId, status]);

  // The roster for the preview and the department split: the same computed register the wizard trusts everywhere else.
  useEffect(() => {
    if (!runId || !(isInitiated || isPaid)) { setRegister(null); return; }
    setRegisterLoading(true);
    api.get(`/v1/payroll/runs/${runId}/payroll-register`)
      .then((r) => setRegister(r.data?.data || []))
      .catch(() => setRegister([]))
      .finally(() => setRegisterLoading(false));
  }, [runId, isInitiated, isPaid]);

  // Once the run is paid: which month is due next. The server answers "the first month not yet paid", so this can never jump
  // over one that was skipped.
  useEffect(() => {
    if (!isPaid) { setNext(null); return; }
    api.get('/v1/payroll/runs/initiate-summary').then((r) => setNext(r.data?.data || null)).catch(() => setNext(null));
  }, [isPaid, runId]);

  const { month, year } = payPeriodOf(currentRun);

  // ── Outputs ────────────────────────────────────────────────────────────────
  // Every report is for THIS run (runId), not whichever run shares the month.
  const reports = [
    { key: 'bank', label: 'Bank File (NEFT)', url: `/v1/payroll/runs/${runId}/bank-file`, file: `BankTransfer_${month}_${year}.xlsx` },
    { key: 'pf',   label: 'PF Report',  url: `/admin/reports/pf-report?month=${month}&year=${year}&runId=${runId}`,  file: `PF_${month}_${year}.xlsx` },
    { key: 'pt',   label: 'PT Report',  url: `/admin/reports/pt-report?month=${month}&year=${year}&runId=${runId}`,  file: `PT_${month}_${year}.xlsx` },
    { key: 'tds',  label: 'TDS Report', url: `/admin/reports/tds-report?month=${month}&year=${year}&runId=${runId}`, file: `TDS_${month}_${year}.xlsx` },
  ];

  const downloadBlob = async (key, url, filename, quiet = false) => {
    setBusyKey(key);
    try {
      const res = await api.get(url, { responseType: 'blob' });
      const href = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a'); a.href = href;
      a.setAttribute('download', filename);
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(href);
      if (!quiet) toast.success(`${filename} downloaded`);
      return true;
    } catch {
      toast.error(`Could not generate ${filename}. Ensure the run is processed.`);
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const downloadAll = async () => {
    let ok = 0;
    for (const r of reports) {
      if (await downloadBlob(r.key, r.url, r.file, true)) ok += 1;
      await new Promise((resolve) => setTimeout(resolve, 350));   // a gap, so the browser does not fold the downloads into one prompt
    }
    if (ok === reports.length) toast.success(`All ${ok} files downloaded`);
  };

  // View a single employee's payslip PDF (view only: nothing is emailed).
  const handleViewPdf = async (employeeId) => {
    setPdfBusyId(employeeId);
    try {
      const res = await api.get(`/employee/payslip/${employeeId}/${month}/${year}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not load this payslip PDF.');
    } finally {
      setPdfBusyId(null);
    }
  };

  // ── Payslip PDF passwords: hidden, one at a time, copy without showing ──────
  const handleTogglePasswords = async () => {
    if (showPasswords) { setShowPasswords(false); setShownPassword(null); return; }
    setLoadingPasswords(true);
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}/payslip-passwords`);
      setPasswords(r?.data?.data || []);
      setShowPasswords(true);
    } catch {
      toast.error('Could not load passwords. Ensure the run has records.');
    } finally {
      setLoadingPasswords(false);
    }
  };
  const copyPassword = async (p) => {
    try {
      await navigator.clipboard.writeText(p.password);
      toast.success(`Password for ${p.name} copied`);
    } catch {
      toast.error('Could not copy. Use Show instead.');
    }
  };

  // ── Confirm payment: PAYMENT_INITIATED → PAID (terminal) ───────────────────
  const refText = reference.trim();
  const dateProblem = !paidOn ? 'Choose the payment date.'
    : paidOn > todayText() ? 'The payment date cannot be in the future.'
    : currentRun?.cycleEnd && paidOn < currentRun.cycleEnd ? `The payment date cannot be before the pay cycle ended (${currentRun.cycleEnd}).`
    : null;
  const refProblem = !refText ? 'Enter the bank reference (NEFT batch number or UTR).'
    : !REFERENCE_RULE.test(refText) ? 'Use letters, numbers, spaces and . _ / # - only, up to 60 characters.'
    : null;
  const payProblem = dateProblem || refProblem;

  const handleConfirmPaid = async () => {
    if (!canAct || payProblem) return;
    setConfirming(true);
    setError(null);
    try {
      await api.post(`/v1/payroll/runs/${runId}/mark-paid`, { paymentDate: paidOn, paymentReference: refText });
      setConfirmOpen(false);
      await refreshRun(runId);
      toast.success('Run marked PAID — payslips are now visible to employees in their portal.');
    } catch (e) {
      setConfirmOpen(false);
      // the server's own sentence (a month held back, a bad date), not axios's "Request failed with status code 409"
      setError(e.response?.data?.message || e.message || 'Failed to mark the run as paid.');
      // 409: the run has moved since this page loaded (a second click, another tab, another user). Show where it is now, so the
      // step that no longer applies is replaced by the one that does, instead of leaving this page offering it again.
      if (e.response?.status === 409) { try { await refreshRun(runId); } catch { /* the sentence above already says what happened */ } }
    } finally {
      setConfirming(false);
    }
  };

  const handleCloseRun = () => { clearRun(); navigate('/admin/payroll'); };
  const handleNextMonth = () => { clearRun(); navigate('/admin/payroll/run/initiate'); };

  // ── Derived views ──────────────────────────────────────────────────────────
  const rows = useMemo(() => register || [], [register]);
  const byDepartment = useMemo(() => {
    const m = new Map();
    for (const r of rows) {
      const d = r.department || 'Unassigned';
      const cur = m.get(d) || { department: d, people: 0, gross: 0, deductions: 0, net: 0 };
      cur.people += 1; cur.gross += num(r.grossEarnings); cur.deductions += num(r.totalDeductions); cur.net += num(r.netPay);
      m.set(d, cur);
    }
    return [...m.values()].sort((a, b) => a.department.localeCompare(b.department));
  }, [rows]);
  const totalLop = rows.reduce((t, r) => t + num(r.lopDays), 0);
  const noPf = rows.filter((r) => !(num(r.pf) > 0));
  const employerCost = summary ? num(summary.totalEmployerPf) + num(summary.totalEmployerEsi) : 0;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle
      ? rows.filter((r) => `${r.employeeId} ${r.employeeName} ${r.department || ''}`.toLowerCase().includes(needle))
      : rows.slice();
    const dir = sort.dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      return (typeof x === 'string' || typeof y === 'string'
        ? String(x ?? '').localeCompare(String(y ?? ''))
        : num(x) - num(y)) * dir;
    });
  }, [rows, q, sort]);
  const sortBy = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  const arrow = (key) => (sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '');
  const sortTh = (key, text, align = 'left') => (
    <th style={{ ...thStyle, textAlign: align }} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => sortBy(key)}
        style={{ all: 'unset', cursor: 'pointer', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: 11 }}>
        {text}{arrow(key)}
      </button>
    </th>
  );

  if (!runId) return <NoRun />;

  const due = next && !next.nothingOpenYet && next.periodLabel && next.periodLabel !== label ? next : null;
  const sendDate = currentRun?.payDate ? dayLabel(currentRun.payDate) : null;

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <StageHeader title="Finalize Payroll" subtitle={`${label} · Confirm the payment, check the outputs and close the run.`} />

      {!isAdmin && !isPaid && <ReadOnlyNotice message="Only Admin can confirm payment and close the run." />}
      {isAdmin && !isInitiated && !isPaid && (
        <ReadOnlyNotice message={<>This step opens once payment is initiated in Step 6 — the run is currently <strong>{runStatusLabel(status)}</strong>.</>} />
      )}

      {/* ── Terminal / locked banner ── */}
      {isPaid && (
        <div style={{ background: 'var(--color-success-light)', border: '2px solid #86efac', borderRadius: 12, padding: 28, textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 40, marginBottom: 10 }}>🔒</div>
          <h2 style={{ color: 'var(--color-success-text)', margin: '0 0 8px' }}>Payroll Run Finalized — PAID</h2>
          {(currentRun?.paymentDate || currentRun?.paymentReference) && (
            <p data-testid="payment-details" style={{ color: 'var(--color-success-text)', fontWeight: 700, fontSize: 14, margin: '0 0 8px' }}>
              {currentRun.paymentDate ? `Paid on ${dayLabel(currentRun.paymentDate)}` : 'Paid'}
              {currentRun.paymentReference ? ` · Bank reference ${currentRun.paymentReference}` : ''}
            </p>
          )}
          <p style={{ color: 'var(--color-success)', fontSize: 14, margin: 0, lineHeight: 1.6 }}>
            {label} is complete and cannot be changed. Employees can already see their payslips in their portal. Emailing them out
            is done from <strong>Payroll Management → Send Payslips</strong> on the last working day of the month
            {sendDate ? <> — <strong>{sendDate}</strong> for this run</> : null}. Corrections can only be made as arrears in a later cycle.
          </p>
        </div>
      )}

      {/* ── Run summary ── */}
      <Card>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 16 }}>Run Summary</h2>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '14px 32px' }}>
          {[
            tile('Period', label || '—'),
            tile('Status', runStatusLabel(status)),
            tile('Cycle', currentRun?.cycleStart && currentRun?.cycleEnd ? `${currentRun.cycleStart} → ${currentRun.cycleEnd}` : '—'),
            tile('Pay Date', currentRun?.payDate || '—'),
            tile('Employees Paid', summary?.computedCount ?? '—'),
            tile('Total Net Payout', summary ? fmtINR(summary.totalNetPay) : '—', { highlight: true }),
          ]}
        </div>

        {summary && (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)', gap: 12, marginTop: 16 }}>
            {[
              tile('Gross Earnings', fmtINR(summary.totalGrossEarnings)),
              tile('Total Deductions', fmtINR(summary.totalDeductions)),
              tile('Employer PF + ESI', fmtINR(employerCost)),
              tile('Cost to Company', fmtINR(num(summary.totalGrossEarnings) + employerCost)),
              tile('Total LOP Days', register ? totalLop : '—', { warn: totalLop > 0 }),
              tile('Payslips Generated', `${summary.payslipsGenerated ?? 0} of ${summary.computedCount ?? 0}`),
            ]}
          </div>
        )}

        {byDepartment.length > 0 && (
          <div style={{ marginTop: 18, border: '1px solid var(--color-hairline)', borderRadius: 10, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <caption style={{ captionSide: 'top', textAlign: 'left', padding: '10px 12px', fontSize: 12, fontWeight: 700, color: 'var(--color-ink-muted)' }}>
                  By department
                </caption>
                <thead>
                  <tr>
                    {['Department', 'Employees', 'Gross', 'Deductions', 'Net pay'].map((h, i) => (
                      <th key={h} style={{ ...thStyle, textAlign: i === 0 ? 'left' : 'right' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {byDepartment.map((d) => (
                    <tr key={d.department}>
                      <td style={tdStyle}>{d.department}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{d.people}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtINR(d.gross)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtINR(d.deductions)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>{fmtINR(d.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* ── Cycle outputs ── */}
      {(isInitiated || isPaid) && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 8 }}>Outputs &amp; Statutory Reports</h2>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', marginBottom: 16 }}>
            Download the bank (NEFT) file and the PF / PT / TDS reports for {label}. They are built from this run only.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 12, marginBottom: 12 }}>
            {reports.map((r) => (
              <button key={r.key} onClick={() => downloadBlob(r.key, r.url, r.file)} disabled={busyKey !== null}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: 9,
                  cursor: busyKey === r.key ? 'wait' : 'pointer', background: 'var(--color-surface-page)',
                  border: '1px solid var(--color-hairline)', fontSize: 14, fontWeight: 600, color: 'var(--color-ink)',
                }}>
                <span>{r.label}</span>
                <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>{busyKey === r.key ? '…' : '⬇ xlsx'}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={downloadAll} disabled={busyKey !== null} style={{ ...ghostBtn(), marginBottom: 14 }}>
            ⬇ Download all 4 files
          </button>

          {noPf.length > 0 && register && (
            <p data-testid="pf-note" style={{ fontSize: 12.5, color: 'var(--color-ink-muted)', margin: '0 0 14px', lineHeight: 1.5 }}>
              Not in the PF report (no PF was deducted this month):{' '}
              <strong style={{ color: 'var(--color-ink)' }}>
                {noPf.length <= 8 ? noPf.map((r) => r.employeeName).join(', ') : `${noPf.length} employees`}
              </strong>. An intern, for one, is outside PF unless the company has opted them in.
            </p>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button onClick={handleTogglePasswords} disabled={loadingPasswords}
              style={{ ...primaryBtn(loadingPasswords, '#7c3aed'), background: showPasswords ? '#7c3aed' : '#ede9fe', color: showPasswords ? '#fff' : '#5b21b6', border: '1.5px solid #7c3aed' }}>
              {loadingPasswords ? 'Loading…' : showPasswords ? '🔐 Hide payslip passwords' : '🔐 Payslip PDF passwords'}
            </button>
          </div>

          {showPasswords && passwords !== null && (
            <div style={{ marginTop: 18, border: '1.5px solid #e9d5ff', borderRadius: 12, overflow: 'hidden' }}>
              <div style={{ background: '#f5f3ff', padding: '12px 18px', borderBottom: '1px solid #e9d5ff' }}>
                <div style={{ fontWeight: 700, color: '#4c1d95', fontSize: 14 }}>Payslip PDF passwords</div>
                <div style={{ fontSize: 11.5, color: '#7c3aed', lineHeight: 1.5 }}>
                  Hidden by default. Copy one to share it with that employee, or show one at a time. The password is the PAN in
                  capitals (the employee ID if there is no PAN).
                </div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>{['Employee ID', 'Name', 'Password', ''].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {passwords.map((p) => (
                      <tr key={p.employeeId}>
                        <td style={{ ...tdStyle, fontWeight: 600 }}>{p.employeeId}</td>
                        <td style={tdStyle}>{p.name}</td>
                        <td style={tdStyle}>
                          <code style={{ background: '#f3e8ff', color: '#6d28d9', padding: '3px 10px', borderRadius: 6, fontWeight: 700, letterSpacing: '0.05em' }}>
                            {shownPassword === p.employeeId ? p.password : maskId(p.password)}
                          </code>
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button type="button" onClick={() => setShownPassword(shownPassword === p.employeeId ? null : p.employeeId)}
                            aria-label={`${shownPassword === p.employeeId ? 'Hide' : 'Show'} the password for ${p.name}`}
                            style={{ ...ghostBtn(), padding: '5px 12px', fontSize: 12, marginRight: 6 }}>
                            {shownPassword === p.employeeId ? 'Hide' : 'Show'}
                          </button>
                          <button type="button" onClick={() => copyPassword(p)} aria-label={`Copy the password for ${p.name}`}
                            style={{ ...ghostBtn(), padding: '5px 12px', fontSize: 12 }}>
                            Copy
                          </button>
                        </td>
                      </tr>
                    ))}
                    {passwords.length === 0 && (
                      <tr><td colSpan={4} style={{ padding: '18px 16px', textAlign: 'center', color: '#9ca3af' }}>No employee records found in this run.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ── Preview payslips ── */}
      {(isInitiated || isPaid) && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 8 }}>Preview Payslips</h2>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', marginBottom: 12 }}>
            Open an employee's payslip PDF to check it before it goes out. View only: nothing is emailed from here.
          </p>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search employees"
            placeholder="Search by name, ID or department"
            style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', fontSize: 13.5, border: '1px solid var(--color-hairline)', borderRadius: 8, marginBottom: 12, fontFamily: 'inherit' }} />

          {registerLoading ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-ink-muted)', fontSize: 13 }}>Loading payslip roster…</div>
          ) : (
            <div style={{ border: '1px solid var(--color-hairline)', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>
                      {sortTh('employeeId', 'Employee ID')}
                      {sortTh('employeeName', 'Name')}
                      {sortTh('department', 'Department')}
                      {sortTh('lopDays', 'LOP', 'right')}
                      {sortTh('grossEarnings', 'Gross', 'right')}
                      {sortTh('netPay', 'Net Pay', 'right')}
                      <th style={thStyle} />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.employeeId}>
                        <td style={{ ...tdStyle, color: 'var(--color-ink-muted)', fontFamily: 'monospace', fontSize: 12 }}>{r.employeeId}</td>
                        <td style={{ ...tdStyle, fontWeight: 600 }}>
                          {r.employeeName}
                          <SalaryRevisedBadge revised={r.salaryRevised} block />
                        </td>
                        <td style={{ ...tdStyle, color: 'var(--color-ink-muted)' }}>{r.department || '—'}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: num(r.lopDays) > 0 ? 'var(--color-danger)' : 'var(--color-ink-muted)' }}>{num(r.lopDays)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>{fmtINR(r.grossEarnings)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>{fmtINR(r.netPay)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>
                          <button onClick={() => handleViewPdf(r.employeeId)} disabled={pdfBusyId === r.employeeId}
                            style={{ padding: '6px 14px', borderRadius: 8, cursor: pdfBusyId === r.employeeId ? 'wait' : 'pointer', background: 'var(--color-primary)', color: '#fff', border: 'none', fontSize: 12.5, fontWeight: 700 }}>
                            {pdfBusyId === r.employeeId ? 'Opening…' : '📄 View PDF'}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {shown.length === 0 && (
                      <tr><td colSpan={7} style={{ padding: '18px 16px', textAlign: 'center', color: 'var(--color-ink-muted)' }}>
                        {rows.length === 0 ? 'No employee records found in this run.' : 'No one matches that search.'}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ── Confirm payment ── */}
      {!isPaid && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 8 }}>Confirm Payment &amp; Close Run</h2>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', marginBottom: 16, lineHeight: 1.6 }}>
            Once the bank transfer has gone out, record the day it was paid and the bank's reference for it, then mark the run
            <strong> PAID</strong>. Payslips then appear in the employees' portal and the run is locked for good. Emailing the
            payslips is separate and happens on the last working day, from Payroll Management.
          </p>

          {canAct && (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 2fr', gap: 14, marginBottom: 14 }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-ink)' }}>
                Payment date
                <input type="date" value={paidOn} min={currentRun?.cycleEnd || undefined} max={todayText()}
                  onChange={(e) => setPaidOn(e.target.value)} aria-invalid={Boolean(dateProblem)}
                  style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '9px 12px', fontSize: 14, border: '1px solid var(--color-hairline)', borderRadius: 8, fontFamily: 'inherit' }} />
              </label>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-ink)' }}>
                Bank reference (NEFT batch number or UTR)
                <input type="text" value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. HDFCN26083100123" aria-invalid={Boolean(refProblem)}
                  style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '9px 12px', fontSize: 14, border: '1px solid var(--color-hairline)', borderRadius: 8, fontFamily: 'inherit' }} />
              </label>
            </div>
          )}
          {canAct && payProblem && (reference.length > 0 || dateProblem) && (
            <p role="alert" data-testid="pay-problem" style={{ fontSize: 12.5, color: 'var(--color-danger)', margin: '0 0 12px' }}>{payProblem}</p>
          )}

          <ErrBox msg={error} />

          <div style={{ display: 'flex', gap: 12, marginTop: error ? 16 : 0 }}>
            {canAct && (
              <button onClick={() => setConfirmOpen(true)} disabled={confirming || Boolean(payProblem)}
                style={primaryBtn(confirming || Boolean(payProblem), 'var(--color-success)')}>
                ✓ Confirm Payment — Mark PAID
              </button>
            )}
          </div>
        </Card>
      )}

      {confirmOpen && (
        <ConfirmDialog title={`Mark ${label} as PAID?`} confirmLabel="Yes, mark PAID" busy={confirming}
          onConfirm={handleConfirmPaid} onCancel={() => setConfirmOpen(false)}>
          <p style={{ margin: '0 0 10px' }}>
            Paid on <strong>{dayLabel(paidOn)}</strong>, bank reference <strong>{refText}</strong>
            {summary ? <>, <strong>{fmtINR(summary.totalNetPay)}</strong> to <strong>{summary.computedCount}</strong> employees</> : null}.
          </p>
          <p style={{ margin: 0 }}>
            This is final: the run cannot be changed afterwards and the payslips become visible to employees in their portal.
          </p>
        </ConfirmDialog>
      )}

      {/* ── After PAID: the month that is due next, never one further on ── */}
      {isPaid && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 8 }}>Next payroll</h2>
          {due ? (
            <>
              <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 14px', lineHeight: 1.6 }}>
                Months are paid in order. <strong style={{ color: 'var(--color-ink)' }}>{due.periodLabel}</strong> is the next one
                owed (cycle {due.cycleStart} → {due.cycleEnd}); nothing after it can be started before it is paid.
              </p>
              <button onClick={handleNextMonth} style={primaryBtn(false)}>Continue to {due.periodLabel} →</button>
            </>
          ) : next && next.nothingOpenYet ? (
            <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0, lineHeight: 1.6 }}>
              Everything up to {next.periodLabel} is paid. The next payroll opens on{' '}
              <strong style={{ color: 'var(--color-ink)' }}>{dayAfter(next.cycleEnd) || '—'}</strong>.
            </p>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>Checking which month is due next…</p>
          )}
        </Card>
      )}

      {/* ── Who did what, and when ── */}
      {audit && audit.length > 0 && (
        <Card>
          <button type="button" onClick={() => setAuditOpen((o) => !o)} aria-expanded={auditOpen}
            style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700, color: 'var(--color-ink)' }}>
            <span aria-hidden="true">{auditOpen ? '▾' : '▸'}</span> Audit trail ({audit.length})
          </button>
          {auditOpen && (
            <div style={{ marginTop: 14, border: '1px solid var(--color-hairline)', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                  <thead><tr>{['When', 'Who', 'What', 'Note'].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
                  <tbody>
                    {audit.slice().sort((a, b) => String(a.performedAt).localeCompare(String(b.performedAt))).map((row, i) => (
                      <tr key={row.id ?? i}>
                        <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{formatDateTimeIST(row.performedAt) || '—'}</td>
                        <td style={tdStyle}>{row.performedBy || 'system'}</td>
                        <td style={tdStyle}>{auditWhat(row)}</td>
                        <td style={{ ...tdStyle, color: 'var(--color-ink-muted)', maxWidth: 260, overflowWrap: 'anywhere' }} title={row.notes || row.remarks || undefined}>
                          {String(row.notes || row.remarks || '—').slice(0, 140)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}

      {isPaid && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button onClick={handleCloseRun} style={ghostBtn()}>Close Run → Back to Payroll</button>
        </div>
      )}
    </div>
  );
}
