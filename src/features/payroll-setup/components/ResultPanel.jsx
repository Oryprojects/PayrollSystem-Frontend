import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';

/**
 * Lists blocking errors and non-blocking warnings (dry-run & review). Renders a
 * clean "all clear" state when both are empty.
 */
export default function ResultPanel({ errors = [], warnings = [], okLabel = 'All checks passed' }) {
  if (errors.length === 0 && warnings.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
        <CheckCircle2 size={18} /> {okLabel}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {errors.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-rose-700">
            <XCircle size={16} /> {errors.length} blocking {errors.length === 1 ? 'error' : 'errors'}
          </p>
          <ul className="space-y-1">
            {errors.map((e, i) => (
              <li key={i} className="text-sm text-rose-700">• {e}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-700">
            <AlertTriangle size={16} /> {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'}
          </p>
          <ul className="space-y-1">
            {warnings.map((w, i) => (
              <li key={i} className="text-sm text-amber-700">• {w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
