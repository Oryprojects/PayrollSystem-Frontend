import { useWizard } from '../state/WizardContext';

/** Append-only decision log (spec §10.4), backed by wizard state + persistence. */
export function useActivityLog() {
  const { state, logActivity } = useWizard();
  return { entries: state.activity, log: logActivity };
}
