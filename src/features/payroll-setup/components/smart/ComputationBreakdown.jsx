import React from 'react';
import { formatINR } from '../../utils/formatINR';

/**
 * Step-by-step gross→net trace matching Appendix A (spec §10.2). Accepts a `steps`
 * array of { label, value, formula, emphasis }. Negative values render as deductions.
 */
export default function ComputationBreakdown({ steps = [] }) {
  if (!steps.length) return null;
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table className="w-full text-sm">
        <tbody>
          {steps.map((s) => {
            const isDeduction = s.value < 0;
            return (
              <tr
                key={s.key || s.label}
                className={s.emphasis ? 'bg-indigo-50' : 'odd:bg-white even:bg-slate-50'}
              >
                <td className="px-4 py-2 align-top">
                  <div className={`font-medium ${s.emphasis ? 'text-indigo-900' : 'text-slate-800'}`}>
                    {s.label}
                  </div>
                  {s.formula && <div className="text-[11px] text-slate-400">{s.formula}</div>}
                </td>
                <td
                  className={`whitespace-nowrap px-4 py-2 text-right font-semibold tabular-nums ${
                    s.emphasis ? 'text-indigo-700' : isDeduction ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  {isDeduction ? '− ' : ''}{formatINR(Math.abs(s.value), { paise: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
