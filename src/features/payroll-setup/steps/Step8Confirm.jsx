import React, { useState } from 'react';
import { toast } from 'sonner';
import { ShieldCheck, Loader2, Lock } from 'lucide-react';
import { useExecuteSetup } from '../hooks/useExecuteSetup';
import { useWizard } from '../state/WizardContext';
import WizardFooter from '../components/WizardFooter';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';

export default function Step8Confirm() {
  const { state, setData, setStatus, logActivity, next } = useWizard();
  const execute = useExecuteSetup();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const d = state.data;
  const approvalStatus = d.review?.approvalStatus;

  const doExecute = () => {
    execute.mutate(
      { draftId: state.draftId, config: state.data.config },
      {
        onSuccess: (res) => {
          setData('execution', { ok: true, runRef: res.runRef, report: res.report });
          setStatus(8, 'complete');
          logActivity('Payroll configuration saved');
          setConfirmOpen(false);
          toast.success('Configuration saved');
          next();
        },
        onError: () => {
          setConfirmOpen(false);
          toast.error('Could not save configuration — please retry');
        },
      },
    );
  };

  if (execute.isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 size={40} className="mb-4 animate-spin text-indigo-600" />
        <h2 className="text-lg font-bold text-slate-900">Saving configuration…</h2>
        <p className="text-sm text-slate-500">Persisting your payroll settings to the company profile.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        <ShieldCheck size={20} className="text-indigo-600" /> Final confirmation
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        This saves your payroll configuration (LOP method, tax regime, pay date) to the
        company profile. You&apos;ll then process the actual monthly payroll in Run Payroll.
        Review the summary, then confirm.
      </p>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <div><div className="text-xs uppercase text-slate-400">Employees</div><div className="font-semibold text-slate-900">{d.sync?.summary?.employees ?? '—'}</div></div>
          <div><div className="text-xs uppercase text-slate-400">LOP method</div><div className="font-semibold text-slate-900">{d.config?.lopMethod || '—'}</div></div>
          <div><div className="text-xs uppercase text-slate-400">TDS regime</div><div className="font-semibold text-slate-900">{d.config?.tdsRegime || '—'}</div></div>
          <div><div className="text-xs uppercase text-slate-400">Dry run</div><div><StatusBadge status={d.dryRun?.ok ? 'success' : 'error'}>{d.dryRun?.ok ? 'Passed' : 'Not passed'}</StatusBadge></div></div>
        </div>
        {approvalStatus && (
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="text-slate-500">Manager approval:</span> <StatusBadge status={approvalStatus} />
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center justify-end">
        <button
          type="button" onClick={() => setConfirmOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Lock size={16} /> Save configuration &amp; finish
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Save payroll configuration?"
        confirmLabel="Yes, save"
        busy={execute.isPending}
        onConfirm={doExecute}
        onCancel={() => setConfirmOpen(false)}
      >
        This saves the LOP method, tax regime and pay-date rule to your company settings so
        every payroll run uses them. It does not run payroll itself — you&apos;ll compute,
        review, approve and pay this cycle in Run Payroll.
      </ConfirmDialog>

      <WizardFooter hideNext />
    </div>
  );
}
