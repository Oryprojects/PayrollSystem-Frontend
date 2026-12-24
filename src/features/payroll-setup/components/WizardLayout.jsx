import React from 'react';
import { motion } from 'framer-motion';
import { Route } from 'lucide-react';
import WizardStepper from './WizardStepper';
import ResumeBanner from './ResumeBanner';
import { useWizard } from '../state/WizardContext';
import { STEPS } from '../config/steps';

/**
 * Page chrome for the wizard (spec §8): header, sticky stepper, animated content
 * region. The active step is passed as children.
 */
export default function WizardLayout({ children }) {
  const { state } = useWizard();
  const step = STEPS[state.currentStep - 1];

  return (
    // surface-light: this wizard is a light-first design (white cards, slate text);
    // reset ink/surface tokens so its inputs stay readable inside the dark admin world.
    <div className="surface-light min-h-full bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {/* Header */}
        <header className="mb-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Route size={20} />
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                HRMS &amp; Payroll Setup
              </h1>
              <p className="text-sm text-slate-500">
                Configure the integration and payroll engine end-to-end.
              </p>
            </div>
          </div>
        </header>

        {/* Resume banner — sits above the sticky stepper so it never collides with it */}
        <ResumeBanner />

        {/* Sticky stepper — full-bleed opaque band so page content scrolls cleanly
            *under* it (no bleed-through around the rounded card). */}
        <div className="sticky top-0 z-30 -mx-4 mb-6 bg-slate-50 px-4 pb-3 pt-2 sm:-mx-6 sm:px-6">
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm">
            <WizardStepper />
          </div>
        </div>

        {/* Animated content */}
        <motion.div
          key={state.currentStep}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="relative z-0 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-500">
            Step {state.currentStep} · {step?.title}
          </div>
          {children}
        </motion.div>
      </div>
    </div>
  );
}
