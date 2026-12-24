// Shared inline styles for the manager's Compensation screen. Colours come from the design tokens (they follow the active role
// world), money is always mono tabular numerals (DESIGN.md).
import { C, fonts } from '../../../components/ui-kit';

export const card = {
  background: C.white, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20,
  boxShadow: '0 2px 12px rgba(11,27,51,0.05)',
};

export const label = { display: 'block', fontSize: '0.75rem', fontWeight: 700, color: C.text, marginBottom: 4 };

export const field = {
  width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
  fontSize: '0.9rem', fontFamily: 'inherit', background: C.white, color: C.text,
};

export const money = { fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' };

export const hint = { fontSize: '0.78rem', color: C.muted, marginTop: 4 };

export const errorText = { fontSize: '0.82rem', fontWeight: 600, color: C.red, marginTop: 8 };

export const sectionTitle = { margin: '0 0 12px', fontSize: '1rem', fontWeight: 700, color: C.text, fontFamily: fonts.display };
