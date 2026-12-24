import { useState, useEffect, useCallback } from 'react';
import { Clock, UserCheck, CalendarDays, Pencil, Trash2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import styles from '../../Settings.module.css';

const F = ({ label, hint, children }) => (
  <div className={styles.fieldRow}>
    <div className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</div>
    <div>{children}</div>
  </div>
);

const Toggle = ({ checked, onChange, label, desc, disabled }) => (
  <div className={styles.toggle} onClick={disabled ? undefined : onChange}
    style={disabled ? { cursor: 'not-allowed', opacity: 0.6 } : undefined} aria-disabled={disabled || undefined}>
    <div className={`${styles.toggleTrack} ${checked ? styles.on : ''}`}>
      <div className={styles.toggleThumb} />
    </div>
    <div>
      <div className={styles.toggleLabel}>{label}</div>
      {desc && <div className={styles.toggleDesc}>{desc}</div>}
    </div>
  </div>
);

const Card = ({ icon: Icon, title, desc, children }) => (
  <div className={styles.card}>
    <div className={styles.cardHeader}>
      <div className={styles.cardIcon}><Icon size={18} /></div>
      <div>
        <p className={styles.cardTitle}>{title}</p>
        <p className={styles.cardDesc}>{desc}</p>
      </div>
    </div>
    <div className={styles.cardBody}>{children}</div>
  </div>
);

const WORK_DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];

const HOLIDAY_TYPES = ['NATIONAL', 'REGIONAL', 'COMPANY'];
const TYPE_BADGE = { NATIONAL: styles.badgeRed, REGIONAL: styles.badgeAmber, COMPANY: styles.badgeGreen };
const emptyForm = { date: '', name: '', type: 'NATIONAL' };
const weekdayOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short' });
};
const fmtHolidayDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

function HolidayManager({ readOnly }) {
  const year = new Date().getFullYear();
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/settings/holidays', { params: { year } });
      setHolidays(Array.isArray(data) ? data : []);
    } catch {
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const resetForm = () => { setForm(emptyForm); setEditingId(null); };
  const startEdit = (h) => { setForm({ date: h.date, name: h.name, type: h.type }); setEditingId(h.id); };

  const submit = async () => {
    if (!form.date || !form.name.trim()) { toast.error('Date and name are required'); return; }
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/settings/holidays/${editingId}`, form);
        toast.success('Holiday updated');
      } else {
        await api.post('/settings/holidays', form);
        toast.success('Holiday added');
      }
      resetForm();
      load();
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.response?.data?.message || 'Failed to save holiday');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h) => {
    if (!window.confirm(`Remove "${h.name}" (${fmtHolidayDate(h.date)})? Already-locked payroll cycles keep their original calculation.`)) return;
    try {
      await api.delete(`/settings/holidays/${h.id}`);
      toast.success('Holiday removed');
      load();
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Failed to remove holiday');
    }
  };

  return (
    <div style={{ padding: '4px 0' }}>
      {!readOnly && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 18 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, color: 'var(--txt3)', marginBottom: 4 }}>Date</label>
            <input type="date" className={styles.input} style={{ maxWidth: 170 }}
              value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label style={{ display: 'block', fontSize: 12, color: 'var(--txt3)', marginBottom: 4 }}>Name</label>
            <input className={styles.input} placeholder="e.g. Vinayaka Chavithi"
              value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, color: 'var(--txt3)', marginBottom: 4 }}>Type</label>
            <select className={styles.select} style={{ maxWidth: 150 }}
              value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
              {HOLIDAY_TYPES.map(t => <option key={t} value={t}>{t.charAt(0) + t.slice(1).toLowerCase()}</option>)}
            </select>
          </div>
          <button className={styles.saveBtn} disabled={saving} onClick={submit}>
            <Plus size={15} /> {editingId ? 'Update holiday' : 'Add holiday'}
          </button>
          {editingId && (
            <button className={styles.undoBtn} onClick={resetForm}><X size={14} /> Cancel</button>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[1, 2, 3].map(i => <div key={i} style={{ height: 38, borderRadius: 8, background: 'var(--surface2)' }} />)}
        </div>
      ) : holidays.length === 0 ? (
        <div className={styles.infoAlert}>No holidays on record for {year} yet.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th><th>Day</th><th>Holiday</th><th>Type</th>{!readOnly && <th></th>}
              </tr>
            </thead>
            <tbody>
              {holidays.map(h => (
                <tr key={h.id}>
                  <td>{fmtHolidayDate(h.date)}</td>
                  <td>{weekdayOf(h.date)}</td>
                  <td>{h.name}</td>
                  <td><span className={`${styles.badge} ${TYPE_BADGE[h.type] || ''}`}>{h.type.charAt(0) + h.type.slice(1).toLowerCase()}</span></td>
                  {!readOnly && (
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className={styles.iconBtn} style={{ width: 30, height: 30 }} onClick={() => startEdit(h)} title="Edit"><Pencil size={13} /></button>
                        <button className={styles.iconBtn} style={{ width: 30, height: 30 }} onClick={() => remove(h)} title="Remove"><Trash2 size={13} /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AttendanceTab({ settings: s, onChange, readOnly }) {
  const set    = (field) => (e) => onChange('attendance', field, e.target.value);
  const toggle = (field) => () => onChange('attendance', field, !s[field]);

  return (
    <>
      <Card icon={Clock} title="Work Hours Policy" desc="Standard office hours for attendance tracking">
        <F label="Work Start Time">
          <input type="time" className={styles.input} value={s.workStartTime || '09:00'} onChange={set('workStartTime')} disabled={readOnly} />
        </F>
        <F label="Work End Time">
          <input type="time" className={styles.input} value={s.workEndTime || '18:00'} onChange={set('workEndTime')} disabled={readOnly} />
        </F>
        <F label="Late Arrival After" hint="Mark as late if check-in is after this time">
          <input type="time" className={styles.input} value={s.lateArrivalAfter || '09:15'} onChange={set('lateArrivalAfter')} disabled={readOnly} />
        </F>
        <F label="Work Days" hint="Standard Indian IT calendar">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {WORK_DAYS.map(day => {
              const workDays = s.workDays || ['monday','tuesday','wednesday','thursday','friday'];
              const isActive = workDays.includes(day);
              return (
                <button key={day}
                  disabled={readOnly}
                  onClick={() => {
                    if (readOnly) return;
                    const next = isActive ? workDays.filter(d => d !== day) : [...workDays, day];
                    if (next.length === 0) return; // at least one working day required
                    onChange('attendance', 'workDays', next);
                  }}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 'var(--r-full)',
                    border: `1.5px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                    background: isActive ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : 'transparent',
                    color: isActive ? 'var(--accent)' : 'var(--txt2)',
                    fontSize: 12.5,
                    fontWeight: 500,
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                    transition: 'all 150ms',
                  }}>
                  {day.slice(0,3).toUpperCase()}
                </button>
              );
            })}
          </div>
        </F>
      </Card>

      <Card icon={UserCheck} title="Probation Policy" desc="Rules for statutory deductions during probation">
        <F label="Probation Period">
          <select className={styles.select} value={s.probationMonths || 6} onChange={set('probationMonths')} disabled={readOnly}>
            {[1,2,3,4,5,6,9,12].map(m => <option key={m} value={m}>{m} Month{m>1?'s':''}</option>)}
          </select>
        </F>
        <F label="PF During Probation" hint="EPF deduction on probationers">
          <Toggle checked={!!s.pfDuringProbation} onChange={toggle('pfDuringProbation')} disabled={readOnly}
            label="Deduct PF during probation"
            desc="If OFF, probationers are PF-exempt until confirmation" />
        </F>
        <F label="PF For Interns" hint="EPF deduction on interns">
          <Toggle checked={!!s.pfForInterns} onChange={toggle('pfForInterns')} disabled={readOnly}
            label="Deduct PF for interns"
            desc="If OFF, employees with employment type Intern are PF-exempt" />
        </F>
        <F label="PT During Probation" hint="Professional Tax on probationers">
          <Toggle checked={s.ptDuringProbation !== false} onChange={toggle('ptDuringProbation')} disabled={readOnly}
            label="Deduct Professional Tax during probation"
            desc="PT is typically applicable from day 1" />
        </F>
        <F label="Auto-Confirm" hint="System action after probation ends">
          <Toggle checked={s.autoConfirmAfterProbation !== false} onChange={toggle('autoConfirmAfterProbation')} disabled={readOnly}
            label="Auto-confirm employees after probation period"
            desc="Triggers confirmation email and updates employment status" />
        </F>
      </Card>

      <Card icon={CalendarDays} title="Weekend &amp; Holiday Policy" desc="How weekends and holidays affect LOP calculations">
        <F label="Weekend Policy" hint="Standard IT">
          <input className={styles.input} value="Saturday &amp; Sunday — Non-working (excluded from LOP)" disabled />
        </F>
        <F label="Half-Day Cutoff">
          <select className={styles.select} value={s.halfDayCutoff || '13:00'} onChange={set('halfDayCutoff')} disabled={readOnly}>
            <option value="12:00">12:00 PM</option>
            <option value="13:00">01:00 PM (Default)</option>
            <option value="14:00">02:00 PM</option>
          </select>
        </F>
      </Card>

      <Card icon={CalendarDays} title="Public Holidays"
        desc={readOnly ? 'Company holidays — Admin manages this list; visible to employees on their Holiday Calendar.' : 'Add, edit or remove company holidays. Changes recompute working days for unlocked cycles and are visible to every employee immediately.'}>
        <HolidayManager readOnly={readOnly} />
      </Card>
    </>
  );
}
