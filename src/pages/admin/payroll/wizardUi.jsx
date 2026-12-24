// Shared presentational components for the payroll-run wizard stages.
// (Style helpers — fmtINR, primaryBtn, ghostBtn, thStyle, tdStyle — are in wizardStyles.js.)

import { useState, useEffect } from 'react';
import NoteField from '../../../components/common/NoteField';

export function StageHeader({ title, subtitle }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-ink)', margin: 0 }}>
        {title}
      </h1>
      {subtitle && (
        <p style={{ color: 'var(--color-ink-muted)', marginTop: 4, fontSize: 14 }}>{subtitle}</p>
      )}
    </div>
  );
}

/**
 * Banner shown when a stage is visible but not actionable in the current
 * FSM state (or for the current role). Stages stay viewable read-only.
 */
export function ReadOnlyNotice({ status, expected, message }) {
  return (
    <div style={{
      background: 'var(--color-warning-light)', border: '1px solid #fcd34d',
      borderRadius: 10, padding: '12px 18px', marginBottom: 20,
      fontSize: 13, color: 'var(--color-warning-text)',
    }}>
      <strong>Read-only.</strong>{' '}
      {message || (
        <>
          This stage is actionable in the{' '}
          <strong>{Array.isArray(expected) ? expected.join(' / ') : expected}</strong> state
          {status ? <> — the run is currently <strong>{status}</strong>.</> : '.'}
        </>
      )}
    </div>
  );
}

export function ErrBox({ msg }) {
  if (!msg) return null;
  return (
    <div style={{
      marginTop: 16, padding: '12px 16px', background: 'var(--color-danger-light)',
      border: '1px solid #fca5a5', borderRadius: 8, fontSize: 13, color: 'var(--color-danger)',
    }}>
      ✕ {msg}
    </div>
  );
}

export function NoRun() {
  return (
    <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-ink-muted)' }}>
      No active payroll run. Start one from the{' '}
      <a href="/admin/payroll/run/initiate" style={{ color: 'var(--color-primary-hover)' }}>Initiate stage</a>.
    </div>
  );
}

export function Card({ children, style }) {
  return (
    <div style={{
      background: 'var(--color-surface)', borderRadius: 12, border: '1px solid var(--color-hairline)',
      padding: 24, marginBottom: 24, ...style,
    }}>
      {children}
    </div>
  );
}

/**
 * The wizard's own confirmation dialog, in place of the browser's plain confirm box: it says what will happen, can carry fields
 * (a reason, a date), keeps the confirm button off until they are filled, and closes on Escape.
 */
export function ConfirmDialog({
  title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'primary',
  busy = false, confirmDisabled = false, onConfirm, onCancel,
}) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);
  const off = busy || confirmDisabled;
  const colour = tone === 'danger' ? '#dc2626' : 'var(--color-success)';
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div role="dialog" aria-modal="true" aria-label={title}
        style={{ background: 'var(--color-surface, #fff)', borderRadius: 14, padding: '28px 26px', maxWidth: 480, width: '92%',
                 maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 17, color: 'var(--color-ink)' }}>{title}</h3>
        <div style={{ fontSize: 13.5, color: 'var(--color-ink)', lineHeight: 1.6 }}>{children}</div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button type="button" onClick={onCancel} disabled={busy}
            style={{ padding: '9px 20px', borderRadius: 8, border: '1.5px solid var(--color-hairline)', background: 'var(--color-surface, #fff)',
                     fontSize: 14, fontWeight: 600, cursor: busy ? 'not-allowed' : 'pointer', color: 'var(--color-ink-muted)' }}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} disabled={off}
            style={{ padding: '9px 20px', borderRadius: 8, border: 'none', fontSize: 14, fontWeight: 700,
                     cursor: off ? 'not-allowed' : 'pointer', background: off ? '#cbd5e1' : colour, color: '#fff' }}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Deleting a PAID month so it can be run again. A paid run is money that went out and payslips employees can already see, so
 * the Admin has to say why (the server refuses without a reason of at least 10 characters, and keeps it in the audit log) and
 * type DELETE.
 */
export function DeletePaidRunDialog({ periodLabel, busy = false, onConfirm, onCancel }) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const why = reason.trim();
  return (
    <ConfirmDialog
      title={`⚠️ Delete ${periodLabel}`} tone="danger" confirmLabel="Delete permanently" busy={busy}
      confirmDisabled={why.length < 10 || typed !== 'DELETE'}
      onConfirm={() => onConfirm(why)} onCancel={onCancel}
    >
      <p style={{ margin: '0 0 14px' }}>
        This permanently deletes the <strong>{periodLabel}</strong> run and everything in it — attendance, computed payroll,
        approvals, payslips (copies already emailed are not recalled) and dispatch history. The month can then be started again
        from scratch, and no later month can move until it is paid again. <strong>This cannot be undone.</strong>
      </p>
      <label htmlFor="delete-paid-reason" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
        Why is this paid run being deleted? <span style={{ color: '#b91c1c' }}>(required, kept in the audit log)</span>
      </label>
      <NoteField id="delete-paid-reason" value={reason} onChange={setReason} rows={3} autoFocus
        placeholder="e.g. Attendance was uploaded for the wrong month"
        style={{ width: '100%', boxSizing: 'border-box', padding: '8px 12px', fontSize: 14, border: '1.5px solid var(--color-hairline)', borderRadius: 8, fontFamily: 'inherit' }} />
      {why.length > 0 && why.length < 10 && (
        <p role="alert" style={{ margin: '-6px 0 10px', fontSize: 12, color: '#b91c1c' }}>A few more words, please (at least 10 characters).</p>
      )}
      <label htmlFor="delete-paid-typed" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
        Type <code style={{ background: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: 4 }}>DELETE</code> to confirm:
      </label>
      <input id="delete-paid-typed" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type DELETE"
        style={{ width: '100%', boxSizing: 'border-box', padding: '10px 14px', fontSize: 15, fontWeight: 700, letterSpacing: '0.05em',
                 border: `2px solid ${typed === 'DELETE' ? '#16a34a' : '#d1d5db'}`, borderRadius: 8, outline: 'none' }} />
    </ConfirmDialog>
  );
}
