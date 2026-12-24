import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Wrench } from 'lucide-react';
import { useAnomalyExplain } from '../../hooks/useAnomalyExplain';
import StatusBadge from '../StatusBadge';

/**
 * Drill-down from a sync anomaly to the offending records (spec §10.2) — the UI
 * surface of the flowchart's "validation → FIX" loop. Fetches a deterministic
 * explanation (severity, plain-language summary, suggested fix).
 */
export default function AnomalyDrawer({ anomaly, open, onClose }) {
  const { mutate, data, isPending, reset } = useAnomalyExplain();

  useEffect(() => {
    if (open && anomaly) mutate(anomaly.id);
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, anomaly?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && anomaly && (
        <motion.div
          className="fixed inset-0 z-[1000] flex justify-end bg-black/40"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-modal="true" aria-label="Anomaly detail"
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <StatusBadge status={anomaly.severity} />
                <h3 className="mt-2 text-base font-bold text-slate-900">{anomaly.label}</h3>
              </div>
              <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-400 hover:text-slate-700" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {isPending && <p className="text-sm text-slate-500">Loading details…</p>}

            {data && (
              <>
                <p className="text-sm text-slate-600">{data.summary}</p>
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <Wrench size={15} className="mt-0.5 shrink-0 text-amber-600" />
                  <div>
                    <p className="text-xs font-semibold text-amber-800">Suggested fix</p>
                    <p className="text-sm text-amber-700">{data.suggestedFix}</p>
                  </div>
                </div>

                {data.records?.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Affected records
                    </p>
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-left text-xs text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Employee</th>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.records.map((r, i) => (
                            <tr key={i} className="odd:bg-white even:bg-slate-50">
                              <td className="px-3 py-2 font-medium text-slate-800">{r.employeeId}</td>
                              <td className="px-3 py-2 text-slate-600">{r.date}</td>
                              <td className="px-3 py-2 text-slate-600">{r.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
