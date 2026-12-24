import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';

// The backend writes a payslip email's status as SENT / FAILED / PENDING (PayslipDispatchService, the scheduler and the seed
// data all agree). Compare through this, never against 'Sent' - a Title-case compare matched nothing, so the Admin Payroll
// screen showed 0 sent and never offered Retry.
export const normStatus = (s) => String(s || '').toUpperCase();

const POLL_MS = 1500;
const GIVE_UP_MS = 3 * 60 * 1000;

/**
 * Payslip email progress for one pay run.
 *   rows       - every dispatch-log row for the run (null until first loaded)
 *   progress   - for the employees last passed to track(): { total, sent, failed, pending, done, timedOut } or null
 *   track(ids) - start following those employees; polls dispatch-status until none are PENDING (or ~3 min)
 *   reload()   - re-read once
 * The send endpoints mark exactly the employees they cover PENDING before returning, and the mail loop commits each employee
 * as it finishes, so pending -> sent/failed is visible one employee at a time.
 */
export default function useDispatchProgress(runId, enabled = true) {
  const [loaded, setLoaded] = useState({ runId: null, list: null });   // tagged with its run so a run switch never shows old rows
  const [tracked, setTracked] = useState(null);       // { ids:Set, startedAt }
  const [timedOut, setTimedOut] = useState(false);
  const [fetched, setFetched] = useState(false);   // has a read happened since track()? (rows before that may be the old SENT ones)
  const timer = useRef(null);

  const reload = useCallback(async () => {
    if (!runId) return [];
    try {
      const r = await api.get(`/v1/payroll/runs/${runId}/dispatch-status`);
      const list = r.data?.data || [];
      setLoaded({ runId, list });
      return list;
    } catch {
      setLoaded(prev => (prev.runId === runId ? prev : { runId, list: [] }));
      return null;
    }
  }, [runId]);

  useEffect(() => {
    if (enabled && runId) reload();
  }, [enabled, runId, reload]);

  const track = useCallback((ids) => {
    setTimedOut(false);
    setFetched(false);
    setTracked({ ids: new Set(ids), startedAt: Date.now() });
  }, []);

  useEffect(() => {
    if (!tracked || !runId) return undefined;
    let cancelled = false;
    const tick = async () => {
      const list = await reload();
      if (cancelled) return;
      if (list) setFetched(true);
      const pending = list && list.some(l => tracked.ids.has(l.employeeId) && normStatus(l.status) === 'PENDING');
      if (list && !pending) return;                                   // all settled
      if (Date.now() - tracked.startedAt > GIVE_UP_MS) { setTimedOut(true); return; }
      timer.current = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => { cancelled = true; clearTimeout(timer.current); };
  }, [tracked, runId, reload]);

  const rows = enabled && runId && loaded.runId === runId ? loaded.list : null;
  let progress = null;
  if (tracked && !fetched) {
    progress = { total: tracked.ids.size, sent: 0, failed: 0, pending: tracked.ids.size, done: false, timedOut: false };
  } else if (tracked && rows) {
    const mine = rows.filter(l => tracked.ids.has(l.employeeId));
    const count = (st) => mine.filter(l => normStatus(l.status) === st).length;
    const pending = count('PENDING');
    progress = {
      total: tracked.ids.size, sent: count('SENT'), failed: count('FAILED'), pending,
      done: pending === 0, timedOut,
    };
  }
  return { rows, progress, track, reload, clear: () => setTracked(null) };
}

/** "Sending 3 of 5…" / "5 sent" / "3 sent, 2 failed" - one wording for both screens. */
export function progressLabel(p) {
  if (!p) return '';
  const settled = p.sent + p.failed;
  if (!p.done) return `Sending ${settled} of ${p.total}…`;
  if (p.failed === 0) return `${p.sent} sent`;
  return `${p.sent} sent, ${p.failed} failed`;
}
