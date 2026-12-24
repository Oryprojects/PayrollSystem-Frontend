import React, { useEffect } from 'react';
import { ClipboardCheck, Pencil, CheckCircle2, XCircle } from 'lucide-react';
import { useWizard } from '../state/WizardContext';
import WizardFooter from '../components/WizardFooter';
import ConfigDiffPanel from '../components/smart/ConfigDiffPanel';
import ActivityLog from '../components/smart/ActivityLog';
import { LOP_METHODS, TDS_REGIMES, ATTENDANCE_SOURCES } from '../config/constants';

function labelFor(list, value) {
  return list.find((x) => x.value === value)?.label || value || '—';
}

function Section({ title, step, goto, children, ok = true }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
          {ok ? <CheckCircle2 size={15} className="text-emerald-500" /> : <XCircle size={15} className="text-rose-500" />}
          {title}
        </h3>
        <button type="button" onClick={() => goto(step)} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800">
          <Pencil size={12} /> Edit
        </button>
      </div>
      <div className="text-sm text-slate-600">{children}</div>
    </section>
  );
}

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-4 py-0.5">
    <span className="text-slate-500">{k}</span>
    <span className="text-right font-medium text-slate-800">{v}</span>
  </div>
);

export default function Step6Review() {
  const { state, setData, goto } = useWizard();
  const d = state.data;
  const cfg = d.config || {};

  const hasBlockingErrors = !(d.hrms?.connectionOk) && cfg.attendanceSource !== 'EXCEL';

  useEffect(() => {
    setData('review', { hasBlockingErrors });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasBlockingErrors]);

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        <ClipboardCheck size={20} className="text-indigo-600" /> Review &amp; validate
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Confirm everything below. Use “Edit” to revisit any step — your data is preserved.
      </p>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title="HRMS connection" step={2} goto={goto} ok={!!d.hrms?.connectionOk}>
          <Row k="Endpoint" v={d.hrms?.apiUrl || '—'} />
          <Row k="Status" v={d.hrms?.connectionOk ? 'Connected' : 'Not connected'} />
          <Row k="Server" v={d.hrms?.serverVersion || '—'} />
        </Section>

        <Section title="Attendance sync" step={3} goto={goto} ok={d.sync?.status === 'complete'}>
          <Row k="Employees" v={d.sync?.summary?.employees ?? '—'} />
          <Row k="Window" v={d.sync?.summary ? `${d.sync.summary.dateRange.from} → ${d.sync.summary.dateRange.to}` : '—'} />
          <Row k="Anomalies" v={d.sync?.summary?.anomalies?.length ?? '—'} />
        </Section>

        <Section title="Field mapping" step={4} goto={goto} ok={!!d.mapping?.valid}>
          <Row k="Mapped fields" v={(d.mapping?.rows || []).filter((r) => r.source).length} />
          <Row k="Required complete" v={d.mapping?.valid ? 'Yes' : 'No'} />
        </Section>

        <Section title="Configuration" step={5} goto={goto} ok={!!cfg.valid}>
          <Row k="Attendance source" v={labelFor(ATTENDANCE_SOURCES, cfg.attendanceSource)} />
          <Row k="LOP method" v={labelFor(LOP_METHODS, cfg.lopMethod)} />
          <Row k="PF" v={cfg.pfOnFull ? 'Full Basic+DA' : 'Capped (₹1,800)'} />
          <Row k="TDS regime" v={labelFor(TDS_REGIMES, cfg.tdsRegime)} />
          <Row k="PT FY" v={cfg.ptFinancialYear || '—'} />
        </Section>
      </div>

      {hasBlockingErrors && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <XCircle size={16} /> HRMS is not connected and the attendance source isn’t Excel.
          Fix the connection or switch the source in Configuration.
        </div>
      )}

      {cfg.valid && (
        <div className="mt-4">
          <ConfigDiffPanel config={cfg} />
        </div>
      )}

      <div className="mt-4">
        <ActivityLog max={6} />
      </div>

      <WizardFooter nextLabel="Next: Dry Run" />
    </div>
  );
}
