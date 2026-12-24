import React, { useEffect, useState } from 'react';
import { GitCompareArrows, ArrowRight } from 'lucide-react';
import api from '../../api/client';

/**
 * Config drift vs the previous cycle (spec §10.2) — reduces accidental
 * misconfiguration by surfacing exactly what changed.
 */
export default function ConfigDiffPanel({ config }) {
  const [changes, setChanges] = useState(null);

  useEffect(() => {
    let alive = true;
    api.diffAgainstLastCycle(config).then((r) => { if (alive) setChanges(r.changes); });
    return () => { alive = false; };
  }, [config]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center gap-2">
        <GitCompareArrows size={16} className="text-indigo-600" />
        <h4 className="text-sm font-bold text-slate-800">Changes vs last cycle</h4>
      </div>
      {changes == null && <p className="text-sm text-slate-400">Comparing…</p>}
      {changes && changes.length === 0 && (
        <p className="text-sm text-slate-500">No configuration changes from the previous cycle.</p>
      )}
      {changes && changes.length > 0 && (
        <ul className="space-y-2">
          {changes.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-slate-700">{c.field}:</span>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-500 line-through">{c.from}</span>
              <ArrowRight size={13} className="text-slate-400" />
              <span className="rounded bg-indigo-100 px-2 py-0.5 font-medium text-indigo-700">{c.to}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
