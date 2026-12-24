import { useEffect, useRef, useState } from 'react';
import { Mail, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import { useAuth } from '../../../../context/AuthContext';
import styles from '../../Settings.module.css';

const input = { width: '100%', boxSizing: 'border-box', padding: '9px 12px', fontSize: 13.5, borderRadius: 8,
  border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--txt1)', fontFamily: 'inherit' };

/** Said under the message of the e-mails that need it. */
const MESSAGE_HINT = {
  TERMINATION: 'Keep the reason for the termination out of it.',
};

const Row = ({ id, label, hint, children }) => (
  <div className={styles.fieldRow}>
    <label htmlFor={id} className={styles.fieldLabel}>{label}<small>{hint}</small></label>
    <div>{children}</div>
  </div>
);

/** What the form shows for an e-mail as it is saved. */
const formOf = (s) => ({
  subject: s.subject,
  body: s.body,
  enabled: !!s.enabled,
  assetHandover: s.assetHandover || '',
  fnfTimeline: s.fnfTimeline || '',
});

const hasExtras = (s) => s.key === 'TERMINATION';

const differs = (s, form) => form.subject !== s.subject || form.body !== s.body
  || (s.optional && form.enabled !== !!s.enabled)
  || (hasExtras(s) && (form.assetHandover !== (s.assetHandover || '') || form.fnfTimeline !== (s.fnfTimeline || '')));

/**
 * The wording of every e-mail the system sends to people, one at a time (owner, 2026-12-15). Admin only; each saves on its own
 * button. A change is kept while another e-mail is looked at, and marked "unsaved" in the list.
 */
export default function EmailsTab() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase() === 'admin';
  const [list, setList] = useState(null);
  const [key, setKey] = useState('');
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const subjectRef = useRef(null);
  const bodyRef = useRef(null);
  const lastField = useRef('body');

  useEffect(() => {
    if (!isAdmin) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/email-templates');
        if (!cancelled) { setList(data.data); setKey(data.data[0]?.key || ''); }
      } catch (e) {
        if (!cancelled) setError(e.response?.data?.message || 'Could not load the e-mail wording.');
      }
    })();
    return () => { cancelled = true; };
  }, [isAdmin]);

  const scenario = list?.find((s) => s.key === key);
  const form = scenario ? (drafts[key] || formOf(scenario)) : null;
  const changed = !!scenario && differs(scenario, form);
  const builtIn = !!scenario && form.subject === scenario.defaultSubject && form.body === scenario.defaultBody
    && (!hasExtras(scenario) || (form.assetHandover === scenario.defaultAssetHandover && form.fnfTimeline === scenario.defaultFnfTimeline));

  const set = (field) => (e) => {
    const value = e.target.value;
    setDrafts((d) => ({ ...d, [key]: { ...(d[key] || formOf(scenario)), [field]: value } }));
  };

  const insert = (name) => {
    const token = `{{${name}}}`;
    const field = lastField.current === 'subject' ? 'subject' : 'body';
    const el = field === 'subject' ? subjectRef.current : bodyRef.current;
    const text = form[field];
    const at = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const next = text.slice(0, at) + token + text.slice(end);
    setDrafts((d) => ({ ...d, [key]: { ...(d[key] || formOf(scenario)), [field]: next } }));
    el?.focus();
  };

  const restore = () => {
    setDrafts((d) => ({
      ...d,
      [key]: {
        ...form,
        subject: scenario.defaultSubject,
        body: scenario.defaultBody,
        ...(hasExtras(scenario) ? { assetHandover: scenario.defaultAssetHandover, fnfTimeline: scenario.defaultFnfTimeline } : {}),
      },
    }));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const payload = { subject: form.subject, body: form.body };
      if (scenario.optional) payload.enabled = form.enabled;
      if (hasExtras(scenario)) { payload.assetHandover = form.assetHandover; payload.fnfTimeline = form.fnfTimeline; }
      const { data } = await api.put(`/email-templates/${key}`, payload);
      setList((l) => l.map((s) => (s.key === key ? data.data : s)));
      setDrafts((d) => { const rest = { ...d }; delete rest[key]; return rest; });
      toast.success(data.message || 'E-mail saved.');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not save the e-mail wording.');
    } finally {
      setSaving(false);
    }
  };

  const choose = (e) => { setKey(e.target.value); setError(''); };
  const label = (s, n) => `${n + 1}. ${s.label}${differs(s, drafts[s.key] || formOf(s)) ? ' (unsaved changes)' : ''}`;

  return (
    <div className={styles.card} role="region" aria-label="Automated email templates">
      <div className={styles.cardHeader}>
        <div className={styles.cardIcon}><Mail size={18} /></div>
        <div>
          <p className={styles.cardTitle}>Automated Email Templates</p>
          <p className={styles.cardDesc}>The e-mails the system sends to people. Choose one, change its wording and save. Only the buttons under the message can be filled in for each person.</p>
        </div>
      </div>
      <div className={styles.cardBody}>
        {!isAdmin && <p className={styles.cardDesc}>Only an Administrator can change this wording.</p>}
        {error && <div role="alert" className={styles.warnAlert}><AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><p>{error}</p></div>}
        {isAdmin && !scenario && !error && <p className={styles.cardDesc}>Loading…</p>}
        {scenario && (
          <>
            <Row id="email-scenario" label="Email Scenario" hint={`Sent ${scenario.when.charAt(0).toLowerCase()}${scenario.when.slice(1)} To: ${scenario.who}`}>
              <select id="email-scenario" style={input} value={key} onChange={choose} disabled={saving}>
                {list.map((s, n) => <option key={s.key} value={s.key}>{label(s, n)}</option>)}
              </select>
            </Row>
            {scenario.optional && (
              <Row id="email-enabled" label="Send automatically" hint="Off until you switch it on. While it is off nothing is sent, and the wording below is kept for when you do.">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
                  <input id="email-enabled" type="checkbox" checked={form.enabled} disabled={saving}
                    onChange={(e) => setDrafts((d) => ({ ...d, [key]: { ...(d[key] || formOf(scenario)), enabled: e.target.checked } }))} />
                  {form.enabled ? 'On: this e-mail is sent' : 'Off: this e-mail is not sent'}
                </label>
              </Row>
            )}
            <Row id="email-subject" label="Subject">
              <input id="email-subject" ref={subjectRef} style={input} maxLength={200} value={form.subject} onChange={set('subject')}
                onFocus={() => { lastField.current = 'subject'; }} disabled={saving} />
            </Row>
            <Row id="email-body" label="Message"
              hint={[MESSAGE_HINT[scenario.key],
                scenario.required.length ? `Must contain ${scenario.required.map((r) => `{{${r}}}`).join(', ')}.` : null].filter(Boolean).join(' ')}>
              <textarea id="email-body" ref={bodyRef} rows={12} maxLength={4000} style={{ ...input, resize: 'vertical' }}
                value={form.body} onChange={set('body')} onFocus={() => { lastField.current = 'body'; }} disabled={saving} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                {scenario.placeholders.map((p) => (
                  <button key={p.name} type="button" title={p.hint} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(p.name)}
                    disabled={saving} style={{ ...input, width: 'auto', fontSize: 12, cursor: 'pointer', padding: '5px 10px' }}>
                    {`{{${p.name}}}`}
                  </button>
                ))}
              </div>
            </Row>
            {hasExtras(scenario) && (
              <>
                <Row id="email-asset-default" label="Asset handover instructions" hint="Fills {{Asset_Handover_Instructions}}. Can be changed on the preview for one person.">
                  <textarea id="email-asset-default" rows={3} maxLength={1500} style={{ ...input, resize: 'vertical' }}
                    value={form.assetHandover} onChange={set('assetHandover')} disabled={saving} />
                </Row>
                <Row id="email-fnf-default" label="Full and final settlement timeline" hint="Fills {{FnF_Timeline}}. Can be changed on the preview for one person.">
                  <textarea id="email-fnf-default" rows={2} maxLength={500} style={{ ...input, resize: 'vertical' }}
                    value={form.fnfTimeline} onChange={set('fnfTimeline')} disabled={saving} />
                </Row>
              </>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className={styles.saveBtn} onClick={restore} disabled={builtIn || saving}
                style={{ background: 'transparent', color: 'var(--txt1)', border: '1.5px solid var(--border)', opacity: builtIn || saving ? 0.55 : 1 }}>
                Restore built-in wording
              </button>
              <button type="button" className={styles.saveBtn} onClick={save} disabled={!changed || saving}
                style={{ opacity: !changed || saving ? 0.55 : 1 }}>
                {saving ? 'Saving…' : 'Save e-mail wording'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
