import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { C } from '../../components/ui-kit';
import { dayText } from '../../utils/employmentPeriods';

const button = { padding: '6px 14px', borderRadius: 8, border: `1px solid ${C.blue}`, background: C.white, color: C.blue,
  fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap' };

/** HR's override for a special case: let one person on probation be proposed for a raise. Shows nothing when nobody is on probation. */
export default function ProbationExceptions() {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(null);
  const [chosen, setChosen] = useState(null);   // the person whose override box has just been ticked
  const [reason, setReason] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/hr/probation-exceptions');
        if (!cancelled && Array.isArray(data?.data)) setRows(data.data);
      } catch { /* the queue below is the page; this list is an extra */ }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  const change = async (row, request) => {
    setBusy(row.employeeId);
    try {
      const { data } = await request();
      toast.success(data.message);
      setTick((t) => t + 1);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not change the exception.');
    } finally {
      setBusy(null);
    }
  };
  const allow = async (row) => {
    await change(row, () => api.put(`/hr/probation-exceptions/${row.employeeId}`, { reason: reason.trim() }));
    setChosen(null);
    setReason('');
  };
  const toggle = (row, checked) => {
    if (row.exceptionReason) change(row, () => api.delete(`/hr/probation-exceptions/${row.employeeId}`));
    else { setChosen(checked ? row.employeeId : null); setReason(''); }
  };

  if (!rows.length) return null;
  return (
    <details style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: '12px 16px', marginBottom: 18 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700, color: C.text, fontSize: '0.9rem' }}>
        Probation Exception Override ({rows.length} on probation)
      </summary>
      <p style={{ color: C.muted, fontSize: '0.82rem', margin: '8px 0 4px' }}>
        A person on probation cannot be proposed for a raise. An exception lets their manager propose one; it still comes to you to
        approve, and the exception is used up by that raise.
      </p>
      {rows.map((r) => (
        <div key={r.employeeId} style={{ padding: '8px 0', borderTop: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.86rem', color: C.text }}>
              <strong>{r.name}</strong> <span style={{ color: C.muted }}>{r.employeeId}{r.probationEndDate ? ` · until ${dayText(r.probationEndDate)}` : ''}</span>
              {r.exceptionReason && <div style={{ color: C.muted, fontSize: '0.8rem' }}>Allowed by {r.exceptionBy}: {r.exceptionReason}</div>}
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.82rem', fontWeight: 700, color: C.text, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!r.exceptionReason || chosen === r.employeeId} disabled={busy === r.employeeId}
                onChange={(e) => toggle(r, e.target.checked)} />
              Probation Exception Override
            </label>
          </div>
          {!r.exceptionReason && chosen === r.employeeId && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <input aria-label={`Reason for ${r.name}`} placeholder="Reason (required)" maxLength={500} value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ flex: 1, minWidth: 220, padding: '6px 10px', borderRadius: 8, border: `1px solid ${C.border}`, fontFamily: 'inherit', fontSize: '0.82rem' }} />
              <button type="button" style={{ ...button, opacity: reason.trim() ? 1 : 0.55 }} disabled={!reason.trim() || busy === r.employeeId}
                onClick={() => allow(r)}>Save override</button>
            </div>
          )}
        </div>
      ))}
    </details>
  );
}
