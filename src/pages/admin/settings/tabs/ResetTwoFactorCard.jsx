import { useState } from 'react';
import { ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import { apiErrorMessage } from '../../../../utils/apiError';
import styles from '../../Settings.module.css';

/**
 * Admin-only recovery for someone locked out of two-factor sign-in: they have lost BOTH their
 * authenticator app and their backup codes, so they cannot sign in and cannot disable it
 * themselves. POST /api/admin/security/two-factor/reset (AdminSecurityController).
 *
 * What the server does — and what the confirmation step tells the admin before they commit:
 * turns that one person's two-factor off, deletes their backup codes, signs them out everywhere,
 * emails them, and writes an audit-log entry. Nothing else about the account changes. The admin
 * must type their OWN password (a stolen session alone is not enough), and cannot reset their own
 * account here.
 *
 * Deliberately not an action tied to the page's Edit mode: it is not a setting, it is a one-off
 * operation with its own confirmation.
 */
export default function ResetTwoFactorCard() {
    const [account, setAccount] = useState('');
    const [password, setPassword] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [lastResult, setLastResult] = useState('');

    const askToConfirm = () => {
        if (!account.trim()) { toast.error('Enter the email or username of the account.'); return; }
        if (!password) { toast.error('Enter your own password to confirm.'); return; }
        setLastResult('');
        setConfirming(true);
    };

    const doReset = async () => {
        if (busy) return;   // a double click must not send two resets
        setBusy(true);
        try {
            const { data } = await api.post('/admin/security/two-factor/reset', {
                account: account.trim(),
                adminPassword: password,
            });
            const message = data?.message || 'Two-factor sign-in was reset.';
            toast.success(message);
            setLastResult(message);
            setAccount('');
        } catch (e) {
            toast.error(apiErrorMessage(e, 'Could not reset two-factor sign-in. Please try again.'));
        } finally {
            // Never keep the password around: it is cleared after every attempt, success or not.
            setPassword('');
            setConfirming(false);
            setBusy(false);
        }
    };

    return (
        <div className={styles.card}>
            <div className={styles.cardHeader}>
                <div className={styles.cardIcon}><ShieldOff size={18} /></div>
                <div>
                    <p className={styles.cardTitle}>Reset someone&apos;s two-factor sign-in</p>
                    <p className={styles.cardDesc}>For a person who has lost both their authenticator app and their backup codes</p>
                </div>
            </div>
            <div className={styles.cardBody}>
                <div className={styles.fieldRow}>
                    <div className={styles.fieldLabel}>Account<small>Email or username</small></div>
                    <div>
                        <input
                            className={styles.input} type="text" value={account} placeholder="name@oryfolks.com"
                            aria-label="Account email or username" autoComplete="off" disabled={busy || confirming}
                            onChange={(e) => { setAccount(e.target.value); setLastResult(''); }}
                        />
                    </div>
                </div>
                <div className={styles.fieldRow}>
                    <div className={styles.fieldLabel}>Your password<small>Your own, to confirm it is you</small></div>
                    <div>
                        <input
                            className={styles.input} type="password" value={password}
                            aria-label="Your own password" autoComplete="off" disabled={busy || confirming}
                            onChange={(e) => setPassword(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); askToConfirm(); } }}
                        />
                    </div>
                </div>

                {confirming ? (
                    <div className={styles.warnAlert} role="alert" style={{ marginTop: 14, flexDirection: 'column' }}>
                        <div>
                            <strong>Reset two-factor for {account.trim()}?</strong> This turns it off for that person, deletes
                            their backup codes, signs them out everywhere and emails them. Nothing else on their account
                            changes, and they can turn it on again afterwards. It cannot be undone.
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className={styles.btnSmall} onClick={doReset} disabled={busy}>
                                {busy ? 'Resetting…' : 'Yes, reset it'}
                            </button>
                            <button type="button" className={styles.btnSmall} onClick={() => setConfirming(false)} disabled={busy}>
                                Cancel
                            </button>
                        </div>
                    </div>
                ) : (
                    <div style={{ padding: '14px 0 18px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <button type="button" className={styles.btnSmall} onClick={askToConfirm}>
                            Reset two-factor…
                        </button>
                        {lastResult && (
                            <span role="status" style={{ fontSize: 13, color: 'var(--color-success)' }}>{lastResult}</span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
