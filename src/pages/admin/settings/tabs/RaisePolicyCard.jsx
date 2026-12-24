import { useEffect, useState } from 'react';
import { CalendarCheck, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import { useAuth } from '../../../../context/AuthContext';
import styles from '../../Settings.module.css';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const select = { padding: '9px 12px', fontSize: 13.5, borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--surface)',
  color: 'var(--txt1)', fontFamily: 'inherit', minWidth: 260 };

const Row = ({ id, label, hint, children }) => (
  <div className={styles.fieldRow}>
    <label htmlFor={id} className={styles.fieldLabel}>{label}<small>{hint}</small></label>
    <div>{children}</div>
  </div>
);

/** Whether a raise may be given during probation, and when appraisals fall due. Admin changes it; HR reads it. */
export default function RaisePolicyCard() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase() === 'admin';
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/settings/raise-policy');
        if (!cancelled && data?.data) { setSaved(data.data); setForm(data.data); }
      } catch (e) {
        if (!cancelled) setError(e.response?.data?.message || 'Could not load the raise policy.');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const changed = !!form && JSON.stringify(form) !== JSON.stringify(saved);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.put('/settings/raise-policy', form);
      setSaved(data.data);
      setForm(data.data);
      toast.success(data.message || 'Raise policy saved.');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not save the raise policy.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.card} role="region" aria-label="Raise eligibility">
      <div className={styles.cardHeader}>
        <div className={styles.cardIcon}><CalendarCheck size={18} /></div>
        <div>
          <p className={styles.cardTitle}>Raise eligibility</p>
          <p className={styles.cardDesc}>Who can be proposed for a raise, and when appraisals fall due</p>
        </div>
      </div>
      <div className={styles.cardBody}>
        {error && <div role="alert" className={styles.warnAlert}><AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><p>{error}</p></div>}
        {!form ? (!error && <p className={styles.cardDesc}>Loading…</p>) : (
          <>
            <Row id="raise-probation" label="Allow salary increment during probation"
              hint="No: nothing can be proposed until HR or the probation end date confirms the person. HR can still make an exception for one person.">
              <select id="raise-probation" style={select} disabled={!isAdmin || saving}
                value={form.raiseDuringProbation ? 'yes' : 'no'} onChange={(e) => set('raiseDuringProbation', e.target.value === 'yes')}>
                <option value="no">No (default)</option>
                <option value="yes">Yes</option>
              </select>
            </Row>
            <Row id="raise-model" label="Appraisal model" hint="Decides who shows as due for appraisal. It does not stop a raise at other times.">
              <select id="raise-model" style={select} disabled={!isAdmin || saving}
                value={form.appraisalModel} onChange={(e) => set('appraisalModel', e.target.value)}>
                <option value="ANNIVERSARY">Individual anniversary / confirmation date (default)</option>
                <option value="FIXED_CYCLE">Fixed appraisal cycle (one month for everyone)</option>
              </select>
            </Row>
            {form.appraisalModel === 'FIXED_CYCLE' && (
              <Row id="raise-month" label="Appraisal month" hint="The month in which confirmed staff show as due.">
                <select id="raise-month" style={select} disabled={!isAdmin || saving}
                  value={form.appraisalMonth} onChange={(e) => set('appraisalMonth', Number(e.target.value))}>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </Row>
            )}
            {isAdmin && (
              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <button type="button" className={styles.saveBtn} disabled={!changed || saving} onClick={save}>
                  {saving ? 'Saving…' : 'Save raise policy'}
                </button>
                {changed && <button type="button" className={styles.undoBtn} disabled={saving} onClick={() => setForm(saved)}>Cancel</button>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
