import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { toast } from 'sonner';
import { usePayrollRun } from '../../../context/PayrollRunContext';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { StageHeader, ReadOnlyNotice, ErrBox, NoRun, Card, ConfirmDialog } from './wizardUi';
import { primaryBtn, fmtINR } from './wizardStyles';
import { payPeriodOf, runStatusLabel } from './runDisplay';

/**
 * Stage 6 — Payment (FSM: APPROVED → PAYMENT_INITIATED).
 * Admin validates/downloads the bank (NEFT) file and initiates payment.
 * Initiating payment generates the bank file and payslip PDFs server-side.
 */
export default function StagePayment() {
    const { isMobile } = useBreakpoint();
  const navigate = useNavigate();
  const { currentRun, runId, refreshRun, transitionStatus } = usePayrollRun();
  const { user } = useAuth();

  const [summary, setSummary]         = useState(null);
  const [bankIssues, setBankIssues]   = useState([]);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded]   = useState(false);
  const [initiating, setInitiating]   = useState(false);
  const [error, setError]             = useState(null);
  const [confirmOpen, setConfirmOpen]  = useState(false);
  // Bank-detail problems are a warning, but paying past one has to be a decision, not an accident.
  const [ackBank, setAckBank]          = useState(false);
  const [genBusy, setGenBusy]          = useState(false);
  const [genError, setGenError]        = useState(null);

  const role = user?.role?.toLowerCase();
  const isAdmin = role === 'admin';
  const status = currentRun?.status;
  const isApproved = status === 'APPROVED';
  const canAct = isApproved && isAdmin;

  const { month, year } = payPeriodOf(currentRun);

  useEffect(() => {
    if (runId) refreshRun(runId);
  }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSummary = () => api.get(`/v1/payroll/runs/${runId}/computation-summary`)
    .then(r => setSummary(r.data.data || null))
    .catch(() => {});
  useEffect(() => {
    if (runId) loadSummary();
  }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Surfaces BankFileService.validateBankDetailsForRun — previously written but never
  // called from any screen, so an employee with no matching Employee record (or missing
  // bank details) was silently excluded from the downloaded file with zero warning, while
  // the Payout Summary card above still counted them: the file's own TOTAL came in lower
  // than "Total Payable to Bank" with no way to tell why. Non-blocking: still lets Admin
  // download while chasing down one or two stragglers.
  useEffect(() => {
    if (!runId) return;
    api.get(`/v1/payroll/runs/${runId}/bank-file/validate`)
      .then(r => setBankIssues(r.data.data || []))
      .catch(() => {});
  }, [runId]);

  // ── Bank file download — run-scoped, built from the computed register ──────
  // Uses the per-run register so it is correct as soon as the run is APPROVED,
  // independent of whether payslip PDFs have been generated yet.
  const handleBankDownload = async () => {
    setDownloading(true);
    try {
      const res = await api.get(
        `/v1/payroll/runs/${runId}/bank-file`,
        { responseType: 'blob' }
      );
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a'); a.href = url;
      a.setAttribute('download', `BankTransfer_${month}_${year}.xlsx`);
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      setDownloaded(true);
      toast.success('Bank file downloaded');
    } catch {
      toast.error('Bank file download failed — ensure the run is approved.');
    } finally {
      setDownloading(false);
    }
  };

  // ── Initiate payment: APPROVED → PAYMENT_INITIATED ─────────────────────────
  // Payment moves first: that is the step that can be refused (a month held back by an unpaid earlier one, a role, a status), and
  // payslips must not be made for a run that then cannot move. Generating them is safe on a run that is already
  // PAYMENT_INITIATED, and can be repeated, so a failure there is retried from the card below rather than lost.
  const generatePayslips = async () => {
    const gen = await api.post(`/v1/payroll/runs/${runId}/generate-payslips`);
    return gen?.data?.data || gen?.data || {};
  };

  const handleInitiatePayment = async () => {
    if (!canAct) return;
    setInitiating(true);
    setError(null);
    setGenError(null);
    try {
      await transitionStatus('PAYMENT_INITIATED');
    } catch (e) {
      setConfirmOpen(false);
      setError(e.response?.data?.message || e.message || 'Failed to initiate payment.');
      setInitiating(false);
      return;
    }
    setConfirmOpen(false);
    try {
      const batch = await generatePayslips();
      toast.success(`Payment initiated — ${batch.generated ?? 0} payslip(s) generated and the bank file is ready.`);
      navigate('/admin/payroll/run/paid');
    } catch (e) {
      // the run IS initiated; only the payslips are missing, and the card below offers the retry
      setGenError(e.response?.data?.message || e.message || 'Payslips could not be generated.');
      loadSummary();
    } finally {
      setInitiating(false);
    }
  };

  const handleRetryGenerate = async () => {
    setGenBusy(true);
    setGenError(null);
    try {
      const batch = await generatePayslips();
      toast.success(`${batch.generated ?? 0} payslip(s) generated.`);
      await loadSummary();
    } catch (e) {
      setGenError(e.response?.data?.message || e.message || 'Payslips could not be generated.');
    } finally {
      setGenBusy(false);
    }
  };

  const payslipsDone = summary && summary.computedCount > 0 && summary.payslipsGenerated >= summary.computedCount;

  if (!runId) return <NoRun />;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <StageHeader
        title="Payment"
        subtitle={`${currentRun?.periodLabel || ''} · Validate the bank file and initiate payment.`}
      />

      {!isAdmin && <ReadOnlyNotice message="Only Admin can initiate payment." />}
      {isAdmin && !isApproved && (
        <ReadOnlyNotice
          message={
            status === 'PAYMENT_INITIATED' || status === 'PAID'
              ? <>Payment has already been initiated for this run.</>
              : <>This step opens once every department has approved in Step 5 — the run is currently <strong>{runStatusLabel(status)}</strong>.</>
          }
        />
      )}

      {/* ── Payout summary ── */}
      {summary && (
        <Card>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 16 }}>
            Payout Summary
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: 14 }}>
            {[
              { label: 'Employees', value: summary.computedCount ?? '—' },
              { label: 'Total Net Pay', value: fmtINR(summary.totalNetPay) },
              // Payable to bank = Total Net Pay. Kept as its own figure (not just an
              // alias of Total Net Pay above) since it's what the downloaded bank file
              // totals — see ComputationSummaryDTO.totalPayable / BankFileService.
              { label: 'Total Payable to Bank', value: fmtINR(summary.totalPayable), highlight: true },
              { label: 'Pay Date', value: currentRun?.payDate || '—' },
            ].map(c => (
              <div key={c.label} style={{
                background: c.highlight ? 'var(--color-success-light)' : '#f8fafc',
                border: `1px solid ${c.highlight ? '#86efac' : 'var(--color-hairline)'}`,
                borderRadius: 10, padding: '14px 16px',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)',
                              textTransform: 'uppercase', letterSpacing: '0.05em' }}>{c.label}</div>
                <div style={{ fontSize: 20, fontWeight: 800, marginTop: 6,
                              color: c.highlight ? 'var(--color-success)' : 'var(--color-ink)' }}>{c.value}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* ── Bank file card ── */}
        <Card style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 18 }}>🏦</span>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-ink)' }}>Bank File (NEFT)</span>
            {downloaded && (
              <span style={{
                marginLeft: 'auto', background: '#ecfeff', color: '#0e7490',
                border: '1px solid #a5f3fc', borderRadius: 999,
                padding: '2px 10px', fontSize: 11, fontWeight: 700,
              }}>↓ Downloaded</span>
            )}
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 14px' }}>
            Download and validate the NEFT transfer file for {month} {year} before
            initiating payment. One row per employee with account number and net pay.
          </p>
          {bankIssues.length > 0 && (
            <div style={{
              fontSize: 12, color: 'var(--color-warning-text)', background: 'var(--color-warning-light)',
              border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 14px', marginBottom: 14,
            }}>
              <strong>{bankIssues.length} issue{bankIssues.length > 1 ? 's' : ''} found</strong> with
              employee/bank details for this run. An employee with no matching employee record is
              excluded from the file's TOTAL (and flagged inside it); other issues below still need
              manual correction before the affected employee can be paid via this file.
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {bankIssues.map((msg, i) => <li key={i}>{msg}</li>)}
              </ul>
            </div>
          )}
          <div style={{ fontSize: 13, color: 'var(--color-ink-muted)', background: 'var(--color-surface-page)', borderRadius: 8,
                        padding: '10px 14px', marginBottom: 16 }}>
            <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>
              BankTransfer_{month}_{year}.xlsx
            </span>
          </div>
          <button
            onClick={handleBankDownload}
            disabled={downloading || (!isApproved && status !== 'PAYMENT_INITIATED' && status !== 'PAID')}
            style={primaryBtn(downloading || (!isApproved && status !== 'PAYMENT_INITIATED' && status !== 'PAID'), '#0891b2')}
          >
            {downloading ? 'Generating…' : downloaded ? '✓ Download Again' : '⬇ Download Bank File'}
          </button>
        </Card>

        {/* ── Payslips card ── */}
        <Card style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 18 }}>🧾</span>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-ink)' }}>Payslip PDFs</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 14px' }}>
            Payslip PDFs are generated automatically when payment is initiated.
            They are published to employees only after the run is marked{' '}
            <strong>Paid</strong> in the final step (Finalize).
          </p>
          {(() => {
            const initiated = status === 'PAYMENT_INITIATED' || status === 'PAID';
            const good = initiated && payslipsDone;
            const missing = initiated && summary && !payslipsDone;
            return (
              <div data-testid="payslip-status" style={{
                background: good ? 'var(--color-success-light)' : missing ? 'var(--color-warning-light)' : '#f8fafc',
                border: `1px solid ${good ? '#86efac' : missing ? '#fcd34d' : 'var(--color-hairline)'}`,
                borderRadius: 8, padding: '10px 14px', fontSize: 13, fontWeight: 600,
                color: good ? 'var(--color-success-text)' : missing ? 'var(--color-warning-text)' : 'var(--color-ink-muted)',
              }}>
                {good && `✓ ${summary.payslipsGenerated} of ${summary.computedCount} payslips generated`}
                {missing && `⚠ ${summary.payslipsGenerated} of ${summary.computedCount} payslips generated`}
                {!good && !missing && (initiated ? '○ Checking…' : '○ Pending — will start when payment is initiated')}
                {missing && isAdmin && (
                  <div style={{ marginTop: 8 }}>
                    {genError && <div role="alert" style={{ fontWeight: 500, marginBottom: 6 }}>{genError}</div>}
                    <button type="button" onClick={handleRetryGenerate} disabled={genBusy}
                      style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid #f59e0b', background: '#fff', color: 'var(--color-warning-text)', fontWeight: 700, fontSize: 12.5, cursor: genBusy ? 'wait' : 'pointer' }}>
                      {genBusy ? 'Generating…' : 'Generate the missing payslips'}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </Card>
      </div>

      {/* ── Initiate payment ── */}
      <Card>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)', marginTop: 0, marginBottom: 8 }}>
          Initiate Payment
        </h2>
        <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', marginBottom: 16 }}>
          Moves the run to <strong>Payment initiated</strong>: the bank (NEFT) file is
          finalized and payslip PDFs are generated. The transition is audited.
        </p>

        <ErrBox msg={error} />

        {canAct && bankIssues.length > 0 && (
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, margin: '12px 0', color: 'var(--color-warning-text)' }}>
            <input type="checkbox" checked={ackBank} onChange={(e) => setAckBank(e.target.checked)} style={{ marginTop: 3 }} />
            <span>I have read the {bankIssues.length} bank detail issue{bankIssues.length > 1 ? 's' : ''} above and still want to initiate
              payment (the people affected will not be paid through this file).</span>
          </label>
        )}

        <div style={{ display: 'flex', gap: 12, marginTop: error ? 16 : 0 }}>
          {canAct ? (
            <button
              onClick={() => setConfirmOpen(true)}
              disabled={initiating || (bankIssues.length > 0 && !ackBank)}
              style={primaryBtn(initiating || (bankIssues.length > 0 && !ackBank), 'var(--color-success)')}
            >
              {initiating ? 'Initiating…' : '💸 Initiate Payment'}
            </button>
          ) : (status === 'PAYMENT_INITIATED' || status === 'PAID') ? null : (
            <span style={{ fontSize: 13, color: 'var(--color-ink-muted)', alignSelf: 'center' }}>
              Payment can be initiated by Admin once the run is approved.
            </span>
          )}
        </div>
      </Card>

      {confirmOpen && (
        <ConfirmDialog title={`Initiate payment for ${currentRun?.periodLabel}?`} confirmLabel="Yes, initiate payment" busy={initiating}
          onConfirm={handleInitiatePayment} onCancel={() => setConfirmOpen(false)}>
          <p style={{ margin: '0 0 10px' }}>
            This freezes the bank (NEFT) file and generates the payslip PDFs
            {summary ? <> for <strong>{summary.computedCount}</strong> employees, <strong>{fmtINR(summary.totalPayable)}</strong> in all</> : null}.
          </p>
          <p style={{ margin: 0 }}>Payslips reach employees only when you mark the run PAID in the next step.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
