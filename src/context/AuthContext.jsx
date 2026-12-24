import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import { beginSignInSwap, endSignInSwap } from '../services/signInSwap';
import {
    accountOf, getToken, getEmployeeId, getEmployeeName, adoptLatestSignIn, saveSignIn, saveToken, clearSignIn,
} from '../services/signIn';
import { apiErrorMessage } from '../utils/apiError';
import { firstPasswordError } from '../utils/passwordPolicy';
import { sessionNeverExpires } from '../utils/sessionExpiry';

const AuthContext = createContext(null);

// The sign-in itself (the JWT issued by Spring Security, the employee ID and the name) is kept per TAB: see services/signIn.js.
// The two keys below are about this PC and stay shared by every tab.

// ── Idle-session policy (SEC-001) ─────────────────────────────────────────────
// A session expires after 30 minutes WITHOUT user activity. While the user is
// active, the token is silently re-issued (sliding window) so they are never
// interrupted; once idle past the limit, we log out locally AND the 30-minute
// server-side token lapses, so stale tokens are refused server-side too.
const IDLE_LIMIT_MS     = 30 * 60 * 1000; // forced logout after this much inactivity
const IDLE_CHECK_MS     = 60 * 1000;      // how often the watchdog checks (also the refresh cadence while active)
const ACTIVITY_KEY      = 'ofps_last_activity';       // shared across tabs: last human activity (ms epoch)
const CLOCK_OFFSET_KEY  = 'ofps_clock_offset_ms';      // server clock minus this PC's clock, from the token's iat
const ACTIVITY_WRITE_MS = 5 * 1000;                    // throttle for the shared activity write

// Events that count as "the human is here". Deliberately NOT including a raw
// 'mousemove' — see markPointerActivity below.
//
// Bound in the CAPTURE phase on `document`, not on `window`: 'scroll' does not
// bubble, and the only scroll container in the app is the inner .mainContent div
// (DashboardLayout.module.css), so a window-phase listener never saw a single
// page scroll. Capture-phase on document sees them all.
const ACTIVITY_EVENTS   = ['mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'];

/** Decode a backend JWT payload (no verification — the server verifies on every call). */
const decodeJwtPayload = (token) => {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid token format');
    return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
};

/** Remember this PC's clock error from a token's `iat` (server time); see storeToken. */
const rememberClock = (token) => {
    try {
        const { iat } = decodeJwtPayload(token);
        if (iat) localStorage.setItem(CLOCK_OFFSET_KEY, String(iat * 1000 - Date.now()));
    } catch { /* unreadable token — fall back to the raw client clock */ }
};

/**
 * Store a freshly issued access token (for this tab, and as the latest sign-in when it is the same account) together with
 * this PC's clock error. The token's `exp` is server time; a PC whose clock runs ahead would otherwise see a healthy token
 * as expired and log an active user out early.
 */
const storeToken = (token) => {
    saveToken(token);
    rememberClock(token);
};

/** A completed sign-in, for this tab. The previous account's ID and name go too: they must never sit beside another account's token. */
const storeSignIn = (token, employeeId, name) => {
    saveSignIn(token, employeeId, name);
    rememberClock(token);
};

const clearSession = () => {
    clearSignIn();
    // Legacy keys from the removed client-side token machinery
    localStorage.removeItem('ofps_refresh_token');
    localStorage.removeItem('ofps_user');
};

/**
 * A tab that took a copy of the latest sign-in holds the same token as the tab it came from. Swap it for one issued to this
 * tab alone, so that signing out here does not end that other tab's sign-in. Best effort: the copy keeps working meanwhile.
 */
const renewOwnToken = (copied) => {
    Promise.resolve(api.post('/auth/refresh-session'))
        .then((res) => {
            const fresh = res?.data?.accessToken;
            if (fresh && getToken() === copied) storeToken(fresh);
        })
        .catch(() => { /* a 401 is handled by the api interceptor; anything else is retried by the next renewal */ });
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    /**
     * Initialize auth state from the stored backend JWT.
     * The access token lasts 30 minutes (app.jwt.expiration). It is re-issued by
     * POST /auth/refresh-session while the user is active — see the idle watchdog
     * below, which also hard-expires the session once the token lapses.
     */
    useEffect(() => {
        try {
            // A new tab starts from the most recent sign-in; a reloaded tab keeps its own.
            const adopted = adoptLatestSignIn();
            const accessToken = getToken();
            if (accessToken) {
                const payload = decodeJwtPayload(accessToken);
                // Compare in SERVER time: this PC's clock may be minutes off (see storeToken).
                const clockOffset = Number(localStorage.getItem(CLOCK_OFFSET_KEY)) || 0;
                const isExpired = payload.exp && (payload.exp * 1000 < Date.now() + clockOffset);

                if (isExpired) {
                    clearSession();
                } else if (payload.sub && payload.role) {
                    setUser({
                        username: payload.sub,
                        role: payload.role,
                        email: payload.email,
                        id: payload.id,
                        employeeId: getEmployeeId(),
                        name: getEmployeeName() || null,
                        ...payload,
                    });
                    if (adopted) renewOwnToken(accessToken);
                } else {
                    // Structurally invalid — clear it
                    clearSession();
                }
            }
        } catch (error) {
            console.warn('Session restore failed - clearing session:', error.message);
            clearSession();
        } finally {
            setLoading(false);
        }
    }, []);

    /**
     * Login — real backend authentication (POST /api/auth/login).
     */
    const login = async (emailOrUsername, password) => {
        try {
            const response = await api.post('/auth/login', {
                usernameOrEmail: emailOrUsername,
                password
            });

            // Every path below RETURNS a result object. This used to fall off the end
            // (returning undefined) on an empty body, and the caller's `result.success`
            // then threw a TypeError.
            const data = response?.data;
            if (!data) {
                return { success: false, message: 'Login failed. The server sent an empty response — please try again.' };
            }

            const { accessToken, twoFactorRequired, challengeToken, username, role, email, id, employeeId, name, mustChangePassword } = data;

            // Password verified but this account requires a second factor — no
            // session exists yet. success:false is DELIBERATE: accessToken is null
            // here, so if any call site skipped checking twoFactorRequired it must
            // fail safe into the error branch rather than acting as if logged in
            // (the alternative — success:true — risks localStorage.setItem(TOKEN_KEY,
            // null) storing the literal string "null" and setUser() making the app
            // believe the session is real).
            if (twoFactorRequired) {
                if (!challengeToken) {
                    return { success: false, message: 'Could not start two-factor verification. Please sign in again.' };
                }
                return { success: false, twoFactorRequired: true, challengeToken, username };
            }

            // A "successful" response with no token would otherwise store the literal
            // string "undefined" as the session and treat the user as signed in.
            if (!accessToken) {
                return { success: false, message: 'Login failed. The server did not issue a session — please try again.' };
            }

            const userData = { username, role, email, id, employeeId, name, leaver: !!data.leaver };

            storeSignIn(accessToken, employeeId, name);
            setUser(userData);

            // Fresher onboarding: still on the admin-issued temporary password →
            // the auth page shows the change-password prompt before proceeding.
            return { success: true, role, mustChangePassword: !!mustChangePassword };
        } catch (error) {
            console.error('Login failed:', error);
            // 401 → the server's "Invalid username or password"; 429 → its lockout
            // message; no response at all → "cannot reach the server" (it used to say
            // "check your credentials", blaming the password for an outage).
            return {
                success: false,
                message: apiErrorMessage(error, 'Login failed. Please check your credentials.')
            };
        }
    };

    /**
     * Completes a login that login() flagged twoFactorRequired, once the user has
     * supplied a TOTP or backup code (POST /auth/2fa/verify-login). On success this
     * establishes the session exactly like a normal login completion.
     */
    const verifyTwoFactorLogin = async (challengeToken, code) => {
        try {
            const response = await api.post('/auth/2fa/verify-login', { challengeToken, code });

            // Like login(): always return a result. Falling off the end gave the caller
            // `undefined`, and `result.success` then threw with the spinner stuck on.
            const data = response?.data;
            if (!data?.accessToken) {
                return { success: false, message: 'Verification failed. The server did not issue a session — please sign in again.' };
            }

            const { accessToken, username, role, email, id, employeeId, name, mustChangePassword } = data;
            const userData = { username, role, email, id, employeeId, name, leaver: !!data.leaver };

            storeSignIn(accessToken, employeeId, name);
            setUser(userData);

            return { success: true, role, mustChangePassword: !!mustChangePassword };
        } catch (error) {
            const message = apiErrorMessage(error, 'Invalid code. Please try again.');
            return {
                success: false,
                message,
                // The 5-minute challenge is gone (expired / already used): re-typing the code
                // can never work, the person has to sign in again.
                challengeExpired: error.response?.status === 400 && /expired|sign in again/i.test(message),
            };
        }
    };

    /**
     * Logout — clears the local session AND asks the server to expire the httpOnly
     * access_token cookie (POST /auth/logout, best effort).
     *
     * Clearing localStorage alone is not a logout: the cookie survived, and the backend's
     * JwtAuthenticationFilter reads the cookie BEFORE the Authorization header, so the
     * browser stayed authenticated for the rest of the token's 30 minutes. Nearly every
     * caller (the header's Log out menu) only called logout(), never the endpoint.
     */
    const logout = useCallback(() => {
        // The server revokes whatever token this request carries (cookie and/or Bearer
        // header), so the Bearer token is captured HERE, before clearSession() wipes it:
        // axios attaches headers asynchronously, after this function has returned, and
        // would find nothing in localStorage. Without this a browser that dropped the
        // cookie (e.g. a Secure cookie on plain http) could never revoke its session.
        const token = getToken();
        try {
            // Promise.resolve: tolerate a mocked/stubbed api.post that returns nothing.
            Promise.resolve(api.post(
                '/auth/logout', null,
                token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
            )).catch(() => {});
        } catch { /* best effort — the local session is cleared below regardless */ }
        setUser(null);
        clearSession();
    }, []);

    /**
     * Change your own password. The server ends every sign-in made with the old one — other browsers, other devices, and
     * the one sending this — and answers with a new token for this browser, which is stored here so the person stays
     * signed in. A refusal (wrong current password, weak new one) is thrown to the caller and changes nothing.
     */
    const changePassword = useCallback(async (currentPassword, newPassword) => {
        beginSignInSwap();
        try {
            const response = await api.post('/auth/change-password', { currentPassword, newPassword });
            const token = response?.data?.accessToken;
            // Only over this account's own sign-in: if the browser signed out or switched account meanwhile, leave that be.
            if (token && accountOf(token) === accountOf(getToken())) storeToken(token);
            return response;
        } finally {
            endSignInSwap();
        }
    }, []);

    // ── One sign-in per TAB ──────────────────────────────────────────────────
    // Each tab holds its own sign-in (services/signIn.js) and sends its own token, so two tabs can be two different accounts
    // at once and nothing another tab does changes this one. (It used to be one sign-in per browser, and a tab followed
    // whoever signed in last; testers then had to use a private window for a second account.) A tab whose own sign-in ends
    // is refused by the server (401) and goes to the sign-in page by itself, see services/api.js.

    // ── Idle timeout + sliding session (SEC-001) ─────────────────────────────
    const lastActivityRef = useRef(Date.now());
    const lastPointerRef  = useRef({ x: null, y: null });

    useEffect(() => {
        if (!user) return undefined;

        lastActivityRef.current = Date.now();

        let lastSharedWrite = 0;
        const markActivity = () => {
            const now = Date.now();
            lastActivityRef.current = now;
            // Other tabs of this app read this, so an idle background tab can never log out
            // the tab the person is actually working in (the token/session is shared).
            if (now - lastSharedWrite >= ACTIVITY_WRITE_MS) {
                lastSharedWrite = now;
                try { localStorage.setItem(ACTIVITY_KEY, String(now)); } catch { /* storage blocked */ }
            }
        };
        markActivity();
        // 0 → the first tick after mount renews the token (a page reload is itself activity, and the
        // stored token may be old).
        let lastRefreshAt = 0;

        // A 'mousemove' only counts when the POINTER actually moved.
        //
        // This is what defeated the idle timeout (QA SEC-001): the browser emits
        // mousemove whenever content shifts beneath a stationary cursor, and this
        // app re-renders on its own constantly — notification polling every 30s,
        // the dashboard "x min ago" ticker every 30s, a 60s dashboard refetch, the
        // sidebar badge every 60s, plus the payroll-run pollers. One spurious event
        // per 10 minutes was enough to reset the idle clock AND trigger a token
        // refresh, so an untouched machine renewed its session forever.
        // Comparing coordinates distinguishes the two cases exactly: a real move
        // changes clientX/clientY, a layout shift under a still cursor does not.
        const markPointerActivity = (e) => {
            const prev = lastPointerRef.current;
            if (prev.x === e.clientX && prev.y === e.clientY) return;
            lastPointerRef.current = { x: e.clientX, y: e.clientY };
            markActivity();
        };

        const listenerOpts = { passive: true, capture: true };
        ACTIVITY_EVENTS.forEach(ev =>
            document.addEventListener(ev, markActivity, listenerOpts));
        document.addEventListener('mousemove', markPointerActivity, listenerOpts);

        const expireSession = () => {
            logout();   // clears local state AND expires the httpOnly cookie (POST /auth/logout)
            window.location.replace('/auth?session=expired');
        };

        /**
         * Milliseconds of life left in the stored JWT. 0 when it is absent,
         * unreadable or already past `exp`; Infinity for the (unexpected) case of
         * a token with no `exp` claim, which must not be treated as expired.
         */
        const msUntilTokenExpiry = () => {
            const token = getToken();
            if (!token) return 0;
            try {
                const { exp } = decodeJwtPayload(token);
                if (!exp) return Infinity;
                const offset = Number(localStorage.getItem(CLOCK_OFFSET_KEY)) || 0;
                return Math.max(0, exp * 1000 - (Date.now() + offset));
            } catch {
                return 0;
            }
        };

        const tick = setInterval(async () => {
            const lastActive = Math.max(lastActivityRef.current,
                Number(localStorage.getItem(ACTIVITY_KEY)) || 0);
            const idleFor = Date.now() - lastActive;

            const msLeft = msUntilTokenExpiry();

            // 0. Hard backstop: the client session may never outlive the server
            //    token. Independent of any activity heuristic, so even if activity
            //    detection is fooled again the session still cannot survive past
            //    the JWT's own expiry.
            if (msLeft <= 0) {
                expireSession();
                return;
            }

            // Session expiry is switched off on the server: the token lasts a year, so there is no idle limit and nothing to
            // renew. (The hard backstop above still ends a session whose token has really lapsed.)
            if (sessionNeverExpires()) return;

            // 1. Idle past the limit → hard logout with the session-expired message.
            if (idleFor >= IDLE_LIMIT_MS) {
                expireSession();
                return;
            }

            // 2. Active user → slide the token. Any activity since the last refresh renews it, so the
            //    token always outlives the last click by the full 30 minutes. (It used to renew only
            //    when the token had <=10 min left AND the user was active in the last 10 min — someone
            //    who paused 10+ minutes in that window was logged out after far less than 30 idle
            //    minutes.) An IDLE user — no activity since the last refresh — is never renewed,
            //    which is what makes the 30-minute limit bite.
            if (lastActive > lastRefreshAt) {
                const attemptedAt = Date.now();
                const renewing = getToken();
                try {
                    const res = await api.post('/auth/refresh-session');
                    if (res.data?.accessToken) {
                        // Replaced while this was on its way (password change, sign-in in another tab): keep the newer one.
                        if (getToken() === renewing) storeToken(res.data.accessToken);
                        lastRefreshAt = attemptedAt;
                    }
                } catch {
                    // A 401 means the token really lapsed server-side — the api interceptor clears
                    // the session. Any other failure (network blip, 5xx) retries on the next tick.
                }
            }
        }, IDLE_CHECK_MS);

        return () => {
            clearInterval(tick);
            ACTIVITY_EVENTS.forEach(ev =>
                document.removeEventListener(ev, markActivity, listenerOpts));
            document.removeEventListener('mousemove', markPointerActivity, listenerOpts);
        };
    }, [user, logout]);

    /**
     * Signup step 1 — validate inputs and check the REAL employee whitelist
     * (GET /api/auth/check-email, backed by the allowed_emails table).
     * The pending user is returned to the caller and held in memory only;
     * the account is created server-side after OTP verification.
     */
    const signup = async (userData) => {
        const { username, email, password } = userData;

        if (!username || !email || !password) {
            return { success: false, message: 'All fields are required.' };
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return { success: false, message: 'Please enter a valid email address.' };
        }

        // Same policy the server applies on reset / change-password (8+ chars, upper,
        // lower, digit, symbol). The signup endpoint itself only checks length, so this
        // client check is what actually keeps weak passwords out of new accounts.
        const passwordError = firstPasswordError(password);
        if (passwordError) {
            return { success: false, message: passwordError };
        }

        // REAL whitelist check — server-backed; fail CLOSED if the check cannot run.
        try {
            const check = await api.get(`/auth/check-email?email=${encodeURIComponent(email)}`);
            if (!check.data) {
                return {
                    success: false,
                    message: 'Your email is not registered in our employee database. Please contact HR to get your email added.'
                };
            }
        } catch (err) {
            console.error('Email eligibility check failed', err);
            return {
                success: false,
                message: 'Could not verify your email eligibility right now. Please try again shortly.'
            };
        }

        // Role is always EMPLOYEE — enforced server-side; nothing to choose here.
        return {
            success: true,
            message: 'Please verify your email to complete registration.',
            user: { username, email, password, role: 'employee' }
        };
    };

    /**
     * Signup step 2 — after OTP verification, create the account server-side.
     * The backend independently re-checks the whitelist AND that this email's
     * latest OTP was verified within the last 15 minutes.
     */
    const completeRegistration = async (pendingUser) => {
        if (!pendingUser?.email || !pendingUser?.username || !pendingUser?.password) {
            return { success: false, message: 'Registration session lost. Please sign up again.' };
        }

        try {
            await api.post('/auth/signup', {
                username: pendingUser.username,
                email: pendingUser.email,
                password: pendingUser.password
            });

            return { success: true, message: 'Registration completed successfully! You can now login.' };
        } catch (error) {
            console.error('Backend registration failed', error);
            return {
                success: false,
                // Never hand an object body to the UI — rendering one crashes the page.
                message: apiErrorMessage(error, 'Registration failed on server.')
            };
        }
    };

    /** Current backend JWT (for API calls). */
    const getAccessToken = () => getToken();

    const value = {
        user,
        login,
        verifyTwoFactorLogin,
        logout,
        changePassword,
        signup,
        completeRegistration,
        loading,
        getAccessToken,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
