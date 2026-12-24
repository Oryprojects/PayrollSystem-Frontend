import React from 'react';

const TONES = {
  success: { background: '#DCFAF1', color: '#065F46' },
  warning: { background: '#FEF3D7', color: '#78350F' },
  danger:  { background: '#FCE5E6', color: '#991B1B' },
  info:    { background: '#E8F1FB', color: '#0E4E96' },
  neutral: { background: '#EEF1F6', color: '#5B6B82' },
};

export default function Badge({ tone = 'neutral', children, style }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', borderRadius: 9999,
      padding: '3px 10px', fontSize: '0.72rem', fontWeight: 700, ...TONES[tone], ...style,
    }}>
      {children}
    </span>
  );
}
