import NoteField from '../common/NoteField';
import React, { useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';

/**
 * HR/Admin correction path for an employee's tax regime — the only way a regime
 * changes now that employee self-service is removed. Bypasses BOTH the mid-year
 * payroll lock and the declaration window; a reason is mandatory so the change
 * is traceable in the audit log.
 */
export default function TaxRegimeOverrideModal({ employeeId, currentRegime, onClose, onSaved }) {
  const [regime, setRegime] = useState(currentRegime === 'OLD_REGIME' ? 'OLD_REGIME' : 'NEW_REGIME');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!reason.trim()) { toast.error('A reason is required for an override.'); return; }
    setSaving(true);
    try {
      const res = await api.put(`/tax-declaration/${employeeId}/regime-override`, {
        regime, reason: reason.trim(),
      });
      toast.success(res.data?.message || 'Tax regime overridden.');
      onSaved?.(regime);
      onClose();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Override failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 20,
    }}>
      <div style={{
        background: 'var(--color-surface)', borderRadius: 16, padding: 28,
        width: '100%', maxWidth: 460, boxShadow: '0 25px 60px rgba(0,0,0,0.18)',
      }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 700, color: 'var(--color-ink)' }}>
          Override Tax Regime
        </h3>
        <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
          Employees can no longer change their own regime — use this only when the
          employee has asked for a change. Bypasses the mid-year payroll lock and
          declaration window; recorded in the audit log.
        </p>

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 6 }}>
          Regime
        </label>
        <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          {[
            { value: 'NEW_REGIME', label: 'New Regime' },
            { value: 'OLD_REGIME', label: 'Old Regime' },
          ].map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRegime(opt.value)}
              style={{
                flex: 1, padding: '10px 14px', borderRadius: 8, fontSize: 13, fontWeight: 700,
                cursor: 'pointer',
                border: regime === opt.value ? '2px solid var(--color-primary-hover)' : '1px solid var(--color-hairline)',
                background: regime === opt.value ? 'var(--color-primary-light)' : 'var(--color-surface)',
                color: regime === opt.value ? 'var(--color-primary-hover)' : 'var(--color-ink-muted)',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 6 }}>
          Reason (required)
        </label>
        <NoteField
          value={reason}
          onChange={setReason}
          aria-label="Reason for the override"
          placeholder="e.g. Employee missed the declaration window due to onboarding delay; HR verified Form 12BB on 2026-07-22."
          style={{
            width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-hairline)',
            borderRadius: 10, padding: '10px 14px', fontSize: 13, color: 'var(--color-ink)',
            resize: 'vertical', outline: 'none', fontFamily: 'inherit', lineHeight: 1.6,
          }}
        />

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button
            onClick={onClose}
            disabled={saving}
            style={{
              background: 'var(--color-surface-sunken)', border: 'none', borderRadius: 8,
              padding: '9px 20px', cursor: 'pointer', fontWeight: 600, fontSize: 13,
            }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!reason.trim() || saving}
            style={{
              background: !reason.trim() ? 'var(--color-hairline)' : 'var(--color-primary-hover)',
              color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px',
              cursor: reason.trim() ? 'pointer' : 'not-allowed', fontWeight: 700, fontSize: 13,
            }}
          >
            {saving ? 'Saving…' : 'Override Regime'}
          </button>
        </div>
      </div>
    </div>
  );
}
