import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../../lib/queryClient';
import { WizardProvider } from './state/WizardContext';
import WizardLayout from './components/WizardLayout';
import PayrollSetupWizard from './PayrollSetupWizard';

/**
 * Route entry for the HRMS & Payroll Setup wizard. Self-mounts its own
 * QueryClientProvider; toasts use the app-level sonner <Toaster>.
 */
export default function PayrollSetupPage() {
  return (
    <QueryClientProvider client={queryClient}>
      <WizardProvider>
        <WizardLayout>
          <PayrollSetupWizard />
        </WizardLayout>
      </WizardProvider>
    </QueryClientProvider>
  );
}
