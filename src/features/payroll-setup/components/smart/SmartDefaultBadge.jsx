import React from 'react';
import { Sparkles } from 'lucide-react';
import ExplainPopover from './ExplainPopover';

/**
 * Marks an auto-derived value and explains why (spec §10.3). Override is always
 * possible at the control; this just signals provenance.
 */
export default function SmartDefaultBadge({ why, title = 'Smart default' }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600">
      <Sparkles size={11} /> Auto
      {why && (
        <ExplainPopover title={title} label="Why this default">
          {why}
        </ExplainPopover>
      )}
    </span>
  );
}
