import axios from 'axios';
import { toast } from 'sonner';
import { afterSignInSwap } from './signInSwap';
import { getToken, clearSignIn } from './signIn';

const api = axios.create({
    // Backend base URL is externalized for deployability. Dev falls back to localhost;
    // in Docker the frontend is built with VITE_API_URL=/api (nginx proxies it to the backend).
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080/api',
    withCredentials: true,               // sends httpOnly cookies on every request
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor: attach this TAB's own JWT as the Bearer header.
// The server accepts EITHER the httpOnly cookie OR this header, and prefers the header: the cookie is shared by every tab of
// the browser, the header is this tab's own sign-in, which is what lets two tabs be two accounts at once.
api.interceptors.request.use(
    (config) => {
        const token = getToken();
        if (token) {
            config.headers['Authorization'] = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

/** The server refused a request sent with `sent` as its Authorization header: the stored sign-in is over. */
const endRefusedSession = (sent) => {
    // A request sent with a token that has since been replaced (another tab signed in, or the password was changed, while
    // it was on its way) says nothing about the session stored now: clearing it would sign that newer session out.
    const stored = getToken();
    if (sent && stored && sent !== `Bearer ${stored}`) return;
    // This tab's sign-in is stale (server restarted, token expired or ended): clear it, and the copy new tabs start from when
    // it is this account's. Other tabs hold their own sign-ins and are left alone.
    clearSignIn();
    console.warn('[API] 401 received — stale token cleared. Redirecting to login...');
    // A click that silently redirects away reads as "the button did nothing" —
    // surface the real reason before the page disappears (QA: manager approve/
    // reject "not working" traced to an expired session mid-action).
    toast.error('Your session expired — please sign in again.');
    // Straight to the login page with the session-expired message (SEC-001);
    // replace so the back button doesn't loop into the dead session. A short
    // delay lets the toast actually paint before navigation tears down the DOM.
    setTimeout(() => window.location.replace('/auth?session=expired'), 600);
};

// Response interceptor: automatically clear stale tokens and redirect to login
// when the backend returns 401 (Unauthorized). This fixes the "credentials not
// working after restart" issue where old tokens are rejected by the new server.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
            const sent = error.config?.headers?.Authorization;
            // While a password change is swapping the sign-in, the refusal is judged once the new one is stored.
            afterSignInSwap(() => endRefusedSession(sent));
        }
        return Promise.reject(error);
    }
);

export default api;

