import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { apiErrorMessage } from '../../utils/apiError';

const overlayStyle = {
    position: 'fixed', inset: 0, zIndex: 2000,
    background: 'rgba(7, 22, 48, 0.72)', backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
};

const cardStyle = {
    background: 'var(--color-surface)', borderRadius: 18, width: 'min(440px, 100%)',
    padding: '28px 30px', boxShadow: '0 30px 80px rgba(4,14,30,0.5)',
    fontFamily: 'inherit', maxHeight: '90vh', overflowY: 'auto',
};

const primaryBtnStyle = {
    padding: '11px 20px', background: 'var(--color-sidebar, #0C1C36)', color: '#fff',
    border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: 'pointer',
    fontFamily: 'inherit', width: '100%',
};

const secondaryBtnStyle = {
    padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--color-hairline)',
    background: 'transparent', color: 'var(--color-ink-muted)', fontWeight: 600,
    fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', width: '100%',
};

const codeInputStyle = {
    width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10,
    border: '1.5px solid var(--color-hairline)', fontSize: '1.1rem', letterSpacing: '0.3em',
    textAlign: 'center', outline: 'none', fontFamily: 'inherit', color: 'var(--color-ink)',
    background: 'var(--color-surface)',
};

/**
 * Shared "here are your backup codes, save them" step — used both by the
 * enable-2FA flow below and by UserSettings.jsx's regenerate-codes action, so
 * that one-time reveal UX isn't built twice.
 */
export function BackupCodesReveal({ codes, onDone }) {
    const [acknowledged, setAcknowledged] = useState(false);

    const copyAll = () => {
        navigator.clipboard.writeText(codes.join('\n'))
            .then(() => toast.success('Backup codes copied.'))
            .catch(() => toast.error('Could not copy — select and copy manually.'));
    };

    return (
        <div>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.12rem', color: 'var(--color-ink)' }}>Save your backup codes</h3>
            <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--color-ink-muted)' }}>
                Each code can be used once to sign in if you lose access to your authenticator app.
                They are shown only this one time.
            </p>
            <div style={{
                display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8,
                background: 'var(--color-surface-page)', border: '1px solid var(--color-hairline)',
                borderRadius: 10, padding: 16, marginBottom: 14,
            }}>
                {codes.map((code) => (
                    <code key={code} style={{ fontSize: '0.9rem', color: 'var(--color-ink)', fontFamily: 'var(--font-mono, monospace)' }}>
                        {code}
                    </code>
                ))}
            </div>
            <button type="button" onClick={copyAll} style={{ ...secondaryBtnStyle, marginBottom: 14 }}>
                Copy all codes
            </button>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.82rem', color: 'var(--color-ink)', marginBottom: 16, cursor: 'pointer' }}>
                <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} style={{ marginTop: 2 }} />
                I've saved these codes somewhere safe. I understand they won't be shown again.
            </label>
            <button type="button" onClick={onDone} disabled={!acknowledged}
                style={{ ...primaryBtnStyle, opacity: acknowledged ? 1 : 0.5, cursor: acknowledged ? 'pointer' : 'not-allowed' }}>
                Done
            </button>
        </div>
    );
}

/** Full enrollment flow: setup (QR + manual secret) -> confirm code -> reveal backup codes. */
export default function TwoFactorSetupModal({ onClose, onEnabled }) {
    const [step, setStep] = useState('loading'); // loading | scan | verifying | codes
    const [secret, setSecret] = useState('');
    const [qrDataUrl, setQrDataUrl] = useState(null);
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [backupCodes, setBackupCodes] = useState([]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { data } = await api.post('/employee/2fa/setup');
                if (cancelled) return;
                const result = data?.data || {};
                setSecret(result.secret);

                // Client-side QR rendering only — the secret must never be sent to a
                // third-party QR-image API, which would leak it over the network.
                const QRCode = (await import('qrcode')).default;
                const dataUrl = await QRCode.toDataURL(result.otpauthUri, { width: 220, margin: 1 });
                if (!cancelled) setQrDataUrl(dataUrl);
                if (!cancelled) setStep('scan');
            } catch (e) {
                if (!cancelled) {
                    toast.error(apiErrorMessage(e, 'Could not start 2FA setup.'));
                    onClose();
                }
            }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const copySecret = () => {
        navigator.clipboard.writeText(secret)
            .then(() => toast.success('Secret copied.'))
            .catch(() => toast.error('Could not copy — select and copy manually.'));
    };

    const handleVerify = async () => {
        if (step === 'verifying') return;   // Enter + button click must not confirm twice
        if (code.length !== 6) { setError('Enter the 6-digit code from your authenticator app'); return; }
        setStep('verifying');
        setError('');
        try {
            const { data } = await api.post('/employee/2fa/confirm', { code });
            setBackupCodes(data?.data?.backupCodes || []);
            setStep('codes');
        } catch (e) {
            // A server that cannot be reached is not "Invalid code" — the code may well be right.
            setError(apiErrorMessage(e, 'Invalid code'));
            setStep('scan');
        }
    };

    return (
        <div style={overlayStyle}>
            <div style={cardStyle}>
                {step === 'loading' && (
                    <p style={{ textAlign: 'center', color: 'var(--color-ink-muted)', margin: '20px 0' }}>Setting up…</p>
                )}

                {(step === 'scan' || step === 'verifying') && (
                    <>
                        <h3 style={{ margin: '0 0 6px', fontSize: '1.12rem', color: 'var(--color-ink)' }}>Set up Two-Factor Authentication</h3>
                        <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--color-ink-muted)' }}>
                            Scan this QR code with Google Authenticator, Authy, or any TOTP app.
                        </p>
                        {qrDataUrl && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                                <img src={qrDataUrl} alt="Two-factor authentication QR code" width={220} height={220}
                                    style={{ borderRadius: 10, border: '1px solid var(--color-hairline)' }} />
                            </div>
                        )}
                        <p style={{ margin: '0 0 6px', fontSize: '0.78rem', color: 'var(--color-ink-muted)' }}>Can't scan? Enter this key manually:</p>
                        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                            <code style={{
                                flex: 1, fontSize: '0.85rem', padding: '9px 12px', borderRadius: 8,
                                background: 'var(--color-surface-page)', border: '1px solid var(--color-hairline)',
                                color: 'var(--color-ink)', overflowWrap: 'anywhere', fontFamily: 'var(--font-mono, monospace)',
                            }}>{secret}</code>
                            <button type="button" onClick={copySecret} style={{ ...secondaryBtnStyle, width: 'auto', padding: '0 14px' }}>Copy</button>
                        </div>

                        <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 6 }}>
                            Enter the 6-digit code
                        </label>
                        <input
                            type="text" inputMode="numeric" maxLength={6} value={code} autoFocus
                            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleVerify(); } }}
                            aria-label="6-digit authenticator code"
                            autoComplete="one-time-code"
                            style={{ ...codeInputStyle, marginBottom: 10 }}
                            placeholder="000000"
                        />
                        {error && <p style={{ color: 'var(--color-danger)', fontSize: '0.8rem', margin: '0 0 12px' }}>{error}</p>}

                        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                            <button type="button" onClick={onClose} style={secondaryBtnStyle} disabled={step === 'verifying'}>Cancel</button>
                            <button type="button" onClick={handleVerify} style={primaryBtnStyle} disabled={step === 'verifying'}>
                                {step === 'verifying' ? 'Verifying…' : 'Verify & Enable'}
                            </button>
                        </div>
                    </>
                )}

                {step === 'codes' && (
                    <BackupCodesReveal codes={backupCodes} onDone={() => { onEnabled(); onClose(); }} />
                )}
            </div>
        </div>
    );
}
