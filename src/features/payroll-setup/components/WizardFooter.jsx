import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useWizard } from '../state/WizardContext';
import SaveExitButton from './SaveExitButton';

/**
 * Back / Save & Exit / Next, with per-step gating (spec §7). A disabled Next shows
 * the unmet-gate reason in its title tooltip.
 */
export default function WizardFooter({
  onNext,
  nextLabel = 'Next',
  hideNext = false,
  hideBack = false,
  hideSaveExit = false,
  children,
}) {
  const { state, prev, next, canProceed, totalSteps } = useWizard();
  const gate = canProceed(state.currentStep);
  const isLast = state.currentStep >= totalSteps;

  const handleNext = () => {
    if (!gate.ok) return;
    if (onNext) onNext();
    else next();
  };

  return (
    <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-200 pt-5">
      <div>
        {!hideBack && state.currentStep > 1 && (
          <button
            type="button"
            onClick={prev}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowLeft size={15} /> Back
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        {children}
        {!hideSaveExit && !isLast && <SaveExitButton />}
        {!hideNext && !isLast && (
          <button
            type="button"
            onClick={handleNext}
            disabled={!gate.ok}
            title={gate.ok ? undefined : gate.reason}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold text-white transition',
              gate.ok
                ? 'bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500'
                : 'bg-slate-300 cursor-not-allowed',
            ].join(' ')}
          >
            {nextLabel} <ArrowRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
