import { useEffect, useState } from 'react';
import { Shield, CheckCircle2, Lock, KeyRound } from 'lucide-react';
import api from '../../../../services/api';
import { sessionNeverExpires } from '../../../../utils/sessionExpiry';
import styles from '../../Settings.module.css';
import ResetTwoFactorCard from './ResetTwoFactorCard';

/*
 * Everything on this tab is READ-ONLY and describes what the server actually enforces.
 *
 * It used to show controls and claims that were not true: a 15-minute access token with
 * 7-day rotating refresh tokens (the real token lasts 30 minutes and there are no refresh
 * tokens), "refresh tokens revoked on logout", BCrypt hashing and a symbol-only password
 * rule, an editable "Session Timeout" and a company-wide "Two-Factor Authentication (sends an
 * OTP to the registered email)" switch, and an "audit logging" switch. None of those switches
 * was read by anything on the server, so flipping them changed nothing while implying it had.
 * What is enforced, and where, lives in: JwtTokenProvider / AuthContext (session), AuthService
 * (password policy, Argon2id), LoginRateLimiter, TwoFactorService (per-user TOTP) and
 * AuditLogService (always on).
 */

const F = ({ label, hint, children }) => (
  <div className={styles.fieldRow}>
    <div className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</div>
    <div>{children}</div>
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

const Note = ({ children }) => (
  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--color-ink-muted)' }}>{children}</p>
);

// Two of these lines depend on server switches that default to OFF: session expiry (SESSION_EXPIRY_ENABLED) and two-factor sign-in
// (TWO_FACTOR_ENABLED). The page says what the server is actually doing, not what it does when they are on.
const buildChecklist = ({ neverExpires, twoFactorOn }) => [
  neverExpires
    ? 'Session expiry is switched off: a sign-in lasts until the person signs out (SESSION_EXPIRY_ENABLED=true brings back the 30-minute idle expiry)'
    : 'Sign-in sessions last 30 minutes and renew automatically while you are active (there are no refresh tokens)',
  'Logging out revokes the session token on the server, not just in the browser',
  'Role-based access: ADMIN / HR / MANAGER / EMPLOYEE — the server is the only authority',
  'Spring Security default-deny + @PreAuthorize on sensitive API endpoints',
  'Settings writes are Admin-only; HR holds view-only access (enforced server-side)',
  'Passwords are hashed with Argon2id; minimum 8 characters with upper, lower, number and symbol',
  'Sign-in locks for 15 minutes after 5 failed attempts (per IP address and account)',
  'Password reset uses a one-time emailed code (valid 10 minutes, locked after 5 wrong tries) and emails a notice afterwards',
  twoFactorOn
    ? 'Optional two-factor sign-in with an authenticator app, plus one-time backup codes'
    : 'Two-factor sign-in is switched off on this server (TWO_FACTOR_ENABLED): nobody is asked for a code',
  'CORS allowed origins loaded from application.properties (not hardcoded)',
  'Audit logging for settings, payroll status transitions, and payslip downloads',
];

export default function SecurityTab() {
  // Read from the token this browser was issued: with session expiry off the server gives a year-long one.
  const neverExpires = sessionNeverExpires();
  // true until the server says two-factor is switched off, so a slow or failed read keeps the usual wording
  const [twoFactorOn, setTwoFactorOn] = useState(true);
  useEffect(() => {
    let cancelled = false;
    api.get('/employee/2fa/status')
      .then(({ data }) => { if (!cancelled) setTwoFactorOn(data?.data?.available !== false); })
      .catch(() => { /* keep the usual wording */ });
    return () => { cancelled = true; };
  }, []);
  const checklist = buildChecklist({ neverExpires, twoFactorOn });

  return (
    <>
      <Card icon={Shield} title="Session Policy"
        desc={neverExpires ? 'Sessions do not expire: a person stays signed in until they sign out' : '30-minute sessions that renew while you work'}>
        <F label="Session Timeout" hint="Idle auto-logout">
          <input className={styles.input}
            value={neverExpires ? 'Off: idle sessions are not signed out' : '30 minutes of inactivity (fixed)'} disabled />
        </F>
        <F label="Access Token Expiry" hint="JWT bearer">
          <input className={styles.input}
            value={neverExpires ? 'None while this is off (the token lasts a year; signing out revokes it)'
              : '30 minutes (renewed automatically while you are active)'} disabled />
        </F>
        <F label="On Logout" hint="Server-enforced">
          <input className={styles.input} value="The session token is revoked immediately" disabled />
        </F>
        <F label="Auth Model" hint="Server-enforced">
          <input className={styles.input} value="Default-deny + role checks on every endpoint" disabled />
        </F>
      </Card>

      <Card icon={Lock} title="Security Controls" desc="How people sign in, and what is always enforced">
        <F label="Two-Factor Auth" hint={twoFactorOn ? 'Optional, per account' : 'Switched off'}>
          {twoFactorOn ? (
            <Note>
              Each user can turn on sign-in with an authenticator app (and receives one-time backup codes):
              employees under Settings, and Admin, HR and Manager users under the Security tab of My Profile.
              It is optional — there is no company-wide switch and nobody is forced to enrol. If someone loses
              both their app and their backup codes, use the reset below.
            </Note>
          ) : (
            <Note>
              Switched off on this server: nobody is asked for a code at sign-in and nobody can enrol. Accounts that already
              enrolled keep their secret and backup codes. An administrator turns it back on with TWO_FACTOR_ENABLED=true.
            </Note>
          )}
        </F>
        <F label="Audit Logging" hint="Always on">
          <Note>
            Settings changes, payroll status changes and payslip downloads are always recorded. This cannot
            be switched off.
          </Note>
        </F>
      </Card>

      {/* A reset only matters while two-factor sign-in is on. */}
      {twoFactorOn && <ResetTwoFactorCard />}

      <Card icon={KeyRound} title="Security Hardening Checklist" desc="Controls currently enforced by the server">
        <div className={styles.checklist} style={{ padding: '8px 0 16px' }}>
          {checklist.map((item, i) => (
            <div key={i} className={styles.checkItem}>
              <CheckCircle2 size={15} style={{ color: 'var(--color-success)', flexShrink: 0, marginTop: 1 }} />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card icon={Shield} title="CORS Configuration" desc="Loaded dynamically from application.properties">
        <F label="Dev Origins">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['localhost:5173', 'localhost:5174'].map(o => <code key={o} className={styles.codeTag}>{o}</code>)}
          </div>
        </F>
        <F label="Prod Origin">
          <code className={styles.codeTag}>https://ofps.oryfolks.com</code>
        </F>
        <F label="Exposed Headers">
          <div style={{ display: 'flex', gap: 8 }}>
            <code className={styles.codeTag}>Set-Cookie</code>
            <code className={styles.codeTag}>Content-Disposition</code>
          </div>
        </F>
      </Card>
    </>
  );
}
