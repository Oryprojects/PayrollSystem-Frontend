import { Badge, C } from '../../../components/ui-kit';
import { formatINR } from '../../../utils/formatINR';
import { probationLabel } from '../../../utils/employmentPeriods';
import { formatDateTimeIST } from '../../../utils/dateTime';
import { wrapText } from '../../../utils/textLimits';
import { relatesText, requestStatus, requestTypeLabel } from '../../../utils/compensation';
import { card, money, hint } from './styles';

const paise = (v) => formatINR(v, { paise: Number(v) % 1 !== 0 });

// What the request is, in one line: the figures, and the pay month they apply to.
function Summary({ r }) {
  if (r.kind === 'INCREMENT' && r.conversion) {
    return (
      <span>
        {r.oldDesignation || 'Intern'} → <b>{r.newDesignation}</b> · <span style={money}>{formatINR(r.oldMonthlyGross)}</span> →{' '}
        <span style={money}>{formatINR(r.newMonthlyGross)}</span> a month (CTC <span style={money}>{formatINR(r.oldAnnualCtc)}</span> →{' '}
        <span style={money}>{formatINR(r.newAnnualCtc)}</span>) from {r.payMonth} pay
        {r.probationMonths != null && (
          <> · {Number(r.probationMonths) === 0 ? 'no probation' : `then ${probationLabel(r.probationMonths)} on probation`}</>
        )}
      </span>
    );
  }
  if (r.kind === 'INCREMENT') {
    return (
      <span>
        <span style={money}>{formatINR(r.oldAnnualCtc)}</span> → <span style={money}>{formatINR(r.newAnnualCtc)}</span> a year{' '}
        <span style={{ color: C.green, fontWeight: 700 }}>(+{r.incrementPct}%)</span> from {r.payMonth} pay
      </span>
    );
  }
  const relates = relatesText(r);
  return (
    <span>
      <span style={money}>{paise(r.amount)}</span> in {r.payMonth} pay
      {relates ? <>, for the salary of {relates} that was skipped</> : null}
    </span>
  );
}

// How it ended, when somebody decided it.
function Decision({ r }) {
  if (r.status === 'REVOKED') {
    // HR approved it and then took it back: the raise is not in effect, whatever the person was told in between
    return (
      <div style={{ ...hint, ...wrapText }} data-testid="decision-line">
        Reversed by {r.revokedBy} on {formatDateTimeIST(r.revokedAt)}
        {r.revokeReason ? <> — “{r.revokeReason}”</> : null}. The raise is not in effect.
      </div>
    );
  }
  if (r.status === 'REJECTED' || (r.status !== 'PENDING' && r.reviewedBy)) {
    const word = r.status === 'REJECTED' ? 'Rejected' : 'Approved';
    return (
      <div style={{ ...hint, ...wrapText }} data-testid="decision-line">
        {word} by {r.reviewedBy} on {formatDateTimeIST(r.reviewedAt)}
        {r.reviewNote ? <> — “{r.reviewNote}”</> : null}
      </div>
    );
  }
  return null;
}

// A payment whose month closed before it was paid still holds a place in the year (each pay type has its own limit) until it is cancelled.
function Missed({ r }) {
  if (!r.missed || r.kind === 'INCREMENT' || (r.status !== 'PENDING' && r.status !== 'APPROVED')) return null;
  const what = r.status === 'PENDING'
    ? `${r.payMonth} pay closed before HR decided, so HR can no longer approve it.`
    : `${r.payMonth} pay closed without taking it.`;
  return (
    <div style={{ ...hint, color: C.red, ...wrapText }} data-testid="closed-month-note">
      {what}{r.canCancel ? ' Cancel it to free its place in the year, then ask again for a later month.' : ''}
    </div>
  );
}

// Arrears a back-dated raise has queued, as HR approved it.
function Arrears({ r }) {
  if (!r.arrears?.length) return null;
  return (
    <div style={{ ...hint, color: C.text }} data-testid="arrears-line">
      {r.arrears.map((a) => (
        <div key={a.id}>Arrears of <span style={money}>{formatINR(a.amount)}</span> for the months already paid, queued for {a.payMonth} pay.</div>
      ))}
    </div>
  );
}

/**
 * The requests of one kind of screen (raises, or payments), newest first, each with how it stands and, where the server says the
 * caller may, a Cancel button.
 */
export default function RequestList({ requests, onCancel, busyId, emptyText }) {
  if (!requests.length) {
    return <div style={{ ...card, textAlign: 'center', color: C.muted, fontSize: '0.9rem' }}>{emptyText}</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {requests.map((r) => {
        const st = requestStatus(r);
        return (
          <div key={r.id} data-testid="request-card" style={{ ...card, padding: '14px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                <div style={{ fontWeight: 700, color: C.text }}>
                  {requestTypeLabel(r)} · {r.employeeName} <span style={{ fontWeight: 500, color: C.muted }}>({r.employeeId})</span>
                </div>
                <div style={{ fontSize: '0.88rem', color: C.text, marginTop: 3 }}><Summary r={r} /></div>
                <div style={{ fontSize: '0.82rem', color: C.muted, marginTop: 3, ...wrapText }}>Reason: {r.reason}</div>
              </div>
              <Badge tone={st.tone}>{st.label}</Badge>
            </div>
            <div style={{ ...hint, marginTop: 8 }}>
              Requested {formatDateTimeIST(r.createdAt)}{r.requestedBy ? ` by ${r.requestedBy}` : ''}
            </div>
            <Decision r={r} />
            <Missed r={r} />
            <Arrears r={r} />
            {r.canCancel && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => onCancel(r)}
                  disabled={busyId === r.id}
                  style={{
                    padding: '6px 14px', borderRadius: 8, border: `1px solid ${C.red}`, background: C.white, color: C.red,
                    fontWeight: 700, fontSize: '0.8rem', cursor: busyId === r.id ? 'wait' : 'pointer',
                  }}
                >
                  {busyId === r.id ? 'Cancelling…' : 'Cancel request'}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
