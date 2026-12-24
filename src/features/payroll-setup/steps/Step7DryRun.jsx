import React, { useState } from 'react';
import { toast } from 'sonner';
import { FlaskConical, Loader2, ChevronDown, ChevronRight, PlayCircle } from 'lucide-react';
import { useDryRun } from '../hooks/useDryRun';
import { useWizard } from '../state/WizardContext';
import WizardFooter from '../components/WizardFooter';
import ResultPanel from '../components/ResultPanel';
import ComputationBreakdown from '../components/smart/ComputationBreakdown';
import { formatINR } from '../utils/formatINR';
import { computeEmployee, buildMathConfig } from '../utils/payrollMath';

export default function Step7DryRun() {
  const { state, setData, logActivity } = useWizard();
  const dryRun = useDryRun();
  const saved = state.data.dryRun;
  const [expanded, setExpanded] = useState(null);

  const run = () => {
    dryRun.mutate(
      { mapping: state.data.mapping?.rows, config: state.data.config },
      {
        onSuccess: (res) => {
          setData('dryRun', { ...res, acknowledged: false });
          logActivity(`Dry run completed — ${res.errors.length} errors, ${res.warnings.length} warnings`);
          if (res.ok) toast.success('Dry run passed', { description: res.warnings.length ? `${res.warnings.length} warnings to review` : 'No issues found' });
          else toast.error('Dry run found blocking errors');
        },
        onError: () => toast.error('Dry run failed to execute'),
      },
    );
  };

  const result = saved;
  // Use the exact { year, month } the dry run itself computed with, so the expanded
  // breakdown always matches the row's top-line figures instead of re-deriving a
  // different (potentially wrong) month locally.
  const mathConfig = state.data.config && saved
    ? buildMathConfig(state.data.config, { year: saved.year, month: saved.month })
    : null;

  // Re-derive the per-line breakdown from the dry-run row (real synced employee).
  const breakdownFor = (row) => {
    if (!row || !mathConfig) return [];
    const emp = {
      employeeId: row.employeeId, name: row.name,
      gross: row.gross, lopDays: row.lopDays ?? 0,
    };
    return computeEmployee(emp, mathConfig).steps;
  };

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        <FlaskConical size={20} className="text-indigo-600" /> Dry run validation
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Simulate the full computation on the synced sample <strong>without committing</strong>.
        Blocking errors must be cleared; warnings can be acknowledged.
      </p>

      {!result && (
        <div className="mt-6 rounded-xl border border-slate-200 p-6 text-center">
          <PlayCircle size={32} className="mx-auto mb-3 text-indigo-500" />
          <p className="mb-4 text-sm text-slate-600">Run a dry computation to preview results.</p>
          <button
            type="button" onClick={run} disabled={dryRun.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {dryRun.isPending ? <Loader2 size={16} className="animate-spin" /> : <FlaskConical size={16} />}
            {dryRun.isPending ? 'Running…' : 'Run dry run'}
          </button>
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-4">
          <ResultPanel errors={result.errors} warnings={result.warnings} okLabel="Dry run passed — no blocking errors" />

          {/* Sample results */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Employee</th>
                  <th className="px-4 py-2 text-right">Gross</th>
                  <th className="px-4 py-2 text-right">LOP</th>
                  <th className="px-4 py-2 text-right">Deductions</th>
                  <th className="px-4 py-2 text-right">Net</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {result.sampleResults.map((r) => (
                  <React.Fragment key={r.employeeId}>
                    <tr className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                      onClick={() => setExpanded(expanded === r.employeeId ? null : r.employeeId)}>
                      <td className="px-4 py-2">
                        <div className="font-medium text-slate-800">{r.name}</div>
                        <div className="text-xs text-slate-400">{r.employeeId}</div>
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatINR(r.gross)}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-rose-600">{r.lop ? `− ${formatINR(r.lop)}` : '—'}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-rose-600">− {formatINR(r.deductions)}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums text-slate-900">{formatINR(r.net)}</td>
                      <td className="px-4 py-2 text-right text-slate-400">
                        {expanded === r.employeeId ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </td>
                    </tr>
                    {expanded === r.employeeId && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-4 py-3">
                          <ComputationBreakdown steps={breakdownFor(r)} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={run} disabled={dryRun.isPending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
              {dryRun.isPending ? 'Re-running…' : 'Re-run'}
            </button>

            {result.ok && result.warnings.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={!!saved.acknowledged}
                  onChange={(e) => setData('dryRun', { acknowledged: e.target.checked })}
                  className="accent-indigo-600"
                />
                I acknowledge the {result.warnings.length} warning{result.warnings.length > 1 ? 's' : ''} and want to proceed
              </label>
            )}
          </div>
        </div>
      )}

      <WizardFooter nextLabel="Next: Confirm" />
    </div>
  );
}
