import { useMutation } from '@tanstack/react-query';
import api from '../api/client';

/** Step 3 — explain a detected sync anomaly (severity, summary, fix, records). */
export function useAnomalyExplain() {
  return useMutation({ mutationFn: api.explainAnomaly });
}
