import React from 'react';
import { CONFIDENCE } from '../config/constants';

/**
 * Auto-mapping confidence indicator (spec §5 Step 4, §10.3). High/Medium/Low with
 * the underlying percentage.
 */
export default function ConfidenceBadge({ confidence = 0 }) {
  let tone, label;
  if (confidence >= CONFIDENCE.HIGH) {
    tone = 'bg-emerald-100 text-emerald-700';
    label = 'High';
  } else if (confidence >= CONFIDENCE.MEDIUM) {
    tone = 'bg-amber-100 text-amber-700';
    label = 'Medium';
  } else if (confidence > 0) {
    tone = 'bg-rose-100 text-rose-700';
    label = 'Low';
  } else {
    tone = 'bg-slate-100 text-slate-500';
    label = 'None';
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
      {label}
      {confidence > 0 && <span className="opacity-70">{Math.round(confidence * 100)}%</span>}
    </span>
  );
}
