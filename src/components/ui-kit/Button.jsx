import React from 'react';

const VARIANTS = {
  primary:  { background: '#1B6FC2', color: '#fff', border: 'none' },
  cta:      { background: '#F5A623', color: '#0B1B33', border: 'none', boxShadow: '0 6px 20px rgba(245,166,35,0.28)' },
  ghost:    { background: 'transparent', color: '#475569', border: '1px solid #CBD5E1' },
  gradient: { background: 'linear-gradient(135deg, #1B6FC2 0%, #F5A623 100%)', color: '#fff', border: 'none' },
};

export default function Button({ variant = 'primary', style, children, ...rest }) {
  return (
    <button
      {...rest}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        borderRadius: 10, padding: '10px 20px', fontWeight: 600, fontSize: '0.9rem',
        cursor: 'pointer', transition: 'all .15s ease', ...VARIANTS[variant], ...style,
      }}
    >
      {children}
    </button>
  );
}
