import { useState } from 'react';
import { toast } from 'sonner';
import { Button, C } from '../ui-kit';
import TerminationPreviewModal from './TerminationPreviewModal';
import { EMPLOYEE_STATUSES, carriesLastWorkingDay, hasLeft, terminationChanges } from '../../utils/employeeExit';

const overlay = { position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.6)', display: 'flex', alignItems: 'center',
  justifyContent: 'center', zIndex: 10000, padding: '1.25rem' };
const box = { background: C.white, color: C.text, borderRadius: 16, width: 'min(420px, 100%)', padding: '20px 22px',
  boxShadow: '0 24px 60px rgba(0,0,0,0.3)' };
const field = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`,
  fontSize: '0.86rem', fontFamily: 'inherit', background: C.white, color: C.text };
const label = { display: 'block', fontSize: '0.74rem', fontWeight: 700, margin: '12px 0 4px' };

/**
 * The employee list's "Change Status" (Admin). Choosing Terminated for someone still here opens the termination e-mail pop-up,
 * which asks for the last working day; every other status that carries one asks for it here.
 *
 * @param onSave (changes) => Promise — the fields of the employee update; a refusal is thrown back and shown
 */
export default function ChangeStatusModal({ employee, onSave, onCancel }) {
  const current = employee.status || 'Active';
  const [status, setStatus] = useState(current);
  const [lastDay, setLastDay] = useState(employee.lastWorkingDay || '');
  const [saving, setSaving] = useState(false);

  const save = async (changes) => {
    setSaving(true);
    try {
      await onSave(changes);
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Failed to update employee');
      setSaving(false);
    }
  };

  if (status === 'Terminated' && !hasLeft(current)) {
    return (
      <TerminationPreviewModal employeeId={employee.employeeId} name={employee.name} lastWorkingDay={lastDay}
        onCancel={() => setStatus(current)}
        onConfirm={(answer) => save({ status: 'Terminated', ...terminationChanges(answer) })} />
    );
  }

  const needsDay = carriesLastWorkingDay(status);
  const changed = status !== current || (needsDay && lastDay !== (employee.lastWorkingDay || ''));
  const ready = changed && (!needsDay || !!lastDay) && !saving;

  return (
    <div style={overlay}>
      <div style={box} role="dialog" aria-modal="true" aria-label={`Change status of ${employee.name}`}>
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Change Status</h2>
        <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.8rem' }}>{employee.name} · {employee.employeeId}</p>

        <label style={label} htmlFor="change-status">Status</label>
        <select id="change-status" style={field} value={status} onChange={(e) => setStatus(e.target.value)}>
          {EMPLOYEE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {needsDay && (
          <>
            <label style={label} htmlFor="change-last">Last working day (required)</label>
            <input id="change-last" type="date" style={field} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
          </>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={!ready} style={{ opacity: ready ? 1 : 0.55 }}
            onClick={() => save({ status, ...(needsDay && { lastWorkingDay: lastDay }) })}>
            Change Status
          </Button>
        </div>
      </div>
    </div>
  );
}
