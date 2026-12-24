import React from 'react';
import { History } from 'lucide-react';
import { useActivityLog } from '../../hooks/useActivityLog';

/** Append-only who-changed-what timeline (spec §10.4). */
export default function ActivityLog({ max }) {
  const { entries } = useActivityLog();
  const items = max ? entries.slice(-max).reverse() : [...entries].reverse();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center gap-2">
        <History size={16} className="text-indigo-600" />
        <h4 className="text-sm font-bold text-slate-800">Activity log</h4>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">No activity recorded yet.</p>
      ) : (
        <ol className="space-y-2.5">
          {items.map((e, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              <div>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">{e.actor}</span> {e.message}
                </p>
                <p className="text-[11px] text-slate-400">{new Date(e.at).toLocaleString('en-IN')}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
