import { useMutation } from '@tanstack/react-query';
import api from '../api/client';

/** Step 2 — HRMS connection test. */
export function useConnectionTest() {
  return useMutation({ mutationFn: api.testConnection });
}
