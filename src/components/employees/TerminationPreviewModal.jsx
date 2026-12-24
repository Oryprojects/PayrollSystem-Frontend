import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Button, C } from '../ui-kit';
import { dayText } from '../../utils/employmentPeriods';

const overlay = { position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.6)', display: 'flex', alignItems: 'center',
  justifyContent: 'center', zIndex: 10050, padding: '1.25rem' };
const box = { background: C.white, color: C.text, borderRadius: 16, width: 'min(640px, 100%)', maxHeight: '92vh',
  overflowY: 'auto', padding: '20px 22px', boxShadow: '0 24px 60px rgba(0,0,0,0.3)' };
const field = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`,
  fontSize: '0.86rem', fontFamily: 'inherit', background: C.white, color: C.text };
const label = { display: 'block', fontSize: '0.74rem', fontWeight: 700, margin: '10px 0 4px' };
const muted = { color: C.muted, fontSize: '0.8rem' };

/**
 * The e-mail a person will get, shown before their termination is confirmed. The server words it, so what is shown is what is
 * sent. There is no box for a reason on purpose: an internal reason never goes into this e-mail.
 *
 * @param onConfirm ({ lastWorkingDay, assetHandover, fnfTimeline, personalEmail }) => Promise
 */
export default function TerminationPreviewModal({ employeeId, name, lastWorkingDay = '', onConfirm, onCancel }) {
  const [lastDay, setLastDay] = useState(lastWorkingDay || '');
  // null: not typed yet, so the server's own value (the saved wording, the address on record) is used and shown
  const [typed, setTyped] = useState({ assetHandover: null, fnfTimeline: null, personalEmail: null });
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStale(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post('/termination-email/preview', { employeeId, lastWorkingDay: lastDay || null, ...typed });
        if (!cancelled) { setPreview(data.data); setError(''); setStale(false); }
      } catch (e) {
        if (!cancelled) setError(e.response?.data?.message || 'Could not build the preview.');
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [employeeId, lastDay, typed]);

  const set = (key) => (e) => setTyped((t) => ({ ...t, [key]: e.target.value }));
  const shown = (key) => typed[key] ?? preview?.[key] ?? '';
  const nothingToSend = preview && preview.to?.length === 0;
  const ready = !!lastDay && !!preview && !stale && !error && !sending;

  const confirm = async () => {
    setSending(true);
    try {
      await onConfirm({ lastWorkingDay: lastDay, ...typed });
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={overlay}>
      <div style={box} role="dialog" aria-modal="true" aria-label={`Termination e-mail to ${name}`}>
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Check the e-mail before you confirm</h2>
        <p style={{ ...muted, margin: '4px 0 0' }}>{name}. No reason or review comment is put in this e-mail.</p>

        <label style={label} htmlFor="term-last">Last working day (required)</label>
        <input id="term-last" type="date" style={field} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
        <label style={label} htmlFor="term-assets">Handing over company property</label>
        <textarea id="term-assets" rows={2} maxLength={1500} style={{ ...field, resize: 'vertical' }}
          value={shown('assetHandover')} onChange={set('assetHandover')} />
        <label style={label} htmlFor="term-fnf">Full and final settlement</label>
        <textarea id="term-fnf" rows={2} maxLength={500} style={{ ...field, resize: 'vertical' }}
          value={shown('fnfTimeline')} onChange={set('fnfTimeline')} />
        <label style={label} htmlFor="term-personal">Their personal e-mail (gets a copy, and their password codes after they leave)</label>
        <input id="term-personal" type="email" maxLength={255} style={field} value={shown('personalEmail')}
          onChange={set('personalEmail')} placeholder="Optional" />
        {preview && !shown('personalEmail').trim() && (
          <div role="note" style={{ marginTop: 6, fontSize: '0.8rem', color: 'var(--color-warning-text)' }}>
            No personal e-mail on record. Ask for it and add it here: after they leave, the work mailbox may be closed and
            password reset codes would not reach them.
          </div>
        )}

        {error && <div role="alert" style={{ marginTop: 10, color: C.red || 'var(--color-danger-text)', fontSize: '0.84rem' }}>{error}</div>}

        <div style={{ marginTop: 14, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px' }}>
          {!preview ? <span style={muted}>Building the preview...</span> : (
            <>
              <div style={muted}>To: {preview.to?.length ? preview.to.join(', ') : 'nobody'}</div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', margin: '6px 0' }}>{preview.subject}</div>
              <div data-testid="term-body" style={{ whiteSpace: 'pre-wrap', fontSize: '0.85rem', lineHeight: 1.45 }}>{preview.body}</div>
            </>
          )}
        </div>
        {preview?.alreadySentOn && (
          <div style={{ ...muted, marginTop: 8 }}>
            Already e-mailed on {dayText(preview.alreadySentOn)}. {nothingToSend ? 'Nothing more is sent.' : 'Only the address not yet told gets it.'}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={sending}>Cancel</Button>
          <Button type="button" onClick={confirm} disabled={!ready} style={{ opacity: ready ? 1 : 0.55 }}>
            {nothingToSend ? 'Confirm termination' : 'Confirm termination and send'}
          </Button>
        </div>
      </div>
    </div>
  );
}
