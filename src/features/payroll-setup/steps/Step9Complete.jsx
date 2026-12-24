import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { CheckCircle2, Check, Download, RotateCcw, PlayCircle, ArrowRight } from 'lucide-react';
import { useWizard } from '../state/WizardContext';
import api from '../api/client';
import ActivityLog from '../components/smart/ActivityLog';

export default function Step9Complete() {
  const { state, restart } = useWizard();
  const navigate = useNavigate();
  const exec = state.data.execution;
  const report = exec?.report;
  const savedItems = report?.savedItems || [];

  const download = async () => {
    try {
      const data = await api.getReport(exec.runRef);
      const blob = new Blob([JSON.stringify({ ...report, ...data, activity: state.activity }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payroll-setup-report-${exec.runRef}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast.success('Report downloaded');
    } catch {
      toast.error('Could not generate the report');
    }
  };

  return (
    <div className="text-center">
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 12 }}
        className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100"
      >
        <CheckCircle2 size={44} className="text-emerald-600" />
      </motion.div>

      <h2 className="text-2xl font-extrabold text-slate-900">Payroll setup complete</h2>
      <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
        Your payroll configuration has been saved to the company profile. Attendance for
        {' '}<strong>{state.data.sync?.summary?.employees ?? 'your'}</strong> employees is synced and ready.
      </p>

      {/* Saved configuration */}
      {savedItems.length > 0 && (
        <div className="mx-auto mt-6 max-w-md rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-left">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-700">Saved to settings</p>
          <ul className="space-y-1.5">
            {savedItems.map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm text-slate-700">
                <Check size={15} className="shrink-0 text-emerald-600" /> {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Hand-off to the authoritative monthly run */}
      <div className="mx-auto mt-6 max-w-md rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-left">
        <p className="flex items-center gap-2 text-sm font-semibold text-indigo-800">
          <PlayCircle size={16} /> Next: run this month&apos;s payroll
        </p>
        <p className="mt-1 text-xs text-slate-600">
          Compute, review, get manager approval, lock and pay — all in Run Payroll, which uses
          the configuration you just saved.
        </p>
        <button
          type="button" onClick={() => navigate('/admin/payroll/run')}
          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Go to Run Payroll <ArrowRight size={15} />
        </button>
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={download}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          <Download size={16} /> Download config report
        </button>
        <button type="button" onClick={restart}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          <RotateCcw size={16} /> Restart workflow
        </button>
      </div>

      <div className="mx-auto mt-8 max-w-xl text-left">
        <ActivityLog />
      </div>
    </div>
  );
}
