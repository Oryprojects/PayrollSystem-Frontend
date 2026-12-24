// Session expiry switched OFF on the server (SESSION_EXPIRY_ENABLED).
//
// The server then issues tokens that last a year instead of the 30-minute sliding window. There is nothing to slide and no idle limit
// to enforce, so the browser follows the token it was given: any token valid for more than a day is not a sliding-window token.
// (A token's own `exp` still ends the session, so a lapsed one is never treated as alive.)

import { getToken } from '../services/signIn';

const NO_EXPIRY_MIN_LIFETIME_MS = 24 * 60 * 60 * 1000;

const decodePayload = (token) => {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid token format');
    return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
};

/** True when the stored (or given) access token was issued with session expiry switched off. Never throws. */
export const sessionNeverExpires = (token = getToken()) => {
    if (!token) return false;
    try {
        const { exp, iat } = decodePayload(token);
        return !!(exp && iat && (exp - iat) * 1000 > NO_EXPIRY_MIN_LIFETIME_MS);
    } catch {
        return false;
    }
};
