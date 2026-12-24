import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeftRight, Loader2, Wand2, CheckCircle2 } from 'lucide-react';
import { useMapping } from '../hooks/useMapping';
import { useWizard } from '../state/WizardContext';
import WizardFooter from '../components/WizardFooter';
import MappingRow from '../components/MappingRow';

/**
 * Step 4 — map HRMS source fields to application fields, with auto-suggested
 * mappings + confidence. Required fields must be mapped to proceed.
 */
export default function Step4Mapping() {
  const { state, setData, logActivity } = useWizard();
  const { sourceFields, targetFields, suggestion, isLoading, validate, isValidating } = useMapping();
  const [rows, setRows] = useState(state.data.mapping?.rows || null);

  // Seed rows from the auto-suggestion once it arrives (unless restored from draft).
  useEffect(() => {
    if (!rows && suggestion.length) {
      setRows(suggestion);
      logActivity('Auto-mapping applied');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestion]);

  const sourceOptions = useMemo(
    () => sourceFields.map((s) => ({ value: s.key, label: `${s.key} (${s.sample})` })),
    [sourceFields],
  );

  const requiredKeys = targetFields.filter((t) => t.required).map((t) => t.key);
  const missingRequired = (rows || []).filter((r) => requiredKeys.includes(r.target) && !r.source).map((r) => r.target);
  const valid = rows != null && missingRequired.length === 0;

  // Mirror validity into wizard state (drives the gate + resume).
  useEffect(() => {
    if (rows) setData('mapping', { rows, valid, missingRequired });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, valid]);

  const changeSource = (target, source) => {
    setRows((prev) => prev.map((r) => (r.target === target
      ? { ...r, source, confidence: source === r.source ? r.confidence : 1, reason: source === r.source ? r.reason : 'Manually mapped.' }
      : r)));
  };

  const runValidate = async () => {
    const res = await validate(rows);
    if (res.ok) toast.success('Mapping is valid', { description: 'All required fields are mapped.' });
    else toast.error('Missing required fields', { description: res.missingRequired.join(', ') });
  };

  if (isLoading || !rows) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-500">
        <Loader2 size={22} className="mr-2 animate-spin" /> Loading fields…
      </div>
    );
  }

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        <ArrowLeftRight size={20} className="text-indigo-600" /> Map attendance fields
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        We auto-matched HRMS fields to the application fields. Review the confidence,
        adjust any mapping, and confirm the required ones.
      </p>

      <div className="mt-4 flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
        <Wand2 size={14} /> Suggestions are ranked by confidence — click the help icon on a
        row to see why it was matched.
      </div>

      <div className="mt-4 space-y-2">
        <div className="hidden px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:grid sm:grid-cols-[1fr_auto_1.4fr_auto]">
          <span>Application field</span><span /><span>HRMS source field</span><span className="justify-self-end">Confidence</span>
        </div>
        {rows.map((r) => {
          const target = targetFields.find((t) => t.key === r.target) || { key: r.target, label: r.target };
          return (
            <MappingRow
              key={r.target}
              target={target}
              sourceOptions={sourceOptions}
              value={r.source}
              confidence={r.confidence}
              reason={r.reason}
              missing={target.required && !r.source}
              onChange={(src) => changeSource(r.target, src)}
            />
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between">
        {valid ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
            <CheckCircle2 size={16} /> All required fields mapped
          </span>
        ) : (
          <span className="text-sm text-rose-600">
            Map required field{missingRequired.length > 1 ? 's' : ''}: {missingRequired.join(', ')}
          </span>
        )}
        <button
          type="button" onClick={runValidate} disabled={isValidating}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
        >
          {isValidating ? 'Validating…' : 'Validate mapping'}
        </button>
      </div>

      <WizardFooter nextLabel="Next: Configuration" />
    </div>
  );
}
