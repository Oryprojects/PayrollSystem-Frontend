import React, { useState } from 'react';
import { History, X } from 'lucide-react';
import { useWizard } from '../state/WizardContext';
import { STEPS } from '../config/steps';
import { formatDateTime } from '../../../utils/dateTime';

/**
 * Shown on entry when a saved draft was restored (spec §6). Offers to continue or
 * start over. Dismissable.
 */
export default function ResumeBanner() {
  const { state, hadDraftAtMount, restart } = useWizard();
  const [dismissed, setDismissed] = useState(false);

  if (!hadDraftAtMount || dismissed || state.currentStep <= 1) return null;

  const stepTitle = STEPS[state.currentStep - 1]?.title;
  const when = state.updatedAt ? formatDateTime(state.updatedAt) : null;

  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
      <History className="mt-0.5 shrink-0 text-indigo-600" size={18} />
      <div className="flex-1">
        <p className="text-sm font-semibold text-indigo-900">Resumed your saved progress</p>
        <p className="text-xs text-indigo-700">
          Picked up at <strong>{stepTitle}</strong>
          {when ? ` · last saved ${when}` : ''}.
        </p>
      </div>
      <button
        type="button"
        onClick={restart}
        className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
      >
        Start over
      </button>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setDismissed(true)}
        className="rounded-md p-1 text-indigo-400 hover:text-indigo-700"
      >
        <X size={16} />
      </button>
    </div>
  );
}
