import React, { useState, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import {
    sendVerificationEmail, verifyCode, resendVerificationCode,
    requestPasswordReset, verifyResetCode, resetPasswordWithCode,
} from '../../utils/emailService';
// Security-question recovery is DISABLED (no backend; not being built).
// SecurityQuestionsSetup.jsx / ChooseVerificationMethod.jsx / SecurityVerify.jsx are kept
// on disk for a possible future re-enable, but nothing routes to them.
import PasswordRuleChecklist from './PasswordRuleChecklist';
import { passwordMeetsAllRules } from '../../utils/passwordPolicy';
import styles from './AuthPage.module.css';
// Bundled logo asset (same as the navbar) — a public-path fetch of /favicon.png
// can 404/cache-break and leave a "disabled" broken-image icon on the panels.
import oryFolksMark from '../../assets/oryfolks-mark.png';
import { NETWORK_ERROR_MESSAGE } from '../../utils/apiError';

// Sign-in is by EMAIL only (the form never offers a username, even though the API
// would accept one). The password is only checked for being present: a length rule
// here would lock out any existing account whose password predates the current
// signup policy, and the server is the authority on whether it is correct.
const loginSchema = z.object({
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    password: z.string().min(1, 'Password is required'),
});

const EMPTY_SIGNUP_FORM = { username: '', email: '', password: '', confirmPassword: '' };
const EMPTY_CODE = ['', '', '', '', '', ''];
// The server accepts the signup only if the code was created < 15 min ago; stay inside that.
const VERIFIED_EMAIL_REUSE_MS = 14 * 60 * 1000;

/**
 * The switch links ("Forgot password?", "Sign up", "Sign In") are <a> elements without an href,
 * which the keyboard cannot reach or activate. This makes them proper buttons for assistive tech
 * and keyboard users — focusable, Enter/Space activates — without changing how they look.
 */
const asButton = (action) => ({
    role: 'button',
    tabIndex: 0,
    onClick: action,
    onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); }
    },
});

/**
 * Paste a whole 6-digit code into the six one-digit boxes. Without this, pasting
 * "123456" into the first box (maxLength=1) kept only the "1".
 */
const fillCodeFromPaste = (e, setCode, idPrefix, onFilled) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!digits) return;                       // not a code — leave the browser's default alone
    e.preventDefault();
    const next = [...EMPTY_CODE];
    digits.split('').forEach((d, i) => { next[i] = d; });
    setCode(next);
    onFilled();
    document.getElementById(`${idPrefix}${Math.min(digits.length, 5)}`)?.focus();
};

/**
 * Backup codes are issued as XXXX-XXXX and verified against that exact string. People
 * type them without the dash, or in lower case, from a printout — accept both.
 */
const normalizeBackupCode = (raw) => {
    const compact = raw.replace(/[\s-]/g, '').toUpperCase();
    return /^[A-Z0-9]{8}$/.test(compact) ? `${compact.slice(0, 4)}-${compact.slice(4)}` : raw.trim().toUpperCase();
};

const Auth = () => {
    const [isToggled, setIsToggled] = useState(false);
    const [showLoginPw, setShowLoginPw] = useState(false);
    const [showSignupPw, setShowSignupPw] = useState(false);
    const [showConfirmPw, setShowConfirmPw] = useState(false);

    // Email verification states
    const [showVerification, setShowVerification] = useState(false);
    const [verificationEmail, setVerificationEmail] = useState('');
    const [verificationCode, setVerificationCode] = useState(['', '', '', '', '', '']);
    const [isVerifying, setIsVerifying] = useState(false);
    const [verificationError, setVerificationError] = useState('');
    const [showSuccess, setShowSuccess] = useState(false);
    const [isResending, setIsResending] = useState(false);

    // Pending signup held in memory only until OTP verification completes
    const pendingUserRef = useRef(null);

    // Sign Up form values are CONTROLLED state, not read from the DOM on submit. The
    // form unmounts while the code screen is showing, so uncontrolled inputs came
    // back empty on "Back to Sign Up" and the person had to retype everything.
    const [signupForm, setSignupForm] = useState(EMPTY_SIGNUP_FORM);
    const [isSigningUp, setIsSigningUp] = useState(false);
    const setSignupField = (field) => (e) =>
        setSignupForm((f) => ({ ...f, [field]: e.target.value }));

    // Set once the emailed code has been ACCEPTED: { email, issuedAt }. If account
    // creation is then refused (username taken, …) the code is already spent, so on
    // the next attempt for the same email we reuse that verification instead of
    // sending a second code. The server still re-checks it (latest code used and
    // created < 15 min ago), so this only saves the user a round trip.
    const verifiedEmailRef = useRef(null);
    const otpIssuedAtRef = useRef(0);

    // Forgot-password flow: null | 'email' | 'code' | 'reset' | 'done'
    // (Email OTP is the only recovery method — the security-question path is disabled.)
    const [forgotStep, setForgotStep] = useState(null);
    const [forgotEmail, setForgotEmail] = useState('');
    const [showResetPw, setShowResetPw] = useState(false);
    const [resetPwValue, setResetPwValue] = useState('');

    // Resend cooldown — mirrors the backend's real 60s per-email OTP rate limit
    const [resendIn, setResendIn] = useState(0);
    useEffect(() => {
        if (resendIn <= 0) return;
        const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
        return () => clearTimeout(t);
    }, [resendIn]);

    const navigate = useNavigate();
    const location = useLocation();
    const { user, loading, login, verifyTwoFactorLogin, signup, completeRegistration, logout, changePassword } = useAuth();

    const {
        register: registerLogin,
        handleSubmit: handleLoginSubmit,
        // isSubmitting stays true for the whole async onLoginSubmit — used to lock the
        // button so a double-click can't send two logins (each failure counts toward
        // the server's 5-attempts lockout).
        formState: { errors: loginErrors, isSubmitting: isLoggingIn },
    } = useForm({ resolver: zodResolver(loginSchema) });

    // Fresher onboarding: after a login with an admin-issued TEMPORARY password,
    // prompt to set a real one before entering the app. { role, tempPassword }.
    const [pwPrompt, setPwPrompt] = useState(null);
    const [newPw, setNewPw] = useState('');
    const [confirmNewPw, setConfirmNewPw] = useState('');
    const [changingPw, setChangingPw] = useState(false);
    const [showPromptPw, setShowPromptPw] = useState({ first: false, confirm: false });

    // 2FA-at-login: the account had a correct password but requires a second
    // factor. twoFactorPendingPassword is held in memory only (same pattern as
    // pendingUserRef above) so the temp-password prompt still works correctly
    // if this account is ALSO on an admin-issued temporary password.
    const [showTwoFactor, setShowTwoFactor] = useState(false);
    const [twoFactorChallengeToken, setTwoFactorChallengeToken] = useState(null);
    const [twoFactorPendingPassword, setTwoFactorPendingPassword] = useState('');
    const [twoFactorCode, setTwoFactorCode] = useState(['', '', '', '', '', '']);
    const [useBackupCode, setUseBackupCode] = useState(false);
    const [backupCodeValue, setBackupCodeValue] = useState('');
    const [twoFactorError, setTwoFactorError] = useState('');
    const [verifyingTwoFactor, setVerifyingTwoFactor] = useState(false);

    // `replace` so the login page is not left in the history: with a push, the browser's
    // Back button from the dashboard returned to the sign-in form of a signed-in user.
    const navigateByRole = (role) => {
        if (location.state?.from) navigate(location.state.from.pathname + (location.state.from.search || ''), { replace: true });
        else if (role === 'admin') navigate('/admin', { replace: true });
        else if (role === 'hr') navigate('/hr', { replace: true });
        else if (role === 'manager') navigate('/manager', { replace: true });
        else navigate('/employee', { replace: true });
    };

    // Someone who already has a valid session and opens /auth (a bookmark, the Back
    // button, the landing page's Sign In link) is sent on to their dashboard instead of
    // being shown a login form. Decided ONCE, when the stored session has been read —
    // not on every `user` change, or logging in here would skip the temporary-password
    // prompt by redirecting the moment the session is set.
    const initialRedirectDone = useRef(false);
    useEffect(() => {
        if (loading || initialRedirectDone.current) return;
        initialRedirectDone.current = true;
        if (user) navigateByRole(user.role);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loading]);

    const handleTempPasswordChange = async () => {
        if (!newPw || !confirmNewPw) { toast('Please fill in both password fields'); return; }
        if (newPw !== confirmNewPw)  { toast.error('Passwords do not match'); return; }
        if (!passwordMeetsAllRules(newPw)) {
            toast.error('Password does not meet the strength requirements below.');
            return;
        }
        setChangingPw(true);
        try {
            await changePassword(pwPrompt.tempPassword, newPw);
            // Session on the temp password is retired — sign out (this also expires the
            // server cookie) and re-login fresh.
            logout();
            setPwPrompt(null);
            setNewPw(''); setConfirmNewPw('');
            setShowPromptPw({ first: false, confirm: false });
            toast.success('Password updated — please log in with your new password.');
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to change password.');
        } finally {
            setChangingPw(false);
        }
    };
    const { companyName } = useSettings();

    // Idle-session expiry landing (SEC-001): the api interceptor / idle watchdog
    // redirect here with ?session=expired after 30 minutes of inactivity.
    const expiredToastShown = useRef(false);
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        if (params.get('session') === 'expired' && !expiredToastShown.current) {
            expiredToastShown.current = true; // StrictMode double-effect guard
            toast.error('Your session has expired. Please log in again.');
            // Strip the flag so a manual refresh doesn't re-toast.
            navigate(location.pathname, { replace: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onLoginSubmit = async ({ email, password }) => {
        try {
            const result = await login(email, password);
            // Checked BEFORE result.success, matching the AuthContext contract:
            // the pending-2FA case deliberately returns success:false so any call
            // site that forgot to check twoFactorRequired fails safe here rather
            // than treating this as a completed login.
            if (result.twoFactorRequired) {
                setTwoFactorPendingPassword(password);
                setTwoFactorChallengeToken(result.challengeToken);
                setTwoFactorCode(EMPTY_CODE);
                setBackupCodeValue('');
                setUseBackupCode(false);
                setTwoFactorError('');
                setShowTwoFactor(true);
                return;
            }
            if (result.success) {
                if (result.mustChangePassword) {
                    // First login on the admin-issued temporary password — offer to
                    // set a real one now (or continue and be reminded next login).
                    setPwPrompt({ role: result.role, tempPassword: password });
                    return;
                }
                navigateByRole(result.role);
            } else {
                toast.error(result.message);
            }
        } catch (error) {
            console.error("Unexpected login error", error);
            toast.error("An unexpected error occurred. Please try again.");
        }
    };

    // ── 2FA-at-login handlers ───────────────────────────────────────────────
    const handleTwoFactorCodeChange = (index, value) => {
        if (value && !/^\d$/.test(value)) return;
        const next = [...twoFactorCode];
        next[index] = value;
        setTwoFactorCode(next);
        setTwoFactorError('');
        if (value && index < 5) {
            const nextInput = document.getElementById(`twofa-code-input-${index + 1}`);
            if (nextInput) nextInput.focus();
        }
    };

    const handleTwoFactorCodeKeyDown = (index, e) => {
        if (e.key === 'Backspace' && !twoFactorCode[index] && index > 0) {
            const prevInput = document.getElementById(`twofa-code-input-${index - 1}`);
            if (prevInput) prevInput.focus();
        }
        if (e.key === 'Enter') { e.preventDefault(); handleTwoFactorSubmit(); }
    };

    const closeTwoFactorScreen = () => {
        setShowTwoFactor(false);
        setTwoFactorChallengeToken(null);
        setTwoFactorPendingPassword('');
        setTwoFactorCode(EMPTY_CODE);
        setBackupCodeValue('');
        setTwoFactorError('');
    };

    const handleTwoFactorSubmit = async () => {
        if (verifyingTwoFactor) return;   // Enter key + button click must not submit twice
        const code = useBackupCode ? normalizeBackupCode(backupCodeValue) : twoFactorCode.join('');
        if (!useBackupCode && code.length !== 6) {
            setTwoFactorError('Please enter the complete 6-digit code');
            return;
        }
        if (useBackupCode && !code) {
            setTwoFactorError('Please enter a backup code');
            return;
        }

        setVerifyingTwoFactor(true);
        setTwoFactorError('');
        let result;
        try {
            result = await verifyTwoFactorLogin(twoFactorChallengeToken, code);
        } finally {
            setVerifyingTwoFactor(false);
        }

        if (result.success) {
            const passwordUsed = twoFactorPendingPassword;
            setShowTwoFactor(false);
            setTwoFactorChallengeToken(null);
            setTwoFactorPendingPassword('');
            if (result.mustChangePassword) {
                setPwPrompt({ role: result.role, tempPassword: passwordUsed });
                return;
            }
            navigateByRole(result.role);
        } else if (result.challengeExpired) {
            // The 5-minute challenge is spent: no code can ever work again, so don't leave
            // the person retrying on this screen — back to the sign-in form with the reason.
            closeTwoFactorScreen();
            toast.error(result.message);
        } else {
            setTwoFactorError(result.message);
        }
    };

    const handleSignUp = async (e) => {
        e.preventDefault();
        if (isSigningUp) return;   // a double-click used to fire two whole signups (two mails, a bogus error)

        const username = signupForm.username.trim();
        const email = signupForm.email.trim();
        const { password, confirmPassword } = signupForm;

        if (!username || !email || !password || !confirmPassword) {
            toast.error("Please fill in all fields");
            return;
        }

        if (password !== confirmPassword) {
            toast.error("Passwords do not match");
            return;
        }

        setIsSigningUp(true);
        try {
            // Validates the fields + password policy and checks the employee whitelist
            const result = await signup({ username, email, password });
            if (!result.success) {
                toast.error(result.message);
                return;
            }

            // Hold the pending signup in memory until the OTP is verified
            pendingUserRef.current = result.user;
            setVerificationEmail(email);
            setVerificationCode(EMPTY_CODE);
            setVerificationError('');

            // This email's code was already accepted a moment ago and only the account
            // creation failed (e.g. the username was taken): reuse that verification.
            const verified = verifiedEmailRef.current;
            if (verified && verified.email === email.toLowerCase()
                    && Date.now() - verified.issuedAt < VERIFIED_EMAIL_REUSE_MS) {
                await finishRegistration();
                return;
            }
            verifiedEmailRef.current = null;

            // Create Account → Verify Email (security-questions step disabled)
            await proceedToEmailVerification(email);
        } finally {
            setIsSigningUp(false);
        }
    };

    // Send the signup email OTP and show the verification screen
    const proceedToEmailVerification = async (email) => {
        try {
            const emailResult = await sendVerificationEmail(email);

            if (emailResult.success) {
                otpIssuedAtRef.current = Date.now();
                toast.success(`Verification code sent to ${email} - it expires in 10 minutes.`);
                setResendIn(60);
                setShowVerification(true);
            } else if (emailResult.rateLimited) {
                // A code was mailed to this address under a minute ago and is still valid
                // for 10 minutes (e.g. the person went Back and submitted again). Don't
                // strand them on the form — take them to the code screen to use it.
                otpIssuedAtRef.current = Date.now() - 60 * 1000;
                toast.info(`${emailResult.message} Use the code we already sent, or resend it shortly.`);
                setResendIn(60);
                setShowVerification(true);
            } else {
                toast.error(emailResult.message || 'Email sending failed - please try again or contact HR.');
            }
        } catch (error) {
            console.error('Verification email error', error);
            toast.error('Failed to send verification email. Please try again.');
        }
    };

    // Create the account for the (already verified) pending signup.
    const finishRegistration = async () => {
        const registrationResult = await completeRegistration(pendingUserRef.current);

        if (registrationResult.success) {
            pendingUserRef.current = null;
            verifiedEmailRef.current = null;
            setSignupForm(EMPTY_SIGNUP_FORM);
            setShowSignupPw(false);
            setShowConfirmPw(false);
            setShowVerification(false);
            setShowSuccess(true);
            toast.success('Email verified - your account has been created!');
            return;
        }

        // Refused AFTER the code was accepted (username/email taken, verification window
        // lapsed, …). The code is spent, so the code screen is a dead end — send the
        // person back to the Sign Up form, with the reason, and the fields still filled.
        if (/not verified/i.test(registrationResult.message)) {
            verifiedEmailRef.current = null;   // server no longer counts it; a fresh code is needed
        }
        setShowVerification(false);
        setVerificationCode(EMPTY_CODE);
        setVerificationError('');
        toast.error(registrationResult.message);
    };

    const handleVerificationCodeChange = (index, value) => {
        // Only allow numbers
        if (value && !/^\d$/.test(value)) return;

        const newCode = [...verificationCode];
        newCode[index] = value;
        setVerificationCode(newCode);
        setVerificationError('');

        // Auto-focus next input
        if (value && index < 5) {
            const nextInput = document.getElementById(`code-input-${index + 1}`);
            if (nextInput) nextInput.focus();
        }
    };

    const handleVerificationCodeKeyDown = (index, e) => {
        // Handle backspace
        if (e.key === 'Backspace' && !verificationCode[index] && index > 0) {
            const prevInput = document.getElementById(`code-input-${index - 1}`);
            if (prevInput) prevInput.focus();
        }
    };

    const handleVerifyCode = async () => {
        if (isVerifying) return;   // Enter key + button click must not verify twice
        const code = verificationCode.join('');

        if (code.length !== 6) {
            setVerificationError('Please enter the complete 6-digit code');
            return;
        }

        setIsVerifying(true);
        setVerificationError('');

        try {
            const result = await verifyCode(verificationEmail, code);

            if (result.success) {
                // The code is now spent. Remember that, so a refused account creation
                // (see finishRegistration) doesn't force a second code for the same email.
                verifiedEmailRef.current = {
                    email: verificationEmail.toLowerCase(),
                    issuedAt: otpIssuedAtRef.current || Date.now(),
                };
                // Complete registration with the in-memory pending user (never persisted)
                await finishRegistration();
            } else {
                setVerificationError(result.message);
            }
        } finally {
            setIsVerifying(false);
        }
    };

    const handleResendCode = async () => {
        setIsResending(true);
        setVerificationError('');

        try {
            // resendVerificationCode never throws — it RETURNS the outcome. It used to be
            // ignored, so a refused resend still announced "A new code has been sent".
            const result = await resendVerificationCode(verificationEmail);
            if (result.success) {
                otpIssuedAtRef.current = Date.now();
                verifiedEmailRef.current = null;
                setVerificationCode(EMPTY_CODE);
                setResendIn(60);
                toast.success('A new verification code has been sent to your email!');
            } else if (result.rateLimited) {
                setResendIn(60);
                setVerificationError(result.message);
            } else {
                setVerificationError(result.message || 'Failed to resend code. Please try again.');
            }
        } catch {
            setVerificationError('Failed to resend code. Please try again.');
        } finally {
            setIsResending(false);
        }
    };

    const handleSuccessComplete = () => {
        setShowSuccess(false);
        // Reset all states and land on Sign In
        setVerificationEmail('');
        setVerificationCode(EMPTY_CODE);
        pendingUserRef.current = null;
        verifiedEmailRef.current = null;
        setSignupForm(EMPTY_SIGNUP_FORM);
        setIsToggled(false);
    };

    // ── Forgot-password handlers ───────────────────────────────────────────────

    // Step 1: collect the email and send the reset code straight away — Email OTP
    // is the only recovery method (the choose-method step is disabled with the
    // security-question path).
    const handleForgotRequest = async (e) => {
        e.preventDefault();
        if (isVerifying) return;
        const email = new FormData(e.target).get('email')?.trim();
        if (!email) { toast.error('Please enter your email'); return; }

        setForgotEmail(email);
        setVerificationCode(EMPTY_CODE);
        setVerificationError('');

        setIsVerifying(true);
        let result;
        try {
            result = await requestPasswordReset(email);
        } finally {
            setIsVerifying(false);
        }

        if (result.success) {
            setResendIn(60);
            setForgotStep('code');
            toast.success(result.message);
        } else {
            toast.error(result.message);
        }
    };

    // Step 2: verify the emailed code on its OWN page (backend checks without
    // consuming the OTP — it is consumed only when the password is actually set).
    const handleForgotVerifyCode = async () => {
        if (isVerifying) return;   // Enter key + button click must not verify twice
        const code = verificationCode.join('');
        if (code.length !== 6) { setVerificationError('Please enter the complete 6-digit code'); return; }

        setIsVerifying(true);
        setVerificationError('');
        let result;
        try {
            result = await verifyResetCode(forgotEmail, code);
        } finally {
            setIsVerifying(false);
        }

        if (result.success) {
            toast.success('Code verified - set your new password.');
            setForgotStep('reset');
        } else {
            setVerificationError(result.message);
        }
    };

    // Step 3: new password entered twice, on its own page (live rule checklist).
    const handleForgotReset = async (e) => {
        e.preventDefault();
        if (isVerifying) return;
        const formData = new FormData(e.target);
        const newPassword = formData.get('newPassword');
        const confirmPassword = formData.get('confirmPassword');
        const code = verificationCode.join('');

        if (!passwordMeetsAllRules(newPassword)) { setVerificationError('Password does not meet all the rules below'); return; }
        if (newPassword !== confirmPassword) { setVerificationError('Passwords do not match'); return; }

        setIsVerifying(true);
        setVerificationError('');
        let result;
        try {
            result = await resetPasswordWithCode(forgotEmail, code, newPassword);
        } finally {
            setIsVerifying(false);
        }

        if (result.success) {
            setForgotStep('done');
        } else if (result.message === NETWORK_ERROR_MESSAGE || /password/i.test(result.message)) {
            // Nothing is wrong with the code (the server was unreachable, or the password was
            // refused): stay here so the person can simply try again.
            setVerificationError(result.message);
        } else {
            // The code itself was refused — expired, already used, or locked after too many
            // tries. Retyping the password can never fix that, so go back to the code step
            // (where Resend lives) with the reason, instead of stranding them on this page.
            setVerificationCode(EMPTY_CODE);
            setForgotStep('code');
            setVerificationError(result.message);
        }
    };

    const handleForgotResend = async () => {
        setIsResending(true);
        setVerificationError('');
        const result = await requestPasswordReset(forgotEmail);
        setIsResending(false);
        setVerificationCode(['', '', '', '', '', '']);
        // The server's own wording ("If this email is registered…"): it does not say whether a code went out.
        if (result.success) { setResendIn(60); toast.success(result.message); }
        else setVerificationError(result.message);
    };

    const closeForgotFlow = () => {
        setForgotStep(null);
        setForgotEmail('');
        setVerificationCode(['', '', '', '', '', '']);
        setVerificationError('');
        setShowResetPw(false);
        setResetPwValue('');
        setIsToggled(false);
    };

    // (Security-questions setup / choose-method / security-verify views removed —
    //  the components remain on disk for re-enabling once a backend exists.)

    // ── Forgot password: changed successfully ──────────────────────────────────
    if (forgotStep === 'done') {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">check_circle</i>
                            </div>
                            <h2>Password Changed</h2>
                            <p>Your password has been reset successfully. Sign in with your new password.</p>
                        </div>
                        <button
                            onClick={closeForgotFlow}
                            className={`${styles.submitButton} ${styles.verifyButton}`}
                        >
                            Back to Login
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ── Account-created success screen (post signup verification) ─────────────
    if (showSuccess) {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">check_circle</i>
                            </div>
                            <h2>Account Created</h2>
                            <p>Your email has been verified and your account is ready.</p>
                        </div>
                        <button
                            onClick={handleSuccessComplete}
                            className={`${styles.submitButton} ${styles.verifyButton}`}
                        >
                            Go to Sign In
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ── Forgot password: step 1 — email entry ─────────────────────────────────
    if (forgotStep === 'email') {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">lock_reset</i>
                            </div>
                            <h2>Forgot Password</h2>
                            <p>Enter your registered email and we'll send you a 6-digit reset code.</p>
                            <p>Left the company? Enter your work email: the code goes to your personal email on record.</p>
                        </div>
                        <form onSubmit={handleForgotRequest}>
                            <div className={styles.fieldWrapper}>
                                <input
                                    type="email"
                                    name="email"
                                    placeholder="yourname@oryfolks.com"
                                    autoComplete="email"
                                    required
                                />
                                <label>Email</label>
                                <i className="material-icons">email</i>
                            </div>
                            <button
                                type="submit"
                                disabled={isVerifying}
                                className={`${styles.submitButton} ${styles.verifyButton}`}
                            >
                                {isVerifying ? (<><span className={styles.spinner}></span>Sending...</>) : 'Send Reset Code'}
                            </button>
                        </form>
                        <button onClick={closeForgotFlow} className={styles.backButton}>
                            <i className="material-icons">arrow_back</i>
                            Back to Sign In
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ── Forgot password: step 2 — verification code (its own page) ────────────
    if (forgotStep === 'code') {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">pin</i>
                            </div>
                            <h2>Enter Verification Code</h2>
                            <p>Enter the 6-digit code sent to</p>
                            <strong>{forgotEmail}</strong>
                            <p>Left the company? Look in your personal email instead.</p>
                        </div>

                        <div className={styles.codeInputContainer}>
                            {verificationCode.map((digit, index) => (
                                <input
                                    key={index}
                                    id={`code-input-${index}`}
                                    type="text"
                                    inputMode="numeric"
                                    aria-label={`Reset code digit ${index + 1}`}
                                    maxLength="1"
                                    value={digit}
                                    onChange={(e) => handleVerificationCodeChange(index, e.target.value)}
                                    onKeyDown={(e) => {
                                        handleVerificationCodeKeyDown(index, e);
                                        if (e.key === 'Enter') { e.preventDefault(); handleForgotVerifyCode(); }
                                    }}
                                    onPaste={(e) => fillCodeFromPaste(e, setVerificationCode, 'code-input-', () => setVerificationError(''))}
                                    className={styles.codeInput}
                                    autoFocus={index === 0}
                                />
                            ))}
                        </div>

                        {verificationError && (
                            <div className={styles.errorMessage}>
                                <i className="material-icons">error_outline</i>
                                {verificationError}
                            </div>
                        )}

                        <button
                            onClick={handleForgotVerifyCode}
                            disabled={isVerifying}
                            className={`${styles.submitButton} ${styles.verifyButton}`}
                        >
                            {isVerifying ? (<><span className={styles.spinner}></span>Verifying...</>) : 'Verify Code'}
                        </button>

                        <div className={styles.resendSection}>
                            <p>Didn't receive the code?</p>
                            <button
                                onClick={handleForgotResend}
                                disabled={isResending || resendIn > 0}
                                className={styles.resendButton}
                            >
                                {isResending ? 'Sending...' : resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend Code'}
                            </button>
                            {/* Shown to everyone: the server never says which addresses have reached the limit. */}
                            <p>Codes are limited to one a minute and a few a day. If none arrives, try again tomorrow or ask your Admin.</p>
                        </div>

                        <button onClick={closeForgotFlow} className={styles.backButton}>
                            <i className="material-icons">arrow_back</i>
                            Back to Sign In
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ── Forgot password: step 3 — new password entered twice (its own page) ───
    if (forgotStep === 'reset') {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">lock_reset</i>
                            </div>
                            <h2>Set New Password</h2>
                            <p>Code verified for</p>
                            <strong>{forgotEmail}</strong>
                        </div>

                        <form onSubmit={handleForgotReset}>
                            <div className={styles.fieldWrapper}>
                                <input
                                    type={showResetPw ? 'text' : 'password'}
                                    name="newPassword"
                                    autoComplete="new-password"
                                    placeholder=" "
                                    value={resetPwValue}
                                    onChange={(e) => { setResetPwValue(e.target.value); setVerificationError(''); }}
                                    required
                                />
                                <label>New Password</label>
                                <i
                                    className="material-icons"
                                    onClick={() => setShowResetPw(!showResetPw)}
                                    style={{ cursor: 'pointer' }}
                                >
                                    {showResetPw ? 'visibility' : 'visibility_off'}
                                </i>
                            </div>
                            <div className={styles.fieldWrapper}>
                                <input
                                    type={showResetPw ? 'text' : 'password'}
                                    name="confirmPassword"
                                    autoComplete="new-password"
                                    placeholder=" "
                                    required
                                />
                                <label>Confirm Password</label>
                                <i className="material-icons">lock</i>
                            </div>

                            <PasswordRuleChecklist password={resetPwValue} />

                            {verificationError && (
                                <div className={styles.errorMessage}>
                                    <i className="material-icons">error_outline</i>
                                    {verificationError}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={isVerifying}
                                className={`${styles.submitButton} ${styles.verifyButton}`}
                            >
                                {isVerifying ? (<><span className={styles.spinner}></span>Resetting...</>) : 'Reset Password'}
                            </button>
                        </form>

                        <button
                            onClick={() => { setVerificationError(''); setForgotStep('code'); }}
                            className={styles.backButton}
                        >
                            <i className="material-icons">arrow_back</i>
                            Back to Code Entry
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ── 2FA required at login ──────────────────────────────────────────────
    if (showTwoFactor) {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">verified_user</i>
                            </div>
                            <h2>Two-Factor Authentication</h2>
                            <p>{useBackupCode
                                ? 'Enter one of your backup codes'
                                : 'Enter the 6-digit code from your authenticator app'}</p>
                        </div>

                        {!useBackupCode ? (
                            <div className={styles.codeInputContainer}>
                                {twoFactorCode.map((digit, index) => (
                                    <input
                                        key={index}
                                        id={`twofa-code-input-${index}`}
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Authenticator code digit ${index + 1}`}
                                        maxLength="1"
                                        value={digit}
                                        onChange={(e) => handleTwoFactorCodeChange(index, e.target.value)}
                                        onKeyDown={(e) => handleTwoFactorCodeKeyDown(index, e)}
                                        onPaste={(e) => fillCodeFromPaste(e, setTwoFactorCode, 'twofa-code-input-', () => setTwoFactorError(''))}
                                        className={styles.codeInput}
                                        autoFocus={index === 0}
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className={styles.fieldWrapper}>
                                <input
                                    type="text"
                                    placeholder=" "
                                    value={backupCodeValue}
                                    onChange={(e) => { setBackupCodeValue(e.target.value.toUpperCase()); setTwoFactorError(''); }}
                                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleTwoFactorSubmit(); } }}
                                    aria-label="Backup code"
                                    autoComplete="off"
                                    autoFocus
                                    style={{ textTransform: 'uppercase' }}
                                />
                                <label>Backup code</label>
                                <i className="material-icons">vpn_key</i>
                            </div>
                        )}

                        {twoFactorError && (
                            <div className={styles.errorMessage}>
                                <i className="material-icons">error_outline</i>
                                {twoFactorError}
                            </div>
                        )}

                        <button
                            onClick={handleTwoFactorSubmit}
                            disabled={verifyingTwoFactor}
                            className={`${styles.submitButton} ${styles.verifyButton}`}
                        >
                            {verifyingTwoFactor ? (<><span className={styles.spinner}></span>Verifying...</>) : 'Verify'}
                        </button>

                        <div className={styles.resendSection}>
                            <button
                                onClick={() => {
                                    setUseBackupCode(!useBackupCode);
                                    setTwoFactorError('');
                                    setTwoFactorCode(['', '', '', '', '', '']);
                                    setBackupCodeValue('');
                                }}
                                className={styles.resendButton}
                            >
                                {useBackupCode ? 'Use authenticator code instead' : 'Use a backup code instead'}
                            </button>
                        </div>

                        <button onClick={closeTwoFactorScreen} className={styles.backButton}>
                            <i className="material-icons">arrow_back</i>
                            Back to Sign In
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Show verification screen
    if (showVerification) {
        return (
            <div className={styles.authContainer}>
                <div className={styles.verificationWrapper}>
                    <div className={styles.verificationCard}>
                        <div className={styles.verificationHeader}>
                            <div className={styles.emailIcon}>
                                <i className="material-icons">mark_email_read</i>
                            </div>
                            <h2>Verify Your Email</h2>
                            <p>We've sent a 6-digit verification code to</p>
                            <strong>{verificationEmail}</strong>
                        </div>

                        <div className={styles.codeInputContainer}>
                            {verificationCode.map((digit, index) => (
                                <input
                                    key={index}
                                    id={`code-input-${index}`}
                                    type="text"
                                    inputMode="numeric"
                                    aria-label={`Verification code digit ${index + 1}`}
                                    maxLength="1"
                                    value={digit}
                                    onChange={(e) => handleVerificationCodeChange(index, e.target.value)}
                                    onKeyDown={(e) => {
                                        handleVerificationCodeKeyDown(index, e);
                                        if (e.key === 'Enter') { e.preventDefault(); handleVerifyCode(); }
                                    }}
                                    onPaste={(e) => fillCodeFromPaste(e, setVerificationCode, 'code-input-', () => setVerificationError(''))}
                                    className={styles.codeInput}
                                    autoFocus={index === 0}
                                />
                            ))}
                        </div>

                        {verificationError && (
                            <div className={styles.errorMessage}>
                                <i className="material-icons">error_outline</i>
                                {verificationError}
                            </div>
                        )}

                        <button
                            onClick={handleVerifyCode}
                            disabled={isVerifying}
                            className={`${styles.submitButton} ${styles.verifyButton}`}
                        >
                            {isVerifying ? (
                                <>
                                    <span className={styles.spinner}></span>
                                    Verifying...
                                </>
                            ) : (
                                'Verify Email'
                            )}
                        </button>

                        <div className={styles.resendSection}>
                            <p>Didn't receive the code?</p>
                            <button
                                onClick={handleResendCode}
                                disabled={isResending || resendIn > 0}
                                className={styles.resendButton}
                            >
                                {isResending ? 'Sending...' : resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend Code'}
                            </button>
                        </div>

                        <button
                            onClick={() => {
                                // Back to the Sign Up form (isToggled is still true, and the
                                // fields are kept in signupForm) so a mistyped email is a quick fix.
                                setShowVerification(false);
                                setVerificationCode(EMPTY_CODE);
                                setVerificationError('');
                            }}
                            className={styles.backButton}
                        >
                            <i className="material-icons">arrow_back</i>
                            Back to Sign Up
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Main auth screen (login/signup)
    return (
        <div className={styles.authContainer}>
            <div className={`${styles.authWrapper} ${isToggled ? styles.toggled : ''}`}>

                {/* Background Shapes */}
                <div className={styles.backgroundShape}></div>
                <div className={styles.secondaryShape}></div>

                {/* Sign In Panel */}
                <div className={`${styles.credentialsPanel} ${styles.signin}`}>
                    <h2 className={styles.slideElement}>Sign In</h2>
                    {/* noValidate: the zod schema owns validation, so BOTH fields show the same inline
                        messages. Without it the browser's own tooltip pre-empted the email message
                        (type="email") while the password message appeared inline. */}
                    <form className={styles.slideElement} onSubmit={handleLoginSubmit(onLoginSubmit)} autoComplete="on" noValidate>
                        <div className={styles.fieldWrapper}>
                            <input
                                type="email"
                                placeholder="yourname@oryfolks.com"
                                autoComplete="username"
                                {...registerLogin('email')}
                            />
                            <label>Email</label>
                            <i className="material-icons">email</i>
                        </div>
                        {loginErrors.email && (
                            <p style={{ color: '#ff6b6b', fontSize: 12, margin: '-8px 0 8px' }}>{loginErrors.email.message}</p>
                        )}
                        <div className={styles.fieldWrapper}>
                            <input
                                type={showLoginPw ? "text" : "password"}
                                autoComplete="current-password"
                                placeholder=" "
                                {...registerLogin('password')}
                            />
                            <label>Password</label>
                            <i
                                className="material-icons"
                                onClick={() => setShowLoginPw(!showLoginPw)}
                                style={{ cursor: 'pointer' }}
                            >
                                {showLoginPw ? 'visibility' : 'visibility_off'}
                            </i>
                        </div>
                        {loginErrors.password && (
                            <p style={{ color: '#ff6b6b', fontSize: 12, margin: '-8px 0 8px' }}>{loginErrors.password.message}</p>
                        )}
                        <button type="submit" disabled={isLoggingIn} className={styles.submitButton}>
                            {isLoggingIn ? 'Signing in…' : 'Sign In'}
                        </button>
                    </form>
                    <div className={`${styles.switchLink} ${styles.slideElement}`}>
                        <a {...asButton(() => { setVerificationError(''); setForgotStep('email'); })}>Forgot password?</a>
                    </div>
                    <div className={`${styles.switchLink} ${styles.slideElement}`}>
                        Don't have an account? <a className="register-trigger" {...asButton(() => setIsToggled(true))}>Sign up</a>
                    </div>
                </div>

                {/* Sign Up Panel */}
                <div className={`${styles.credentialsPanel} ${styles.signup}`}>
                    <h2 className={styles.slideElement}>Sign Up</h2>
                    <form className={styles.slideElement} onSubmit={handleSignUp} autoComplete="on">
                        <div className={styles.fieldWrapper}>
                            <input
                                type="text"
                                name="username"
                                // Not "name"/"username": password managers pair the saved password
                                // with whichever field says "username", and sign-in is by EMAIL —
                                // so the email field below carries that hint instead.
                                autoComplete="nickname"
                                placeholder=" "
                                value={signupForm.username}
                                onChange={setSignupField('username')}
                                required
                            />
                            <label>Username</label>
                            <i className="material-icons">person</i>
                        </div>
                        <div className={styles.fieldWrapper}>
                            <input
                                type="email"
                                name="email"
                                placeholder="yourname@oryfolks.com"
                                autoComplete="username"
                                value={signupForm.email}
                                onChange={setSignupField('email')}
                                required
                            />
                            <label>Email</label>
                            <i className="material-icons">email</i>
                        </div>
                        <div className={styles.fieldWrapper}>
                            <input
                                type={showSignupPw ? "text" : "password"}
                                name="password"
                                autoComplete="new-password"
                                placeholder=" "
                                value={signupForm.password}
                                onChange={setSignupField('password')}
                                required
                            />
                            <label>Password</label>
                            <i
                                className="material-icons"
                                onClick={() => setShowSignupPw(!showSignupPw)}
                                style={{ cursor: 'pointer' }}
                            >
                                {showSignupPw ? 'visibility' : 'visibility_off'}
                            </i>
                        </div>
                        <PasswordRuleChecklist password={signupForm.password} compact />
                        <div className={styles.fieldWrapper}>
                            <input
                                type={showConfirmPw ? "text" : "password"}
                                name="confirmPassword"
                                autoComplete="new-password"
                                placeholder=" "
                                value={signupForm.confirmPassword}
                                onChange={setSignupField('confirmPassword')}
                                required
                            />
                            <label>Confirm Password</label>
                            <i
                                className="material-icons"
                                onClick={() => setShowConfirmPw(!showConfirmPw)}
                                style={{ cursor: 'pointer' }}
                            >
                                {showConfirmPw ? 'visibility' : 'visibility_off'}
                            </i>
                        </div>
                        {signupForm.confirmPassword && signupForm.confirmPassword !== signupForm.password && (
                            <p role="alert" style={{ color: '#ff6b6b', fontSize: 12, margin: '4px 0 0' }}>Passwords do not match</p>
                        )}
                        {/* Role selection removed for security - all new users default to Employee */}
                        {/* Only admins can assign HR/Manager/Admin roles after registration */}
                        <button type="submit" disabled={isSigningUp} className={styles.submitButton}>
                            {isSigningUp ? 'Please wait…' : 'Sign Up'}
                        </button>
                    </form>
                    <div className={`${styles.switchLink} ${styles.slideElement}`}>
                        Already have an account? <a className="login-trigger" {...asButton(() => setIsToggled(false))}>Sign In</a>
                    </div>
                </div>

                {/* Welcome Sign In Side (Right) - Visible initially */}
                <div className={`${styles.welcomeSection} ${styles.signin}`}>
                    <div className={styles.slideElement}>
                        <span style={{
                            marginBottom: 16, display: 'inline-flex',
                            background: '#fff', borderRadius: 14, padding: 10,
                            boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
                        }}>
                            <img src={oryFolksMark} alt="Ory Folks"
                                style={{ height: 44, width: 44, objectFit: 'contain', display: 'block' }} />
                        </span>
                        <h2>Where effort<br />officially becomes income.</h2>
                        <p>Every hour counted. Every rupee delivered.</p>
                    </div>
                    <div className={styles.slideElement}>
                        <button className={styles.submitButton} style={{ width: '150px', background: 'transparent', color: '#fff' }} onClick={() => setIsToggled(true)}>
                            Sign Up
                        </button>
                    </div>
                </div>

                {/* Welcome Sign Up Side (Left) - Hidden initially */}
                <div className={`${styles.welcomeSection} ${styles.signup}`}>
                    <div className={styles.slideElement}>
                        <span style={{
                            marginBottom: 16, display: 'inline-flex',
                            background: '#fff', borderRadius: 14, padding: 10,
                            boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
                        }}>
                            <img src={oryFolksMark} alt="Ory Folks"
                                style={{ height: 44, width: 44, objectFit: 'contain', display: 'block' }} />
                        </span>
                        <h2>You run the company.<br />We run payroll.</h2>
                        <p>Accurate, automated, and always on time.</p>
                    </div>
                    <div className={styles.slideElement}>
                        <button className={styles.submitButton} style={{ width: '150px', background: 'transparent', color: '#fff' }} onClick={() => setIsToggled(false)}>
                            Sign In
                        </button>
                    </div>
                </div>

            </div>

            <div className={styles.footer}>
                <p>{companyName} Payroll System &copy; 2026. <a href="#">Privacy Policy</a></p>
            </div>

            {/* ── First-login password change (fresher onboarding) ─────────────
                Shown when the account is still on its admin-issued temporary
                password. Styled to the auth theme: navy scrim, white card,
                amber-gradient primary action. */}
            {pwPrompt && (
                <div style={{
                    position: 'fixed', inset: 0, zIndex: 2000,
                    background: 'rgba(7, 22, 48, 0.72)', backdropFilter: 'blur(4px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18,
                }}>
                    <div className={styles.pwCard} style={{
                        background: '#fff', borderRadius: 18, width: 'min(430px, 100%)',
                        padding: '28px 30px', boxShadow: '0 30px 80px rgba(4,14,30,0.5)',
                        fontFamily: 'inherit',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
                            <span style={{ display: 'inline-flex', background: '#fff', borderRadius: 12, padding: 6, boxShadow: '0 4px 14px rgba(0,0,0,0.14)' }}>
                                <img src={oryFolksMark} alt="Ory Folks" style={{ height: 34, width: 34, objectFit: 'contain' }} />
                            </span>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.12rem', color: '#0f172a' }}>Set your own password</h3>
                                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                                    You signed in with a temporary password issued by the administrator.
                                </p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '18px 0 6px' }}>
                            <div className={styles.pwBox}>
                                <input
                                    type={showPromptPw.first ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    placeholder="New password"
                                    value={newPw}
                                    onChange={e => setNewPw(e.target.value)}
                                    autoFocus
                                    style={{ width: '100%', boxSizing: 'border-box', padding: '11px 46px 11px 13px', borderRadius: 10, border: '1.5px solid #cbd5e1', fontSize: '0.9rem', outline: 'none' }}
                                />
                                <button
                                    type="button"
                                    className={styles.pwEye}
                                    aria-label={showPromptPw.first ? 'Hide new password' : 'Show new password'}
                                    onClick={() => setShowPromptPw(s => ({ ...s, first: !s.first }))}
                                >
                                    <i className="material-icons" aria-hidden="true">{showPromptPw.first ? 'visibility' : 'visibility_off'}</i>
                                </button>
                            </div>
                            <div className={styles.pwBox}>
                                <input
                                    type={showPromptPw.confirm ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    placeholder="Confirm new password"
                                    value={confirmNewPw}
                                    onChange={e => setConfirmNewPw(e.target.value)}
                                    style={{ width: '100%', boxSizing: 'border-box', padding: '11px 46px 11px 13px', borderRadius: 10, border: `1.5px solid ${confirmNewPw && confirmNewPw !== newPw ? '#e5484d' : '#cbd5e1'}`, fontSize: '0.9rem', outline: 'none' }}
                                />
                                <button
                                    type="button"
                                    className={styles.pwEye}
                                    aria-label={showPromptPw.confirm ? 'Hide confirm password' : 'Show confirm password'}
                                    onClick={() => setShowPromptPw(s => ({ ...s, confirm: !s.confirm }))}
                                >
                                    <i className="material-icons" aria-hidden="true">{showPromptPw.confirm ? 'visibility' : 'visibility_off'}</i>
                                </button>
                            </div>
                            {confirmNewPw && confirmNewPw !== newPw && (
                                <span style={{ fontSize: '0.76rem', color: '#e5484d', fontWeight: 600 }}>Passwords do not match</span>
                            )}
                        </div>

                        <PasswordRuleChecklist password={newPw} />

                        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                            <button
                                onClick={handleTempPasswordChange}
                                disabled={changingPw}
                                className={styles.submitButton}
                                style={{ flex: 1, opacity: changingPw ? 0.7 : 1 }}
                            >
                                {changingPw ? 'Saving…' : 'Change Password'}
                            </button>
                            <button
                                onClick={() => { const role = pwPrompt.role; setPwPrompt(null); toast('We’ll remind you on your next login.'); navigateByRole(role); }}
                                disabled={changingPw}
                                style={{ flex: 1, padding: '11px 14px', borderRadius: 10, border: '1.5px solid #cbd5e1', background: '#fff', color: '#334155', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', fontFamily: 'inherit' }}
                            >
                                Remind me later
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Auth;
