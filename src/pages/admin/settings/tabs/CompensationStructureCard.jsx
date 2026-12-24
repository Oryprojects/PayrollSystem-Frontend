import { useEffect, useState } from 'react';
import { Banknote, AlertCircle, Info } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import { useAuth } from '../../../../context/AuthContext';
import NoteField from '../../../../components/common/NoteField';
import { formatINR } from '../../../../utils/formatINR';
import { formatDateTimeIST } from '../../../../utils/dateTime';
import { wrapText } from '../../../../utils/textLimits';
import styles from '../../Settings.module.css';

/** '10000.00' -> '10000', '0.25' -> '0.25': what goes in the box. */
const plain = (v) => (v == null || Number.isNaN(Number(v)) ? '' : String(Number(v)));

const KIND_HEADINGS = [
  { kind: 'INCREMENT', title: 'Raises' },
  { kind: 'BONUS', title: 'Bonuses' },
  { kind: 'PERFORMANCE_ALLOWANCE', title: 'Performance allowance' },
  { kind: 'ARREARS', title: 'Arrears' },
];

const FIELDS = [
  { key: 'min', label: 'Least' },
  { key: 'max', label: 'Most' },
  { key: 'maxPerYear', label: 'Times a year' },
];

/** What the least and most of a pay type are measured in, for the column heading of its row. */
function unitOf(t) {
  if (t.basis === 'PERCENT_OF_CTC') return t.kind === 'INCREMENT' ? '% rise on the CTC' : '% of annual CTC';
  if (t.basis === 'MONTHS_OF_PAY') return 'months of pay';
  return '₹';
}

/** The same rules the server enforces, said before anything is sent; the server still decides. Returns '' when the figure is fine. */
function problemWith(t, key, text, shown, bounds) {
  const v = String(text).trim();
  if (key === 'maxPerYear') {
    return /^\d+$/.test(v) && Number(v) <= bounds.maxPerYear ? '' : `A whole number from 0 to ${bounds.maxPerYear} (0 means no yearly limit).`;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return 'A number with at most 2 decimals.';
  const isIncrement = t.kind === 'INCREMENT';
  if (key === 'max') {
    if (isIncrement) {
      if (Number(v) < 0) return 'The most cannot be negative.';
    } else {
      const top = t.basis === 'PERCENT_OF_CTC' ? Number(bounds.maxPercent) : t.basis === 'MONTHS_OF_PAY' ? Number(bounds.maxMonths) : Number(bounds.maxRupees);
      if (!(Number(v) > 0)) return 'The most must be more than 0.';
      if (Number(v) > top) return `The most cannot be more than ${t.basis === 'RUPEES' ? formatINR(top) : top}.`;
    }
  }
  const min = Number(key === 'min' ? v : shown('min'));
  const max = Number(key === 'max' ? v : shown('max'));
  if (Number.isFinite(min) && Number.isFinite(max) && !(isIncrement && max === 0) && max < min) {
    return 'The most cannot be less than the least.';
  }
  return '';
}

/**
 * The company's pay structure for compensation: each kind of raise, bonus, allowance and arrears, the least and most it can be, and
 * how many times a year one person can have it. A manager's request names one of these and is checked against it; HR still approves
 * every request, whatever its size.
 *
 * What starts here is a starting structure for an IT company, and until Admin has adopted it (by changing a figure, or by confirming
 * it as it is) this card says so, because numbers nobody at the company chose should not look like a decision.
 *
 * Admin's change takes effect at once, without HR confirming it: HR is told, with the reason, the moment it is saved, and who last
 * changed it, when and why is shown to everyone who can read the structure. It saves through its own endpoint, not the page's Save
 * Changes, and has its own Edit.
 */
export default function CompensationStructureCard() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase() === 'admin';

  const [structure, setStructure] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState({});       // what has been typed: { code: { min: 'text', ... } }
  const [reason, setReason] = useState('');    // why the structure is being changed: required to save or confirm
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/settings/compensation-structure');
        if (!cancelled) setStructure(data.data);
      } catch (e) {
        if (!cancelled) setLoadError(e.response?.data?.message || 'Could not load the pay structure.');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const savedText = (t, key) => plain(t[key]);
  const shownIn = (t) => (key) => (edits[t.code]?.[key] !== undefined ? edits[t.code][key] : savedText(t, key));
  const differs = (t, key) => edits[t.code]?.[key] !== undefined && Number(edits[t.code][key]) !== Number(t[key]);

  const manual = structure ? structure.types.filter((t) => t.manual) : [];
  const problems = {};
  const changes = {};
  if (structure) {
    manual.forEach((t) => {
      FIELDS.forEach((f) => {
        if (edits[t.code]?.[f.key] === undefined) return;
        const p = problemWith(t, f.key, edits[t.code][f.key], shownIn(t), structure.bounds);
        if (p) problems[`${t.code}.${f.key}`] = p;
        else if (differs(t, f.key)) changes[t.code] = { ...changes[t.code], [f.key]: Number(edits[t.code][f.key]) };
      });
    });
  }
  const invalid = Object.keys(problems).length > 0;
  const changed = Object.keys(changes).length > 0;
  const reasonMissing = reason.trim() === '';
  const touched = Object.values(edits).some((e) => Object.keys(e).length > 0);
  const dirty = touched || !reasonMissing;

  const type = (code, key) => (e) => setEdits((p) => ({ ...p, [code]: { ...p[code], [key]: e.target.value } }));
  const stopEditing = () => { setEditing(false); setEdits({}); setReason(''); setSaveError(''); };

  const send = async (body, fallback) => {
    setSaving(true);
    setSaveError('');
    try {
      const { data } = await api.put('/settings/compensation-structure', body);
      setStructure(data.data);
      toast.success(data.message || 'Saved.');
      stopEditing();
    } catch (e) {
      const message = e.response?.data?.message || fallback;
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };
  const save = () => send({ types: changes, reason: reason.trim() }, 'Could not save the pay structure.');
  const confirm = () => send({ confirm: true, reason: reason.trim() }, 'Could not confirm the pay structure.');

  let body;
  if (loadError) {
    body = <div role="alert" className={styles.warnAlert}><AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><p>{loadError}</p></div>;
  } else if (!structure) {
    body = <p className={styles.cardDesc}>Loading…</p>;
  } else {
    const cell = { padding: '8px 10px', borderBottom: '1px solid var(--border)', verticalAlign: 'top', fontSize: 13.5 };
    const head = { ...cell, fontSize: 12, fontWeight: 700, color: 'var(--txt3)', textAlign: 'left', whiteSpace: 'nowrap' };
    body = (
      <>
        {!structure.reviewed && (
          <div className={styles.warnAlert} data-testid="starting-structure-note">
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <p style={{ margin: 0 }}>
                This is the starting structure for an IT company, not yet adopted by your company. The figures are typical, not a decision:
                change the ones that are not right, or confirm them as they are.
              </p>
              {isAdmin && editing && !changed && (
                <button type="button" className={styles.btnSmall} style={{ marginTop: 8 }} disabled={saving || reasonMissing}
                  title={reasonMissing ? 'Give a reason below first' : undefined} onClick={confirm}>
                  Confirm the structure as it is
                </button>
              )}
            </div>
          </div>
        )}

        <div className={styles.infoAlert} style={{ marginBottom: 14 }}>
          <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={{ margin: 0 }}>
            Every request goes to HR, whatever its size. These figures set what a manager can ask for: a request outside its pay
            type&rsquo;s range, or over its times a year, is refused before it reaches HR. A change here takes effect at once and HR is
            told it with your reason; it does not wait for HR to confirm it.
          </p>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
            <thead>
              <tr>
                <th style={head}>Pay type</th>
                <th style={head}>Measured in</th>
                {FIELDS.map((f) => <th key={f.key} style={head}>{f.label}</th>)}
              </tr>
            </thead>
            {KIND_HEADINGS.map(({ kind, title }) => {
              const rows = structure.types.filter((t) => t.kind === kind);
              if (!rows.length) return null;
              return (
                <tbody key={kind}>
                  <tr><th colSpan={2 + FIELDS.length} style={{ ...head, paddingTop: 16, color: 'var(--txt1)', fontSize: 13 }} scope="colgroup">{title}</th></tr>
                  {rows.map((t) => (
                    <tr key={t.code} data-testid={`type-${t.code}`}>
                      <td style={cell}>
                        <div style={{ fontWeight: 600, color: 'var(--txt1)' }}>{t.label}</div>
                        {t.note && <div style={{ fontSize: 12, color: 'var(--txt3)', marginTop: 2, maxWidth: 360 }}>{t.note}</div>}
                      </td>
                      <td style={{ ...cell, color: 'var(--txt3)', whiteSpace: 'nowrap' }}>{unitOf(t)}</td>
                      {FIELDS.map((f) => {
                        const id = `pay-${t.code}-${f.key}`;
                        const problem = problems[`${t.code}.${f.key}`];
                        if (!t.manual) {
                          return <td key={f.key} style={{ ...cell, color: 'var(--txt3)' }}>{f.key === 'maxPerYear' ? t.limitText : 'worked out by the system'}</td>;
                        }
                        return (
                          <td key={f.key} style={cell}>
                            <input id={id} aria-label={`${t.label}: ${f.label.toLowerCase()}`} className={styles.input} style={{ width: 110 }}
                              inputMode="decimal" value={shownIn(t)(f.key)} onChange={type(t.code, f.key)} disabled={!editing || saving}
                              aria-invalid={problem ? 'true' : undefined} aria-describedby={problem ? `${id}-problem` : undefined} />
                            {problem && <div id={`${id}-problem`} style={{ fontSize: 12, marginTop: 4, color: 'var(--accent-warn)', maxWidth: 160 }}>{problem}</div>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
        <p style={{ fontSize: 12, color: 'var(--txt3)', margin: '10px 0 0' }}>
          Times a year is counted for one person in a financial year (April to March), by the pay month the request is for; 0 means no
          limit. A raise&rsquo;s figures are the percentage rise on the person&rsquo;s current annual CTC (0 means no limit).
        </p>

        {structure.lastChange && (
          <p data-testid="last-change" style={{ fontSize: 12.5, margin: '14px 0 0', color: 'var(--txt2, var(--txt3))' }}>
            Last changed {formatDateTimeIST(structure.lastChange.at)} by {structure.lastChange.by}
            {structure.lastChange.reason ? <>: <span style={wrapText}>&ldquo;{structure.lastChange.reason}&rdquo;</span></> : '.'}
          </p>
        )}

        {isAdmin && editing && (
          <div style={{ marginTop: 14 }}>
            <label htmlFor="comp-structure-reason" style={{ display: 'block', fontSize: 13.5, fontWeight: 500, marginBottom: 6, color: 'var(--txt1)' }}>
              Reason for the change
            </label>
            <NoteField id="comp-structure-reason" value={reason} onChange={setReason} rows={2} disabled={saving}
              placeholder="Why this structure? HR is told, with this reason, as soon as you save."
              style={{ width: '100%', maxWidth: 560, padding: '9px 12px', fontSize: 13.5, borderRadius: 8, border: '1.5px solid var(--border)',
                background: 'var(--surface)', color: 'var(--txt1)', fontFamily: 'inherit', resize: 'vertical' }} />
          </div>
        )}

        {saveError && <div role="alert" className={styles.warnAlert} style={{ marginTop: 14, marginBottom: 0 }}><p style={{ margin: 0 }}>{saveError}</p></div>}

        {isAdmin && (
          <div style={{ display: 'flex', gap: 10, marginTop: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            {editing ? (
              <>
                <button type="button" className={styles.saveBtn} disabled={!changed || invalid || saving || reasonMissing}
                  title={changed && reasonMissing ? 'Give a reason first' : undefined} onClick={save}>
                  {saving ? 'Saving…' : 'Save structure'}
                </button>
                <button type="button" className={styles.undoBtn} disabled={saving} onClick={stopEditing}>Cancel</button>
                {dirty ? (
                  <span data-testid="unsaved-note" style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-warn)' }}>
                    Unsaved changes. They are saved only with “Save structure”, not with “Save Changes” at the top, and are lost if you leave this tab.
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: 'var(--txt3)' }}>
                    Saved on their own, not with “Save Changes” at the top. They apply to new requests as soon as they are saved.
                  </span>
                )}
              </>
            ) : (
              <button type="button" className={styles.editBtn} onClick={() => setEditing(true)}>Edit structure</button>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <div className={styles.card} role="region" aria-label="Compensation pay structure">
      <div className={styles.cardHeader}>
        <div className={styles.cardIcon}><Banknote size={18} /></div>
        <div>
          <p className={styles.cardTitle}>Compensation pay structure</p>
          <p className={styles.cardDesc}>What each kind of raise, bonus, allowance and arrears can be, and how many times a year one person can have it</p>
        </div>
      </div>
      <div className={styles.cardBody}>{body}</div>
    </div>
  );
}
