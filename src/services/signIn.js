/**
 * Which account a browser TAB is signed in as.
 *
 * Every tab keeps its own sign-in in sessionStorage, so two tabs of one browser can be two different accounts at once (the
 * testers' need). A tab sends its own token as the Bearer header; the server prefers that header to the shared cookie.
 *
 * localStorage keeps a copy of the MOST RECENT sign-in, under the same keys older versions used for the one shared sign-in.
 * It is what a brand-new tab starts from, so opening another tab, or reopening the browser, does not ask for the password
 * again, and everybody who is signed in when this version arrives stays signed in. It is only read when a tab starts with no
 * sign-in of its own: after that, what another tab does never changes this one.
 */
export const TOKEN_KEY = 'ofps_access_token';
export const EMP_ID_KEY = 'ofps_employee_id';
export const EMP_NAME_KEY = 'ofps_employee_name';

const tab = () => { try { return sessionStorage; } catch { return null; } };
const latest = () => { try { return localStorage; } catch { return null; } };

const read = (store, key) => { try { return store ? store.getItem(key) : null; } catch { return null; } };
const write = (store, key, value) => {
    try {
        if (!store) return;
        if (value === null || value === undefined || value === '') store.removeItem(key);
        else store.setItem(key, value);
    } catch { /* storage blocked or full: this tab simply has no stored sign-in */ }
};

/** The account a token belongs to (its subject), or null when there is no token or it cannot be read. */
export const accountOf = (token) => {
    if (!token) return null;
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || null;
    } catch {
        return null;
    }
};

/** This tab's access token, or null when the tab is not signed in. */
export const getToken = () => read(tab(), TOKEN_KEY);
export const getEmployeeId = () => read(tab(), EMP_ID_KEY);
export const getEmployeeName = () => read(tab(), EMP_NAME_KEY);

/**
 * A tab that starts with no sign-in of its own takes a copy of the most recent one. Returns true when it did: the token is
 * then the same one another tab holds, and the caller swaps it for a token of its own at once (so that signing out here
 * does not end the other tab's sign-in).
 */
export const adoptLatestSignIn = () => {
    if (getToken()) return false;
    const token = read(latest(), TOKEN_KEY);
    if (!token) return false;
    write(tab(), TOKEN_KEY, token);
    write(tab(), EMP_ID_KEY, read(latest(), EMP_ID_KEY));
    write(tab(), EMP_NAME_KEY, read(latest(), EMP_NAME_KEY));
    return true;
};

/** A completed sign-in: this tab's own, and the one new tabs start from. The previous account's ID and name never stay beside the new token. */
export const saveSignIn = (token, employeeId, name) => {
    for (const store of [tab(), latest()]) {
        write(store, TOKEN_KEY, token);
        write(store, EMP_ID_KEY, employeeId);
        write(store, EMP_NAME_KEY, name);
    }
};

/**
 * A renewed token for the account this tab is already signed in as. The copy new tabs start from is renewed only when it is
 * the same account: another tab may have signed in as someone else since, and that must stay the latest.
 */
export const saveToken = (token) => {
    write(tab(), TOKEN_KEY, token);
    const copy = read(latest(), TOKEN_KEY);
    if (!copy || accountOf(copy) === accountOf(token)) write(latest(), TOKEN_KEY, token);
};

/**
 * This tab signs out (or its sign-in has ended). The copy new tabs start from goes too when it is this account's, so that
 * a new tab does not come up signed in as someone who just signed out; a different account signed in elsewhere stays.
 */
export const clearSignIn = () => {
    const mine = getToken();
    for (const key of [TOKEN_KEY, EMP_ID_KEY, EMP_NAME_KEY]) write(tab(), key, null);
    const copy = read(latest(), TOKEN_KEY);
    if (copy && accountOf(copy) === accountOf(mine)) {
        for (const key of [TOKEN_KEY, EMP_ID_KEY, EMP_NAME_KEY]) write(latest(), key, null);
    }
};
