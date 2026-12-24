import { useMutation } from '@tanstack/react-query';
import api from '../api/client';

/** Step 8 — execute (mock). Commits the setup and returns a run reference + report. */
export function useExecuteSetup() {
  return useMutation({ mutationFn: api.execute });
}
