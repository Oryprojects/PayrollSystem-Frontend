import { C, fonts } from '../../../components/ui-kit';

/**
 * Style tokens and formatters for the Taxes feature.
 *
 * Kept apart from the components that use them (`ui.jsx`) for the same reason the shared
 * ui-kit does it: a module that exports both constants and components defeats fast refresh,
 * so editing a colour reloads the page instead of hot-swapping the component.
 */

export const DISP = fonts.display;
export const MONO = fonts.mono;

export const LABEL = {
    fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em',
    textTransform: 'uppercase', color: C.faint,
};

export const VALUE = {
    fontFamily: DISP, fontWeight: 700, color: C.text, letterSpacing: '-0.02em',
};

export const cardSx = {
    position: 'relative', background: C.white, border: `1px solid ${C.border}`,
    borderRadius: 16, overflow: 'hidden',
    boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 8px 24px -12px rgba(27,111,194,0.18)',
};

export const cellTh = {
    padding: '11px 14px', textAlign: 'left', ...LABEL, fontSize: '0.67rem',
    whiteSpace: 'nowrap', background: 'var(--color-surface-page)',
    borderBottom: `1px solid ${C.border}`,
};

export const cellTd = {
    padding: '10px 14px', borderBottom: `1px solid ${C.border}`,
    fontSize: '0.87rem', color: C.text,
};

export const moneyTd = { ...cellTd, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' };

export const inputSx = {
    width: '100%', boxSizing: 'border-box',
    padding: '8px 11px', borderRadius: 9,
    border: `1.5px solid ${C.border}`, background: C.white,
    fontSize: '0.86rem', color: C.text, fontFamily: MONO,
    outline: 'none', transition: 'border-color 0.15s',
};

// ── Formatting ───────────────────────────────────────────────────────────────

/** Whole rupees with Indian digit grouping. */
export const INR = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

/**
 * A slab band for display, with the open-ended top band spelled out rather than shown as
 * a blank or an infinity sign.
 */
export const band = (min, max) =>
    `${INR(min)} – ${max === null || max === undefined || max === '' ? 'above' : INR(max)}`;
