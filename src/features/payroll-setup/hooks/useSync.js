import { useCallback, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import api from '../api/client';

/**
 * Step 3 — attendance sync. Starts a job, polls status until complete/error, then
 * fetches the summary. Poll cadence backs off automatically on terminal states.
 */
export function useSync() {
  const [jobId, setJobId] = useState(null);

  const startMut = useMutation({
    mutationFn: api.startSync,
    onSuccess: (d) => setJobId(d.jobId),
  });

  const statusQ = useQuery({
    queryKey: ['payroll-setup', 'sync-status', jobId],
    queryFn: () => api.getSyncStatus(jobId),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === 'complete' || s === 'error' ? false : 800;
    },
  });

  const status = statusQ.data?.status;

  const summaryQ = useQuery({
    queryKey: ['payroll-setup', 'sync-summary', jobId],
    queryFn: () => api.getSyncSummary(jobId),
    enabled: !!jobId && status === 'complete',
  });

  const start = useCallback((opts = {}) => {
    setJobId(null);
    startMut.mutate(opts);
  }, [startMut]);

  return {
    start,
    retry: () => start({ simulateError: false }),
    jobId,
    status,
    progress: statusQ.data?.progress ?? 0,
    fetched: statusQ.data?.fetched ?? 0,
    total: statusQ.data?.total ?? 0,
    summary: summaryQ.data,
    isStarting: startMut.isPending,
    isSyncing: status === 'syncing',
    isError: status === 'error' || startMut.isError,
    errorMessage: startMut.error?.message || statusQ.data?.message || statusQ.error?.message || summaryQ.error?.message,
  };
}
