import { useQuery, useMutation } from '@tanstack/react-query';
import api from '../api/client';

/** Step 4 — load source/target fields, auto-suggest mapping, validate. */
export function useMapping() {
  const sourceQ = useQuery({ queryKey: ['payroll-setup', 'source-fields'], queryFn: api.getSourceFields });
  const targetQ = useQuery({ queryKey: ['payroll-setup', 'target-fields'], queryFn: api.getTargetFields });

  const suggestQ = useQuery({
    queryKey: ['payroll-setup', 'auto-map'],
    queryFn: () => api.autoSuggestMapping(sourceQ.data, targetQ.data),
    enabled: !!sourceQ.data && !!targetQ.data,
  });

  const validateMut = useMutation({ mutationFn: api.validateMapping });

  return {
    sourceFields: sourceQ.data ?? [],
    targetFields: targetQ.data ?? [],
    suggestion: suggestQ.data ?? [],
    isLoading: sourceQ.isLoading || targetQ.isLoading || suggestQ.isLoading,
    validate: validateMut.mutateAsync,
    isValidating: validateMut.isPending,
  };
}
