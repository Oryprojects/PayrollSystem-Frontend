import { useEffect, useState } from 'react';
import api from '../services/api';
import { DEFAULT_POLICY } from './salaryStructure';

// The two Settings the CTC rule needs (PF ceiling, PF for interns), asked of the server once per page load so the forms work out
// the same CTC the server keeps. Until the answer comes, and if it cannot be had, the company defaults stand.
let cached = null;
let pending = null;

export function loadSalaryPolicy() {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = Promise.resolve()
      .then(() => api.get('/v1/taxes/salary-structure-policy'))
      .then((r) => {
        const d = r?.data?.data;
        cached = d && typeof d === 'object'
          ? { pfCeiling: d.pfCeiling !== false, pfForInterns: d.pfForInterns === true }
          : DEFAULT_POLICY;
        return cached;
      })
      .catch(() => { pending = null; return DEFAULT_POLICY; });
  }
  return pending;
}

/** For tests: forget what the server said. */
export function resetSalaryPolicy() {
  cached = null;
  pending = null;
}

export function useSalaryPolicy() {
  const [policy, setPolicy] = useState(cached || DEFAULT_POLICY);
  useEffect(() => {
    let live = true;
    loadSalaryPolicy().then((p) => { if (live) setPolicy(p); });
    return () => { live = false; };
  }, []);
  return policy;
}
