import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import NoteField from '../../components/common/NoteField';
import { Badge, Button, C, PageHeader } from '../../components/ui-kit';
import { formatINR } from '../../utils/formatINR';
import { probationLabel } from '../../utils/employmentPeriods';
import { formatDateTimeIST } from '../../utils/dateTime';
import { wrapText } from '../../utils/textLimits';
import ProbationExceptions from './ProbationExceptions';
import {
  announceCompensationQueueChange, arrearsWithSkipped, joinMonths, ordinal, relatesText, requestStatus, requestTypeLabel,
} from '../../utils/compensation';

const STATUS_TABS = [
  { id: 'PENDING', label: 'Waiting' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'APPLIED', label: 'In a run' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'all', label: 'All' },
];

const KIND_OPTIONS = [
  { id: 'all', label: 'Everything' },
  { id: 'INCREMENT', label: 'Raises' },
  { id: 'BONUS', label: 'Bonus' },
  { id: 'PERFORMANCE_ALLOWANCE', label: 'Performance allowance' },
  { id: 'ARREARS', label: 'Arrears' },
];

const mono = { fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontVariantNumeric: 'tabular-nums' };
const paise = (v) => formatINR(v, { paise: Number(v) % 1 !== 0 });

/**
 * What this queue works under: EVERY request comes here, whatever its size, and a manager can only ask for what the pay structure
 * allows. The structure itself is folded away (the cards say what applies to each request); it says so when it is still the starting
 * structure, because then nobody at the company has chosen it, and who last changed it, when and why.
 */
function StructureLine({ structure }) {
  const cell = { padding: '6px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '0.82rem', verticalAlign: 'top' };
  return (
    <div data-testid="structure-line" style={{ margin: '-4px 0 16px', fontSize: '0.82rem', lineHeight: 1.55, color: C.muted, maxWidth: 820 }}>
      <p style={{ margin: 0 }}>
        Every request a manager makes comes to you, whatever its size. A manager can only ask for what the pay structure allows: each kind of
        pay has its own least, most and times a year, and a request outside them never reaches you.
        {!structure.reviewed && (
          <span data-testid="structure-starting-note" style={{ color: C.amberDeep, fontWeight: 600 }}>
            {' '}This is the system&apos;s starting structure for an IT company; Admin has not adopted it as the company&apos;s own yet
            (Settings &rsaquo; Payroll).
          </span>
        )}
        {structure.lastChange && (
          <span data-testid="structure-last-change">
            {' '}Last changed {formatDateTimeIST(structure.lastChange.at)} by {structure.lastChange.by}
            {structure.lastChange.reason ? <>: <span style={wrapText}>&ldquo;{structure.lastChange.reason}&rdquo;</span></> : '.'}
          </span>
        )}
      </p>
      <details data-testid="structure-details" style={{ marginTop: 6 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700, color: C.text }}>Show the pay structure</summary>
        <div style={{ overflowX: 'auto', marginTop: 6 }}>
          <table style={{ borderCollapse: 'collapse', minWidth: 480 }}>
            <tbody>
              {structure.types.map((t) => (
                <tr key={t.code}>
                  <td style={{ ...cell, fontWeight: 600, color: C.text }}>{t.label}</td>
                  <td style={{ ...cell, whiteSpace: 'nowrap' }}>{t.manual ? t.rangeText : 'worked out by the system'}</td>
                  <td style={{ ...cell, whiteSpace: 'nowrap' }}>{t.limitText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

// What the request is, in one line.
function Summary({ r }) {
  if (r.kind === 'INCREMENT' && r.conversion) {
    return (
      <span>
        {r.oldDesignation || 'Intern'} → <b>{r.newDesignation}</b> · <span style={mono}>{formatINR(r.oldMonthlyGross)}</span> →{' '}
        <span style={mono}>{formatINR(r.newMonthlyGross)}</span> a month{' '}
        <b style={{ color: C.green }}>(+<span style={mono}>{formatINR(r.monthlyIncrease)}</span>)</b>, CTC{' '}
        <span style={mono}>{formatINR(r.oldAnnualCtc)}</span> → <span style={mono}>{formatINR(r.newAnnualCtc)}</span> a year, from{' '}
        {r.payMonth} pay
        {r.probationMonths != null && (
          <> · {Number(r.probationMonths) === 0 ? 'no probation' : `then ${probationLabel(r.probationMonths)} on probation`}</>
        )}
      </span>
    );
  }
  if (r.kind === 'INCREMENT') {
    return (
      <span>
        <span style={mono}>{formatINR(r.oldAnnualCtc)}</span> → <span style={mono}>{formatINR(r.newAnnualCtc)}</span> a year{' '}
        <b style={{ color: C.green }}>(+{r.incrementPct}%, <span style={mono}>{formatINR(r.monthlyIncrease)}</span> a month)</b>{' '}
        from {r.payMonth} pay
      </span>
    );
  }
  const relates = relatesText(r);
  return (
    <span>
      <span style={mono}>{paise(r.amount)}</span> in {r.payMonth} pay
      {relates ? <>, for the salary of {relates} that was skipped</> : null}
    </span>
  );
}

/** The arrears of a raise split by the financial year of the month each part is for, with what is for an earlier year than the pay month's. */
function ByYear({ split, payYear, payMonth }) {
  if (!split.byYear.length) return null;
  return (
    <div data-testid="arrears-by-year">
      By financial year: {split.byYear.map((y, i) => (
        <span key={y.financialYear}>
          {i > 0 ? '; ' : ''}{y.financialYear} <b style={mono}>{formatINR(y.amount)}</b>{y.earlierYear ? ' (an earlier year)' : ''}
        </span>
      ))}. They are paid with {payMonth} pay{payYear ? ` (${payYear})` : ''}.
    </div>
  );
}

// What the reviewer needs to judge a request that the request itself cannot say. `choice` is given in the decision dialog, where HR
// can mark months as skipped; on a card in the list the same months are only named.
function Context({ r, choice }) {
  if (r.status !== 'PENDING') return null;
  const notes = [];
  if (r.yearlyLimit > 0 && r.yearlyPosition > 0) {
    const over = r.yearlyPosition > r.yearlyLimit;
    notes.push(
      <div key="yearly" data-testid="yearly-note" style={over ? { color: C.red, fontWeight: 700 } : undefined}>
        This would be {r.employeeName}&apos;s {ordinal(r.yearlyPosition)} {(r.payTypeLabel || 'request').toLowerCase()} in {r.financialYear}{' '}
        (the pay structure allows {r.yearlyLimit} a year{over ? ', so it cannot be approved' : ''}).
      </div>,
    );
  }
  if (r.kind === 'INCREMENT') {
    if (r.stale) {
      notes.push(
        <div key="stale" role="alert" data-testid="stale-note" style={{ color: C.red, fontWeight: 700 }}>
          This employee&apos;s CTC is now <span style={mono}>{formatINR(r.currentAnnualCtc)}</span>, not the{' '}
          <span style={mono}>{formatINR(r.oldAnnualCtc)}</span> this raise was worked out from. Approving it will be refused: reject
          it and ask for a new one.
        </div>,
      );
    }
    if (r.arrearsPreview) {
      const p = r.arrearsPreview;
      const choices = p.noRecordCycles || [];
      const chosen = choice ? choice.fullMonths : [];
      const split = arrearsWithSkipped(p, chosen);
      const chosenLabels = choices.filter((c) => chosen.includes(c.cycleStart)).map((c) => c.payMonth);
      const none = (p.noRecordMonths || choices.map((c) => c.payMonth)).filter((m) => !chosenLabels.includes(m));
      if (p.cycles.length || chosen.length) {
        notes.push(
          <div key="arrears" data-testid="arrears-preview">
            This raise starts in a month that is already paid. Approving it queues arrears of{' '}
            <b style={mono}>{formatINR(split.total)}</b>, to be paid with {p.payMonth} pay:{' '}
            {p.cycles.map((c, i) => (
              <span key={c.payMonth}>
                {i > 0 ? '; ' : ''}{c.payMonth}{' '}
                {c.skipped ? c.skipped : (
                  <>
                    <span style={mono}>{formatINR(c.arrears)}</span> on <span style={mono}>{formatINR(c.earned)}</span> earned
                    {c.paidAt ? <> (paid at <span style={mono}>{formatINR(c.paidAt)}</span> a year)</> : null}
                  </>
                )}
              </span>
            ))}
            {choices.filter((c) => chosen.includes(c.cycleStart)).map((c) => (
              <span key={c.cycleStart}>{p.cycles.length ? '; ' : ''}{c.payMonth} whole month <span style={mono}>{formatINR(p.wholeMonthAmount)}</span> (salary skipped)</span>
            ))}.
          </div>,
        );
        notes.push(<ByYear key="by-year" split={split} payYear={p.payFinancialYear} payMonth={p.payMonth} />);
        if (split.total > 0) {
          // How OFPS taxes this, said plainly: it is the existing lump-sum method (PayrollComputationService.foldAdjustmentsOntoBase),
          // which looks at that month's pay only. Tax follows the year the money is RECEIVED, not the year it is for. HR decides with
          // this in front of them, not a surprise in the payslip.
          notes.push(
            <div key="arrears-tax" data-testid="arrears-tax-note">
              Tax on these arrears: TDS is worked out in {p.payMonth} pay{p.payFinancialYear ? ` (${p.payFinancialYear})` : ''} by adding them to a
              year of that month&apos;s pay, and is deducted in that month: tax follows the year the money is received, not the year it is for.
              {split.earlier > 0 && (
                <> <b style={mono}>{formatINR(split.earlier)}</b> of this is for an earlier financial year, so the employee may be able to claim relief
                  under Section 89(1) (Form 10E) when filing; OFPS does not work that out.</>
              )}
              {' '}Check a large amount with the CA first.
            </div>,
          );
        }
      }
      if (choice && choices.length) {
        notes.push(
          <fieldset key="skipped" data-testid="skipped-choices" style={{ margin: 0, padding: '8px 12px', border: `1px solid ${C.border}`, borderRadius: 8 }}>
            <legend style={{ fontSize: '0.78rem', fontWeight: 700, padding: '0 6px' }}>No payroll in OFPS for {choices.length > 1 ? 'these months' : 'this month'}</legend>
            <div style={{ color: C.muted, fontSize: '0.8rem', marginBottom: 6 }}>
              Tick a month if its salary was skipped (not paid at all): a whole month at the new pay is then queued for it. Leave it unticked if
              it was paid some other way at the old CTC; nothing is owed for it here.
            </div>
            {choices.map((c) => (
              <label key={c.cycleStart} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0', cursor: 'pointer' }}>
                <input type="checkbox" checked={chosen.includes(c.cycleStart)} onChange={() => choice.toggle(c.cycleStart)} disabled={choice.busy} />
                <span>{c.payMonth} salary was skipped: pay a whole month, <b style={mono}>{formatINR(p.wholeMonthAmount)}</b></span>
              </label>
            ))}
          </fieldset>,
        );
      } else if (none.length) {
        notes.push(
          <div key="no-record" role="alert" data-testid="no-record-note" style={{ color: C.amberDeep, fontWeight: 600 }}>
            There is no payroll record in OFPS for {joinMonths(none)}, so nothing is queued for {none.length > 1 ? 'them' : 'it'} unless you mark
            {none.length > 1 ? ' them' : ' it'} as skipped when you approve. If {none.length > 1 ? 'they were' : 'it was'} paid at the old CTC
            elsewhere, add the difference by hand.
          </div>,
        );
      }
    }
  } else {
    if (r.missed) {
      notes.push(
        <div key="closed" role="alert" data-testid="month-closed-note" style={{ color: C.red, fontWeight: 700 }}>
          {r.payMonth} pay is already closed, so this can no longer be approved. Reject it, and the manager can ask again for a later month.
        </div>,
      );
    }
    if (r.monthTotal != null) {
      notes.push(
        <div key="month-total" data-testid="month-total-note">
          With this, {r.employeeName} has <b style={mono}>{formatINR(r.monthTotal)}</b> coming for {r.payMonth} pay from managers&apos;
          requests.
        </div>,
      );
    }
  }
  if (!notes.length) return null;
  return <div style={{ marginTop: 8, fontSize: '0.83rem', color: C.text, display: 'flex', flexDirection: 'column', gap: 6 }}>{notes}</div>;
}

// How it ended, when somebody decided it. A raise taken back before that could no longer be done still reads as reversed.
function decisionLine(r) {
  if (r.status === 'REVOKED') return r.revokedBy ? `Reversed by ${r.revokedBy} on ${formatDateTimeIST(r.revokedAt)}` : '';
  if (r.status === 'PENDING' || !r.reviewedBy) return '';
  return `${r.status === 'REJECTED' ? 'Rejected' : 'Approved'} by ${r.reviewedBy} on ${formatDateTimeIST(r.reviewedAt)}`;
}

function DecisionDialog({ request, onClose, onDecided }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [fullMonths, setFullMonths] = useState([]);       // the months with no payroll that HR marks as skipped (cycle starts)
  const toggleMonth = (cycleStart) => setFullMonths((cur) => (cur.includes(cycleStart) ? cur.filter((c) => c !== cycleStart) : [...cur, cycleStart]));

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const decide = async (decision) => {
    if (decision === 'reject' && !note.trim()) {
      toast.error('A rejection reason is required.');
      return;
    }
    setBusy(true);
    try {
      const body = decision === 'approve'
        ? { note: note.trim() || undefined, ...(fullMonths.length ? { fullMonths } : {}) }
        : { reason: note.trim() };
      const { data } = await api.post(`/hr/compensation-requests/${request.id}/${decision}`, body);
      toast.success(data?.message || (decision === 'approve' ? 'Approved.' : 'Rejected.'));
      onDecided();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not record the decision.');
      setBusy(false);
    }
  };

  const pending = request.status === 'PENDING';
  // a payment nobody decided before its month closed cannot be approved any more (the server refuses it); a raise can, as arrears
  const closedPayment = request.missed && request.kind !== 'INCREMENT';
  const st = requestStatus(request);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-labelledby="decision-title"
        style={{ background: C.white, borderRadius: 16, padding: 24, width: '100%', maxWidth: 540, maxHeight: '90vh',
                 overflowY: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
          <div>
            <h2 id="decision-title" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: C.text }}>
              {requestTypeLabel(request)} for {request.employeeName} ({request.employeeId})
            </h2>
            <div style={{ fontSize: '0.78rem', color: C.muted, marginTop: 4 }}>
              {request.department ? `${request.department} · ` : ''}Requested {formatDateTimeIST(request.createdAt)} by {request.requestedBy}
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
            style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.3rem', color: C.muted }}>×</button>
        </div>

        <div style={{ padding: '10px 12px', background: C.sunken, borderRadius: 8, fontSize: '0.9rem', color: C.text }}>
          <Summary r={request} />
        </div>
        <div style={{ margin: '10px 0', fontSize: '0.85rem', color: C.text, ...wrapText }}>
          <b>Reason given:</b> {request.reason}
        </div>
        <Context r={request} choice={pending && request.kind === 'INCREMENT' ? { fullMonths, toggle: toggleMonth, busy } : undefined} />

        {pending ? (
          <div style={{ marginTop: 14 }}>
            <label htmlFor="decision-note" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: C.text, marginBottom: 4 }}>
              Note or rejection reason
            </label>
            <NoteField id="decision-note" value={note} onChange={setNote} aria-label="Note or rejection reason"
              placeholder="Optional when approving; required when rejecting"
              style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
                       fontSize: '0.87rem', resize: 'vertical', fontFamily: 'inherit' }} />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => decide('reject')} disabled={busy || !note.trim()}
                style={{ padding: '9px 18px', borderRadius: 8, border: `1px solid ${C.red}`, background: C.white, color: C.red,
                         fontWeight: 700, fontSize: '0.83rem', opacity: busy || !note.trim() ? 0.6 : 1,
                         cursor: busy || !note.trim() ? 'not-allowed' : 'pointer' }}>
                Reject
              </button>
              <Button type="button" onClick={() => decide('approve')} disabled={busy || request.stale || closedPayment}
                title={request.stale ? 'The CTC has changed since this was proposed'
                  : closedPayment ? `${request.payMonth} pay is closed, so this can no longer be approved` : undefined}
                style={{ background: C.green, opacity: busy || request.stale || closedPayment ? 0.6 : 1 }}>
                Approve
              </Button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 14, fontSize: '0.85rem', color: C.muted }}>
            <Badge tone={st.tone}>{st.label}</Badge>
            {request.status === 'REVOKED' && request.reviewedBy && (
              <div style={{ marginTop: 8 }}>Approved by {request.reviewedBy} on {formatDateTimeIST(request.reviewedAt)}.</div>
            )}
            {decisionLine(request) && <div data-testid="dialog-decision-line" style={{ marginTop: request.status === 'REVOKED' ? 4 : 8 }}>{decisionLine(request)}.</div>}
            {request.status === 'REVOKED'
              ? (request.revokeReason ? <div style={{ marginTop: 6, ...wrapText }}>“{request.revokeReason}”</div> : null)
              : (request.reviewNote ? <div style={{ marginTop: 6, ...wrapText }}>“{request.reviewNote}”</div> : null)}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * HR's queue of compensation requests: raises and payments a manager or the Admin has asked for. HR alone decides them. Each card says what is being asked and, for
 * a request still waiting, what the reviewer needs that the request itself cannot say (has the CTC moved since, what arrears
 * approving would queue, what the person already has coming that month). The server decides and re-checks everything.
 */
export default function CompensationRequestQueue() {
  const [status, setStatus] = useState('PENDING');
  const [kind, setKind] = useState('all');
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState({ key: null, rows: [], error: '' });
  const [active, setActive] = useState(null);
  const [structure, setStructure] = useState(null);

  // What this queue works under: the pay structure a manager's request is checked against. A line of context, so a failure to read
  // it hides the line and nothing else.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/settings/compensation-structure');
        if (!cancelled) setStructure(Array.isArray(data?.data?.types) ? data.data : null);
      } catch {
        if (!cancelled) setStructure(null);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // The list is "loading" whenever what is shown was fetched for different filters, so no state is set while an effect starts.
  const key = `${status}|${kind}|${tick}`;
  const loading = loaded.key !== key;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = {};
        if (status !== 'all') params.status = status;
        if (kind !== 'all') params.kind = kind;
        const { data } = await api.get('/hr/compensation-requests', { params });
        if (!cancelled) setLoaded({ key, rows: Array.isArray(data?.data) ? data.data : [], error: '' });
      } catch (e) {
        if (!cancelled) setLoaded({ key, rows: [], error: e.response?.data?.message || 'Could not load the requests.' });
      }
    })();
    return () => { cancelled = true; };
  }, [key, status, kind]);

  const tab = (id, label, current, set) => (
    <button key={id} type="button" role="tab" aria-selected={current === id} onClick={() => set(id)}
      style={{
        padding: '7px 16px', borderRadius: 20, border: '1px solid', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
        borderColor: current === id ? C.text : C.border, background: current === id ? C.text : C.white,
        color: current === id ? C.white : C.muted,
      }}>
      {label}
    </button>
  );

  return (
    <div style={{ padding: '28px 28px 48px', minHeight: '100vh', background: C.bg }}>
      <PageHeader
        title="Compensation Requests"
        subtitle="Every raise and payment that managers have asked for, whatever its size. Approve or reject each one; a rejection needs a reason."
      />

      {structure && <StructureLine structure={structure} />}

      <ProbationExceptions />

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 18 }}>
        <div role="tablist" aria-label="Status" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {STATUS_TABS.map((t) => tab(t.id, t.label, status, setStatus))}
        </div>
        <div>
          <label htmlFor="kind-filter" style={{ fontSize: '0.78rem', fontWeight: 700, color: C.muted, marginRight: 8 }}>Show</label>
          <select id="kind-filter" value={kind} onChange={(e) => setKind(e.target.value)}
            style={{ padding: '7px 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.white, color: C.text, fontSize: '0.85rem' }}>
            {KIND_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div style={{ color: C.muted }}>Loading…</div>
      ) : loaded.error ? (
        <div role="alert" style={{ color: C.red, fontWeight: 600 }}>{loaded.error}</div>
      ) : loaded.rows.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '64px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}` }}>
          <h3 style={{ color: C.text, margin: '0 0 6px' }}>Nothing here</h3>
          <p style={{ color: C.muted, margin: 0, fontSize: '0.9rem' }}>
            {status === 'PENDING' ? 'No request is waiting for a decision.' : 'No request matches these filters.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {loaded.rows.map((r) => {
            const st = requestStatus(r);
            return (
              <div key={r.id} data-testid="request-card" role="button" tabIndex={0}
                onClick={() => setActive(r)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(r); } }}
                style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: '14px 18px', cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                    <div style={{ fontWeight: 700, color: C.text }}>
                      {requestTypeLabel(r)} · {r.employeeName} <span style={{ fontWeight: 500, color: C.muted }}>({r.employeeId})</span>
                    </div>
                    <div style={{ fontSize: '0.88rem', color: C.text, marginTop: 3 }}><Summary r={r} /></div>
                    <div style={{ fontSize: '0.78rem', color: C.muted, marginTop: 3 }}>
                      {r.department ? `${r.department} · ` : ''}Requested {formatDateTimeIST(r.createdAt)} by {r.requestedBy}
                    </div>
                    {decisionLine(r) && (
                      <div data-testid="decision-line" style={{ fontSize: '0.78rem', color: C.muted, marginTop: 2 }}>{decisionLine(r)}</div>
                    )}
                  </div>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </div>
                <Context r={r} />
              </div>
            );
          })}
        </div>
      )}

      {active && (
        <DecisionDialog
          request={active} onClose={() => setActive(null)}
          onDecided={() => { setActive(null); setTick((n) => n + 1); announceCompensationQueueChange(); }}
        />
      )}
    </div>
  );
}
