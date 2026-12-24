import React from 'react';
import { Check } from 'lucide-react';
import { STEPS } from '../config/steps';
import { useWizard } from '../state/WizardContext';

/**
 * Sticky progress indicator (spec §8). Numbered circles on desktop; a compact
 * "Step N of 9" + progress bar on mobile. Only completed steps are click-back-able.
 */
export default function WizardStepper() {
  const { state, goto } = useWizard();
  const { currentStep, furthestStep } = state;

  return (
    <nav aria-label="Progress" className="w-full">
      {/* Mobile: compact */}
      <div className="sm:hidden">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-slate-700">
            Step {currentStep} of {STEPS.length}
          </span>
          <span className="text-sm text-indigo-600 font-medium">
            {STEPS[currentStep - 1]?.title}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all duration-500"
            style={{ width: `${(currentStep / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Desktop: full stepper */}
      <ol className="hidden sm:flex items-center w-full">
        {STEPS.map((s, i) => {
          const isDone = s.id < currentStep;
          const isActive = s.id === currentStep;
          const reachable = s.id <= furthestStep;
          const Icon = s.icon;
          return (
            <li key={s.id} className="flex items-center flex-1 last:flex-none">
              <button
                type="button"
                disabled={!reachable || s.id >= currentStep}
                onClick={() => reachable && s.id < currentStep && goto(s.id)}
                aria-current={isActive ? 'step' : undefined}
                className={`group flex flex-col items-center gap-1.5 ${s.id < currentStep ? 'cursor-pointer' : 'cursor-default'}`}
                title={s.title}
              >
                <span
                  className={[
                    'flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all',
                    isDone ? 'bg-indigo-600 border-indigo-600 text-white' : '',
                    isActive ? 'bg-indigo-600 border-indigo-300 ring-4 ring-indigo-100 text-white' : '',
                    !isDone && !isActive ? 'bg-white border-slate-200 text-slate-400' : '',
                  ].join(' ')}
                >
                  {isDone ? <Check size={16} /> : <Icon size={16} />}
                </span>
                <span
                  className={[
                    'text-[11px] font-medium whitespace-nowrap',
                    isActive ? 'text-slate-900 font-semibold' : isDone ? 'text-indigo-600' : 'text-slate-400',
                  ].join(' ')}
                >
                  {s.short}
                </span>
              </button>
              {i < STEPS.length - 1 && (
                <span
                  className={`mx-2 mb-5 h-0.5 flex-1 ${s.id < currentStep ? 'bg-indigo-600' : 'bg-slate-200'}`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
