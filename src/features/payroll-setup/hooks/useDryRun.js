import { useMutation } from '@tanstack/react-query';
import api from '../api/client';

/** Step 7 — non-committing dry run of the payroll computation. */
export function useDryRun() {
  return useMutation({ mutationFn: api.runDryRun });
}
