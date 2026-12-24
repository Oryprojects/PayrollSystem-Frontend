import React from 'react';
import { ArrowRight } from 'lucide-react';
import SelectField from './SelectField';
import ConfidenceBadge from './ConfidenceBadge';
import ExplainPopover from './smart/ExplainPopover';

/**
 * One source→target mapping row (spec §5 Step 4): target field, source dropdown,
 * confidence badge with its `reason` exposed via ExplainPopover.
 */
export default function MappingRow({ target, sourceOptions, value, confidence, reason, onChange, missing }) {
  return (
    <div
      className={`grid grid-cols-1 items-center gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_auto_1.4fr_auto] ${
        missing ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-medium text-slate-800">{target.label}</span>
        {target.required && <span className="text-xs font-semibold text-rose-500">required</span>}
      </div>

      <ArrowRight size={16} className="hidden text-slate-400 sm:block" />

      <SelectField
        aria-label={`Map ${target.label}`}
        value={value || ''}
        placeholder="— Not mapped —"
        options={sourceOptions}
        onChange={onChange}
      />

      <div className="flex items-center gap-1.5 justify-self-start sm:justify-self-end">
        <ConfidenceBadge confidence={confidence} />
        {reason && (
          <ExplainPopover title="Why this suggestion" label="Mapping reason">
            {reason}
          </ExplainPopover>
        )}
      </div>
    </div>
  );
}
