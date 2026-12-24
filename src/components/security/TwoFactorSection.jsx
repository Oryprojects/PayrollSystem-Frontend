import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { apiErrorMessage } from '../../utils/apiError';
import TwoFactorSetupModal, { BackupCodesReveal } from './TwoFactorSetupModal';

/**
 * Self-service two-factor authentication for the SIGNED-IN user: shows whether it is on, and
 * lets them enable it (QR + confirm + backup codes), regenerate backup codes, or disable it
 * (both need the current password). The server side is /api/employee/2fa/*, which works for
 * every role (it resolves the account from the User table, not Employee).
 *
 * One component, two homes: the employee Settings page (which passes its own CSS-module class
 * names so it looks exactly as it always did) and the Security tab on the Admin / HR / Manager
 * profile. Until this was extracted, 2FA could only be switched on from the employee portal,
 * so the accounts that can run payroll and see everyone's salary and bank details had no way
 * to use it.
 *
 * Renders the status row, the action buttons and the three modals; the host supplies the card
 * and its heading.
 *
 * @param {{row?: string, info?: string, desc?: string}} classes optional host class names for
 *        the status row, its text block and description; plain inline styles are used otherwise.
 */
export default function TwoFactorSection({ classes = {}, onAvailability }) {
    const [enabled, setEnabled] = useState(false);
    // False when the server has two-factor authentication switched off (TWO_FACTOR_ENABLED).
    // Defaults to true so an older server that doesn't send the field behaves as before.
    const [available, setAvailable] = useState(true);
    const [loading, setLoading] = useState(true);
    const [showSetupModal, setShowSetupModal] = useState(false);
    // null | 'disable' | 'regenerate' — which password-confirmed action is pending
    const [pendingAction, setPendingAction] = useState(null);
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [regeneratedCodes, setRegeneratedCodes] = useState(null);

    // A ref, so a host passing an inline callback never re-triggers the status load.
    const onAvailabilityRef = useRef(onAvailability);
    onAvailabilityRef.current = onAvailability;

    const loadStatus = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/employee/2fa/status');
            const isAvailable = data?.data?.available !== false;
            setEnabled(!!data?.data?.enabled);
            setAvailable(isAvailable);
            onAvailabilityRef.current?.(isAvailable);
        } catch {
            setEnabled(false);
            onAvailabilityRef.current?.(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadStatus(); }, [loadStatus]);

    const closePrompt = () => {
        setPendingAction(null);
        setPassword('');
    };

    const submitPasswordAction = async () => {
        if (busy) return;   // Enter + button click must not run it twice
        if (!password) { toast.error('Enter your password to continue'); return; }
        setBusy(true);
        try {
            if (pendingAction === 'disable') {
                await api.post('/employee/2fa/disable', { password });
                toast.success('Two-factor authentication disabled.');
                closePrompt();
                loadStatus();
            } else if (pendingAction === 'regenerate') {
                const { data } = await api.post('/employee/2fa/backup-codes/regenerate', { password });
                closePrompt();
                setRegeneratedCodes(data?.data?.backupCodes || []);
            }
        } catch (e) {
            toast.error(apiErrorMessage(e, 'Something went wrong'));
        } finally {
            setBusy(false);
        }
    };

    const rowFallback = classes.row ? {} : {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
        padding: '4px 0 16px', marginBottom: 12, borderBottom: '1px solid var(--color-hairline)',
    };
    const descFallback = classes.desc ? undefined : {
        fontSize: 14, color: 'var(--color-ink-muted)', lineHeight: 1.5,
    };
    const rowNoDivider = (!enabled || loading)
        ? { borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }
        : {};

    // Switched off on the server: say so instead of offering controls that would be refused.
    if (!loading && !available) {
        return (
            <div className={classes.row} style={{ ...rowFallback, borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }}>
                <div className={classes.info}>
                    <div className={classes.desc} style={descFallback}>
                        Two-factor authentication is currently switched off. Signing in needs only your password.
                    </div>
                </div>
            </div>
        );
    }

    return (
        <>
            <div className={classes.row} style={{ ...rowFallback, ...rowNoDivider }}>
                <div className={classes.info}>
                    <div className={classes.desc} style={descFallback}>
                        {loading
                            ? 'Checking status…'
                            : enabled
                                ? 'Enabled — your account requires a code from your authenticator app at sign-in.'
                                : 'Add a code from an authenticator app as a second sign-in step.'}
                    </div>
                </div>
                {!loading && (
                    enabled ? (
                        <span style={{ background: 'var(--color-success-light)', color: 'var(--color-success)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>ENABLED</span>
                    ) : (
                        <button type="button" onClick={() => setShowSetupModal(true)}
                            style={{ padding: '9px 18px', background: 'var(--color-sidebar)', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                            Enable
                        </button>
                    )
                )}
            </div>
            {!loading && enabled && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => setPendingAction('regenerate')}
                        style={{ padding: '9px 16px', background: 'transparent', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)', borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                        Regenerate backup codes
                    </button>
                    <button type="button" onClick={() => setPendingAction('disable')}
                        style={{ padding: '9px 16px', background: 'transparent', border: '1px solid var(--color-danger-border)', color: 'var(--color-danger)', borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                        Disable
                    </button>
                </div>
            )}

            {showSetupModal && (
                <TwoFactorSetupModal
                    onClose={() => setShowSetupModal(false)}
                    onEnabled={loadStatus}
                />
            )}

            {pendingAction && (
                <div style={{
                    position: 'fixed', inset: 0, zIndex: 2000,
                    background: 'rgba(7, 22, 48, 0.72)', backdropFilter: 'blur(4px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
                }}>
                    <div style={{
                        background: 'var(--color-surface)', borderRadius: 18, width: 'min(400px, 100%)',
                        padding: '28px 30px', boxShadow: '0 30px 80px rgba(4,14,30,0.5)', fontFamily: 'inherit',
                    }}>
                        <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', color: 'var(--color-ink)' }}>
                            {pendingAction === 'disable' ? 'Disable Two-Factor Authentication' : 'Regenerate Backup Codes'}
                        </h3>
                        <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--color-ink-muted)' }}>
                            {pendingAction === 'disable'
                                ? 'Confirm your password to turn off two-factor authentication for your account.'
                                : 'Confirm your password to invalidate your current backup codes and generate a new set.'}
                        </p>
                        <input
                            type="password" autoFocus placeholder="Current password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') submitPasswordAction(); }}
                            style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10, border: '1.5px solid var(--color-hairline)', fontSize: '0.9rem', outline: 'none', marginBottom: 16, background: 'var(--color-surface)', color: 'var(--color-ink)' }}
                        />
                        <div style={{ display: 'flex', gap: 10 }}>
                            <button type="button" onClick={closePrompt} disabled={busy}
                                style={{ flex: 1, padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--color-hairline)', background: 'transparent', color: 'var(--color-ink-muted)', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                                Cancel
                            </button>
                            <button type="button" onClick={submitPasswordAction} disabled={busy}
                                style={{ flex: 1, padding: '11px 14px', borderRadius: 10, border: 'none', background: pendingAction === 'disable' ? 'var(--color-danger)' : 'var(--color-sidebar)', color: '#fff', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', fontFamily: 'inherit', opacity: busy ? 0.7 : 1 }}>
                                {busy ? 'Please wait…' : 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {regeneratedCodes && (
                <div style={{
                    position: 'fixed', inset: 0, zIndex: 2000,
                    background: 'rgba(7, 22, 48, 0.72)', backdropFilter: 'blur(4px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
                }}>
                    <div style={{
                        background: 'var(--color-surface)', borderRadius: 18, width: 'min(440px, 100%)',
                        padding: '28px 30px', boxShadow: '0 30px 80px rgba(4,14,30,0.5)', fontFamily: 'inherit',
                    }}>
                        <BackupCodesReveal codes={regeneratedCodes} onDone={() => setRegeneratedCodes(null)} />
                    </div>
                </div>
            )}
        </>
    );
}
