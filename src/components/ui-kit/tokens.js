// Design tokens for inline-styled screens — LIVE references into the role-world
// CSS custom properties (index.css). The app shell sets data-role on <html>, so
// every value below automatically follows the logged-in user's world:
//   admin "Command Center" · hr "People First" · manager "Operations Deck"
//   employee "My Workspace"
// Never put raw hex here: inline styles accept 'var(--x)' strings, and they
// resolve at paint time inside the active world. See DESIGN.md + REDESIGN.md.
export const C = {
  blue: 'var(--color-primary)',
  blueStrong: 'var(--color-primary-hover)',
  blueBright: 'var(--color-primary)',
  blueL: 'var(--color-primary-light)',
  amber: 'var(--color-brand-amber)',
  amberDeep: 'var(--color-brand-amber-deep)',
  amberL: 'var(--color-warning-light)',
  green: 'var(--color-success)',
  greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)',
  redL: 'var(--color-danger-light)',
  cyan: 'var(--color-info)',
  cyanL: 'var(--color-info-light)',
  violet: 'var(--color-primary)',
  navy: 'var(--color-sidebar)',
  text: 'var(--color-ink)',
  textMid: 'var(--color-ink)',
  muted: 'var(--color-ink-muted)',
  faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)',
  bg: 'var(--color-surface-page)',
  sunken: 'var(--color-surface-sunken)',
  white: 'var(--color-surface)',
};

export const GRADIENT = 'var(--gradient-brand)';

export const fonts = {
  display: "'Space Grotesk', 'Inter', system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
};

/**
 * Resolve a CSS custom property to its computed value at call time.
 * Needed where 'var(--x)' strings do NOT work: SVG presentation attributes
 * (recharts stroke/fill props), <canvas>, and email/print HTML. Call inside
 * a component render (after login) so the active role world is applied.
 */
export const cssVar = (name, fallback = '') => {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name);
  return (v && v.trim()) || fallback;
};

/** The active world's chart palette (1-based index, matches --chart-N). */
export const chartColor = (i, fallback = '#1B6FC2') => cssVar(`--chart-${i}`, fallback);
