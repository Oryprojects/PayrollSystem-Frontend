import React from 'react';
import { useWizard } from './state/WizardContext';
import Step1Welcome from './steps/Step1Welcome';
import Step2HrmsSetup from './steps/Step2HrmsSetup';
import Step3Sync from './steps/Step3Sync';
import Step4Mapping from './steps/Step4Mapping';
import Step5Config from './steps/Step5Config';
import Step6Review from './steps/Step6Review';
import Step7DryRun from './steps/Step7DryRun';
import Step8Confirm from './steps/Step8Confirm';
import Step9Complete from './steps/Step9Complete';

const STEP_COMPONENTS = {
  1: Step1Welcome,
  2: Step2HrmsSetup,
  3: Step3Sync,
  4: Step4Mapping,
  5: Step5Config,
  6: Step6Review,
  7: Step7DryRun,
  8: Step8Confirm,
  9: Step9Complete,
};

/** Renders the active step (selected from wizard state). */
export default function PayrollSetupWizard() {
  const { state } = useWizard();
  const Step = STEP_COMPONENTS[state.currentStep] || Step1Welcome;
  return <Step />;
}
