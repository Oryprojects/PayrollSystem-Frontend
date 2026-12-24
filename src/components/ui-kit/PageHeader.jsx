import React from 'react';
import { fonts } from './tokens';

export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 22, flexWrap: 'wrap' }}>
      <div>
        <h1 style={{ fontFamily: fonts.display, fontSize: '1.6rem', fontWeight: 700, color: '#0B1B33', letterSpacing: '-0.01em', margin: 0 }}>
          {title}
        </h1>
        {subtitle && <p style={{ color: '#5B6B82', fontSize: '0.9rem', marginTop: 4 }}>{subtitle}</p>}
      </div>
      {actions && <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{actions}</div>}
    </div>
  );
}
