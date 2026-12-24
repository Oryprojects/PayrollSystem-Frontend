import { useState } from 'react';
import { Mail, Bell, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import styles from '../../Settings.module.css';
import { fieldError } from '../validators';

// Mirrors GeneralTab's field row, including the inline error slot (QA SET-UI-010:
// an invalid "From Email" saved silently because this tab rendered no error at all).
const F = ({ label, hint, error, children }) => (
  <div className={styles.fieldRow}>
    <div className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</div>
    <div>
      {children}
      {error && (
        <small style={{ display: 'block', marginTop: 4, color: '#E5484D', fontWeight: 600 }}>
          {error}
        </small>
      )}
    </div>
  </div>
);

const Toggle = ({ checked, onChange, label, desc }) => (
  <div className={styles.toggle} onClick={onChange}>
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

export default function IntegrationsTab({ settings: s, onChange, readOnly }) {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testRecipient, setTestRecipient] = useState(s.adminAlertEmail || 'admin@oryfolks.com');

  const set = (field) => (e) => {
    if (readOnly) return;
    onChange('integrations', field, e.target.value);
  };
  const toggle = (field) => () => {
    if (readOnly) return;
    onChange('integrations', field, !s[field]);
  };

  const recipients = Array.from(new Set([
    s.adminAlertEmail || 'admin@oryfolks.com',
    'hr@oryfolks.com',
    'manager@oryfolks.com'
  ]));

  const handleTestSmtp = async () => {
    if (readOnly) { toast.error('Only administrators can test SMTP settings.'); return; }
    if (!s.smtpHost) { toast.error('Enter SMTP host first'); return; }
    setTesting(true);
    setTestResult(null);
    try {
      const toEmail = testRecipient || 'admin@oryfolks.com';
      // Send the form's CURRENT values, not just toEmail — otherwise Test always checks
      // whatever is already saved, never what's just been typed (QA bug SET-007
      // residual). smtpPassword may be blank if the admin hasn't touched it since load
      // (the saved password is never echoed back); the backend falls back to the saved
      // value for any override field left blank.
      const res = await api.post('/settings/test-smtp', {
        toEmail,
        smtpHost: s.smtpHost || '',
        smtpPort: s.smtpPort != null ? String(s.smtpPort) : '',
        smtpUsername: s.smtpUsername || '',
        smtpPassword: s.smtpPassword || '',
        fromEmail: s.fromEmail || '',
      });
      if (res.data?.success) {
        toast.success(`Test email sent to ${toEmail}`);
        setTestResult('ok');
      } else {
        toast.error(res.data?.message || 'SMTP test failed');
        setTestResult('fail');
      }
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message);
      setTestResult('fail');
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <Card icon={Mail} title="SMTP Email Configuration" desc="Used for payslip delivery and payroll notifications">
        <F label="SMTP Host">
          <input className={styles.input} value={s.smtpHost || ''} onChange={set('smtpHost')} placeholder="smtp.gmail.com" disabled={readOnly} />
        </F>
        <F label="SMTP Port">
          <select className={styles.select} value={s.smtpPort || 587} onChange={set('smtpPort')} disabled={readOnly}>
            <option value={587}>587 (TLS — recommended)</option>
            <option value={465}>465 (SSL)</option>
            <option value={25}>25 (SMTP)</option>
          </select>
        </F>
        <F label="Username / Email">
          <input className={styles.input} value={s.smtpUsername || ''} onChange={set('smtpUsername')} placeholder="hr@oryfolks.com" disabled={readOnly} />
        </F>
        <F label="Password / App Key">
          <input className={styles.input} type="password" value={s.smtpPassword || ''} onChange={set('smtpPassword')}
            placeholder="Enter new App Password — leave blank to keep the saved one" disabled={readOnly} />
        </F>
        <F label="From Email" hint="Displayed as sender" error={fieldError('fromEmail', s.fromEmail)}>
          <input className={styles.input} type="email" value={s.fromEmail || ''} onChange={set('fromEmail')} placeholder="noreply@oryfolks.com" disabled={readOnly} />
        </F>
        <F label="From Name">
          <input className={styles.input} value={s.fromName || ''} onChange={set('fromName')} placeholder="OryFolks Payroll" disabled={readOnly} />
        </F>
        <F label="Send test email to">
          <select
            className={styles.select}
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            disabled={readOnly}
          >
            {recipients.map((email) => (
              <option key={email} value={email}>{email}</option>
            ))}
          </select>
        </F>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 0 6px' }}>
          <button className={styles.testBtn} onClick={handleTestSmtp} disabled={testing || readOnly}>
            {testing
              ? <><Loader2 size={15} className={styles.spin} />Testing…</>
              : '📤 Send Test Email'}
          </button>
          {readOnly && <span style={{ color: 'var(--color-ink-muted)', fontSize: 12 }}>Only administrators can test SMTP settings.</span>}
          {testResult === 'ok'   && <span style={{ display:'flex', gap:6, color:'var(--accent-ok)', fontSize:13.5, alignItems:'center' }}><CheckCircle2 size={15}/>SMTP connected</span>}
          {testResult === 'fail' && <span style={{ display:'flex', gap:6, color:'var(--accent-err)', fontSize:13.5, alignItems:'center' }}><XCircle size={15}/>Connection failed</span>}
          {!testing && !readOnly && <span style={{ fontSize:12, color:'var(--txt3)' }}>Sends to: <strong>{testRecipient}</strong></span>}
        </div>
      </Card>

      <Card icon={Bell} title="Email Notification Triggers" desc="Choose which events send automatic emails">
        <F label="Master Switch" hint="Disabling stops ALL emails">
          <Toggle checked={s.emailNotifications !== false} onChange={toggle('emailNotifications')}
            label="Enable email notifications" desc="Global on/off for all automated emails" />
        </F>
        <F label="Payslip Generated">
          <Toggle checked={s.notifyPayslipGenerated !== false} onChange={toggle('notifyPayslipGenerated')}
            label="Email payslip to employee on generation" />
        </F>
        <F label="Attendance Synced">
          <Toggle checked={s.notifyAttendanceSynced !== false} onChange={toggle('notifyAttendanceSynced')}
            label="Notify HR when HRMS attendance sync completes" />
        </F>
        <F label="Sync Failure Alert">
          <Toggle checked={s.notifySyncFailure !== false} onChange={toggle('notifySyncFailure')}
            label="Alert admin if HRMS sync fails" />
        </F>
        <F label="Payroll Processed">
          <Toggle checked={s.notifyPayrollProcessed !== false} onChange={toggle('notifyPayrollProcessed')}
            label="Notify HR &amp; Admin when payroll run completes" />
        </F>
        <F label="Approval Requests">
          <Toggle checked={s.approvalRequests !== false} onChange={toggle('approvalRequests')}
            label="Email HR when attendance cycle needs approval" />
        </F>
      </Card>

      <Card icon={Mail} title="Alert Recipients" desc="Who receives system notifications">
        <F label="HR Alert Email" error={fieldError('hrAlertEmail', s.hrAlertEmail)}>
          <input className={styles.input} type="email" value={s.hrAlertEmail || ''} onChange={set('hrAlertEmail')} placeholder="hr@oryfolks.com" disabled={readOnly} />
        </F>
        <F label="Admin Alert Email" error={fieldError('adminAlertEmail', s.adminAlertEmail)}>
          <input className={styles.input} type="email" value={s.adminAlertEmail || ''} onChange={set('adminAlertEmail')} placeholder="admin@oryfolks.com" disabled={readOnly} />
        </F>
        <F label="Sync Failure Email" error={fieldError('syncFailureAlertEmail', s.syncFailureAlertEmail)}>
          <input className={styles.input} type="email" value={s.syncFailureAlertEmail || ''} onChange={set('syncFailureAlertEmail')} placeholder="admin@oryfolks.com" disabled={readOnly} />
        </F>
      </Card>

      {/* HRMS API connection moved to Run Payroll → Stage 1 (HRMS Sync tab), next to Excel upload. */}
    </>
  );
}
