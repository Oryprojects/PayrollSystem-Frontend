/**
 * Changing your own password ends every sign-in made with the old one, this browser's included; the new sign-in comes back
 * in the same answer. Until it has been stored, requests already on their way are refused (401), which says nothing about
 * whether the person is signed in. This note says "the sign-in is being swapped". It is kept in sessionStorage: it is about
 * this tab's own sign-in.
 */
const SWAP_KEY = 'ofps_signin_swap';
const MAX_SWAP_MS = 60 * 1000;   // a tab closed half-way must not leave the note standing
const RECHECK_MS = 100;

export const beginSignInSwap = () => {
    try { sessionStorage.setItem(SWAP_KEY, String(Date.now() + MAX_SWAP_MS)); } catch { /* storage blocked */ }
};

export const endSignInSwap = () => {
    try { sessionStorage.removeItem(SWAP_KEY); } catch { /* storage blocked */ }
};

const swapPending = () => Number(sessionStorage.getItem(SWAP_KEY)) > Date.now();

/** Runs `then` at once or, while the sign-in is being swapped, as soon as that is over. */
export const afterSignInSwap = (then) => {
    if (!swapPending()) { then(); return; }
    setTimeout(() => afterSignInSwap(then), RECHECK_MS);
};
