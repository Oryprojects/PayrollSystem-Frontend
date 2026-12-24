import React from 'react';

/** Animated progress bar, value 0..100. */
export default function ProgressBar({ value = 0, tone = 'indigo', className = '' }) {
  const pct = Math.max(0, Math.min(100, value));
  const tones = { indigo: 'bg-indigo-600', green: 'bg-emerald-600', rose: 'bg-rose-500' };
  return (
    <div
      className={`h-2.5 w-full overflow-hidden rounded-full bg-slate-200 ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full ${tones[tone] || tones.indigo} transition-all duration-500 ease-out`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
