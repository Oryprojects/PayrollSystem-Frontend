import React from 'react';
import { inputClass } from './FormField';

/** Styled native select. options: [{value,label}] or string[]. */
export default function SelectField({ value, onChange, options = [], placeholder, disabled, className = '', id, 'aria-label': ariaLabel }) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.value)}
      className={`${inputClass} bg-white disabled:bg-slate-100 disabled:text-slate-400 ${className}`}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        );
      })}
    </select>
  );
}
