import React, { useEffect, useState } from 'react';
import { TrendingDown, TrendingUp, FlaskConical } from 'lucide-react';
import { useComputationPreview } from '../../hooks/useComputationPreview';
import { computeEmployee, buildMathConfig } from '../../utils/payrollMath';
import { formatINR } from '../../utils/formatINR';
import SelectField from '../SelectField';
import ComputationBreakdown from './ComputationBreakdown';

/**
 * Live what-if preview (spec §10.2). Pick/edit a sample employee; the net pay
 * recomputes as the surrounding config changes, with a before/after delta vs a
 * pinned baseline. Debounced through the API seam (useComputationPreview).
 *
 * The editable row is a keyed child (`key={empId}`) so switching employee remounts
 * it with fresh state from props — no state-resetting effects needed.
 */
export default function WhatIfSimulator({ config, employees }) {
  const [empId, setEmpId] = useState(employees[0]?.employeeId);
  const emp = employees.find((e) => e.employeeId === empId) || employees[0];

  return (
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
      <div className="mb-3 flex items-center gap-2">
        <FlaskConical size={16} className="text-indigo-600" />
        <h4 className="text-sm font-bold text-slate-800">What-if simulator</h4>
        <span className="text-xs text-slate-500">— see the impact before you commit</span>
      </div>

      <label className="block text-xs font-medium text-slate-600 sm:max-w-xs">
        Sample employee
        <SelectField
          className="mt-1"
          value={empId}
          onChange={setEmpId}
          options={employees.map((e) => ({ value: e.employeeId, label: `${e.name} (${e.employeeId})` }))}
        />
      </label>

      <SimRow key={empId} employee={emp} config={config} />
    </div>
  );
}

function SimRow({ employee, config }) {
  const [gross, setGross] = useState(employee.gross);
  const [lopDays, setLopDays] = useState(employee.lopDays);
  // Baseline = the net at mount, computed synchronously (pure math), so the
  // before/after delta is meaningful as the surrounding config changes.
  const [baseline, setBaseline] = useState(
    () => computeEmployee(
      { employeeId: employee.employeeId, name: employee.name, gross: employee.gross, lopDays: employee.lopDays },
      buildMathConfig(config),
    ).net,
  );
  const [showTrace, setShowTrace] = useState(false);
  const { breakdown, preview, isPending } = useComputationPreview(200);

  // Recompute the live preview whenever inputs or surrounding config change.
  useEffect(() => {
    preview(
      { employeeId: employee.employeeId, name: employee.name, gross: Number(gross) || 0, lopDays: Number(lopDays) || 0 },
      config,
    );
  }, [gross, lopDays, config, preview, employee]);

  const net = breakdown?.net ?? null;
  const delta = net != null ? net - baseline : 0;

  return (
    <>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600">
          Monthly gross (₹)
          <input
            type="number" value={gross} min={0}
            onChange={(e) => setGross(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          LOP days
          <input
            type="number" value={lopDays} min={0} max={31}
            onChange={(e) => setLopDays(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Net pay</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums" aria-live="polite">
            {net == null ? '—' : formatINR(net)}
            {isPending && <span className="ml-2 text-xs font-normal text-slate-400">updating…</span>}
          </div>
        </div>
        {net != null && delta !== 0 && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
              delta > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
            }`}
          >
            {delta > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {delta > 0 ? '+' : '−'}{formatINR(Math.abs(delta))} vs baseline
          </span>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => net != null && setBaseline(net)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Pin baseline
          </button>
          <button
            type="button"
            onClick={() => setShowTrace((s) => !s)}
            className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
          >
            {showTrace ? 'Hide' : 'Show'} breakdown
          </button>
        </div>
      </div>

      {showTrace && breakdown && (
        <div className="mt-3">
          <ComputationBreakdown steps={breakdown.steps} />
        </div>
      )}
    </>
  );
}
