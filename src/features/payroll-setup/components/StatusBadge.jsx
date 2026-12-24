import React from 'react';

const TONES = {
  idle:     'bg-slate-100 text-slate-600',
  pending:  'bg-amber-100 text-amber-700',
  syncing:  'bg-indigo-100 text-indigo-700',
  'in-progress': 'bg-indigo-100 text-indigo-700',
  complete: 'bg-emerald-100 text-emerald-700',
  approved: 'bg-emerald-100 text-emerald-700',
  success:  'bg-emerald-100 text-emerald-700',
  warning:  'bg-amber-100 text-amber-700',
  error:    'bg-rose-100 text-rose-700',
  rejected: 'bg-rose-100 text-rose-700',
};

/** Small status pill. */
export default function StatusBadge({ status, children, className = '' }) {
  const tone = TONES[status] || TONES.idle;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${tone} ${className}`}>
      {children || status}
    </span>
  );
}
