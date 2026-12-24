// Style helpers for the payroll-run wizard stages. Plain values/functions, kept out of
// wizardUi.jsx (a component file) so that file only exports components — mixing the two breaks
// fast refresh and trips the react-refresh lint rule.

export const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export function primaryBtn(disabled, color = 'var(--color-primary-hover)') {
  return {
    padding: '11px 28px', borderRadius: 8, border: 'none',
    background: disabled ? 'var(--color-hairline)' : color,
    color: '#fff', fontSize: 14, fontWeight: 700,
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'background 0.2s',
  };
}

export function ghostBtn() {
  return {
    padding: '10px 22px', borderRadius: 8,
    border: '1px solid var(--color-hairline)', background: 'var(--color-surface)',
    color: 'var(--color-ink-muted)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
  };
}

export const thStyle = {
  padding: '10px 12px', textAlign: 'left', fontWeight: 600,
  color: 'var(--color-ink-muted)', fontSize: 11, textTransform: 'uppercase',
  letterSpacing: '0.05em', borderBottom: '1px solid var(--color-hairline)',
  background: 'var(--color-surface-page)', whiteSpace: 'nowrap',
};

export const tdStyle = {
  padding: '10px 12px', color: 'var(--color-ink)', verticalAlign: 'middle', fontSize: 13,
  borderBottom: '1px solid #f1f5f9',
};
