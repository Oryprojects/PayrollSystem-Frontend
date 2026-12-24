import React from 'react';
import logoJpg from '../assets/oryfolks-logo.jpg';

/**
 * Permanent Ory Folks brand logo. Prefers a transparent PNG at
 * `frontend/public/brand-logo.png` (best on dark surfaces); if that's absent it
 * falls back to the bundled white-background JPG. On dark backgrounds pass
 * `chip` to sit the logo on a clean white card.
 */
export default function BrandLogo({ height = 28, chip = false, className = '', style, alt = 'Ory Folks' }) {
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex', alignItems: 'center',
        background: chip ? '#fff' : 'transparent',
        borderRadius: chip ? 10 : 0,
        padding: chip ? '5px 9px' : 0,
        boxShadow: chip ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
        ...style,
      }}
    >
      <img
        src="/brand-logo.png"
        alt={alt}
        onError={(e) => {
          // Transparent PNG not present → use the bundled JPG (once, no loop).
          if (e.currentTarget.dataset.fb !== '1') {
            e.currentTarget.dataset.fb = '1';
            e.currentTarget.src = logoJpg;
          }
        }}
        style={{ height, width: 'auto', display: 'block' }}
      />
    </span>
  );
}
