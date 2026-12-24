import React from 'react';
import {
  Database, Lock, PlugZap, ListChecks, Calculator, ShieldCheck, FileText,
} from 'lucide-react';
import WizardFooter from '../components/WizardFooter';
import { useWizard } from '../state/WizardContext';

const STAGES = [
  { icon: Database, title: 'Employee master', desc: 'CTC, structure, bank, PAN, UAN' },
  { icon: Lock, title: 'Lock attendance cycle', desc: '21st prev → 20th current month' },
  { icon: PlugZap, title: 'HRMS or Excel', desc: 'Fetch attendance or upload a sheet' },
  { icon: ListChecks, title: 'Validate & map', desc: 'Match employees, dates, fields' },
  { icon: Calculator, title: 'Compute payroll', desc: 'LOP, components, PF/PT/TDS, net' },
  { icon: ShieldCheck, title: 'Review & approve', desc: 'Dry run, sign-off, then lock' },
  { icon: FileText, title: 'Outputs', desc: 'Payslip PDF, bank file, statutory reports' },
];

export default function Step1Welcome() {
  const { logActivity, next } = useWizard();

  const start = () => {
    logActivity('Started payroll setup');
    next();
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-slate-900">Welcome to Payroll Setup</h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-600">
        This guided wizard connects your HRMS, validates attendance, maps fields, and
        configures the statutory payroll engine — with a dry run before anything is
        committed. It takes about 5–10 minutes, and your progress is saved automatically
        so you can step away and resume.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STAGES.map((s) => (
          <div key={s.title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
              <s.icon size={17} />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-800">{s.title}</p>
              <p className="text-xs text-slate-500">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-sm text-indigo-800">
        <strong>Before you begin:</strong> have your HRMS API endpoint and key ready
        (or an attendance Excel export as a fallback).
      </div>

      <WizardFooter hideBack hideSaveExit onNext={start} nextLabel="Get Started" />
    </div>
  );
}
