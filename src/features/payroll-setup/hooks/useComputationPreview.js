import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/client';

/**
 * Debounced what-if preview (spec §10.2). Calls the seam's previewComputation so
 * the behaviour swaps with the backend later, while staying snappy in the UI.
 */
export function useComputationPreview(delay = 250) {
  const [breakdown, setBreakdown] = useState(null);
  const [isPending, setPending] = useState(false);
  const timer = useRef(null);
  const reqId = useRef(0);

  const preview = useCallback((employee, config) => {
    setPending(true);
    clearTimeout(timer.current);
    const id = ++reqId.current;
    timer.current = setTimeout(async () => {
      try {
        const r = await api.previewComputation({ employee, config });
        if (id === reqId.current) setBreakdown(r.breakdown);
      } finally {
        if (id === reqId.current) setPending(false);
      }
    }, delay);
  }, [delay]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { breakdown, preview, isPending };
}
