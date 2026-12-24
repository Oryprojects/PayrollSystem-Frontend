import React from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Labelled control wrapper: label + (children control) + help + error.
 * Pairs with RHF — pass the registered input as children.
 */
export default function FormField({ label, htmlFor, required, error, help, children, rightSlot }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        {rightSlot}
      </div>
      {children}
      {help && !error && <p className="mt-1 text-xs text-slate-400">{help}</p>}
      {error && (
        <p className="mt-1 flex items-center gap-1 text-xs text-rose-600">
          <AlertCircle size={13} /> {error}
        </p>
      )}
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:border-indigo-500';
