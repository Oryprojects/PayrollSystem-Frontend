/**
 * Turns an axios error into a message that is safe to show to a person.
 *
 * Why this exists: the auth screens used to read `error.response?.data` directly.
 *  - A request that never got a response (server down, offline, CORS) fell through
 *    to a hard-coded "Please check your credentials", blaming the user's password
 *    for an outage.
 *  - Spring's default error body is an OBJECT; putting that straight into JSX
 *    ("Objects are not valid as a React child") blanks the whole page.
 *  - A reverse-proxy error page (502/504) arrives as a string of raw HTML.
 */
export const NETWORK_ERROR_MESSAGE =
    'Cannot reach the server. Please check your connection and try again.';

export const apiErrorMessage = (error, fallback) => {
    const response = error?.response;
    if (response) {
        const data = response.data;
        if (typeof data === 'string' && data.trim() && !/^\s*</.test(data)) return data.trim();
        if (data && typeof data.message === 'string' && data.message.trim()) return data.message.trim();
        return fallback;
    }
    // No response at all. Only an axios transport failure is "cannot reach the
    // server"; any other thrown value is a bug on our side and must not be blamed
    // on the network.
    if (error?.isAxiosError) return NETWORK_ERROR_MESSAGE;
    return fallback;
};
