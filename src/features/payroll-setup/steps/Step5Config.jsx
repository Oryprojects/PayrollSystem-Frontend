import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Settings2, Banknote, Percent, Loader2 } from 'lucide-react';
import api from '../api/client';
import { useWizard } from '../state/WizardContext';
import WizardFooter from '../components/WizardFooter';
import Toggle from '../components/Toggle';
import SelectField from '../components/SelectField';
import ExplainPopover from '../components/smart/ExplainPopover';
import SmartDefaultBadge from '../components/smart/SmartDefaultBadge';
import WhatIfSimulator from '../components/smart/WhatIfSimulator';
import { configSchema, defaultConfig } from '../schemas/schemas';
import { validateTemplate } from '../utils/payrollMath';
import {
  ATTENDANCE_SOURCES, LOP_METHODS, TDS_REGIMES, PAY_DATE_RULES,
  PT_FINANCIAL_YEARS, PT_SLABS_AP, EXPLANATIONS,
} from '../config/constants';

function Card({ title, explain, badge, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        {explain && <ExplainPopover title={explain.title}>{explain.body}</ExplainPopover>}
        {badge}
      </div>
      {children}
    </section>
  );
}

function RadioCards({ options, value, onChange, name }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <label
            key={o.value}
            className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition ${
              active ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <input
              type="radio" name={name} value={o.value} checked={active}
              onChange={() => onChange(o.value)} className="mt-0.5 accent-indigo-600"
            />
            <span>
              <span className="font-medium text-slate-800">{o.label}</span>
              {o.hint && <span className="block text-xs text-slate-500">{o.hint}</span>}
              {o.formula && <span className="mt-0.5 block font-mono text-[11px] text-indigo-600">{o.formula}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}

const pctInput =
  'w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-right tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

export default function Step5Config() {
  const { state, setData, logActivity } = useWizard();
  const [config, setConfig] = useState(() => {
    const base = state.data.config || defaultConfig;
    // Pre-select Excel if HRMS wasn't connected (flowchart branch).
    const attendanceSource = state.data.hrms?.connectionOk ? 'HRMS_API' : (base.attendanceSource || 'EXCEL');
    return { ...defaultConfig, ...base, attendanceSource };
  });

  const set = (patch, activity) => {
    setConfig((c) => ({ ...c, ...patch }));
    if (activity) logActivity(activity);
  };
  const setTemplate = (patch) => setConfig((c) => ({ ...c, salaryTemplate: { ...c.salaryTemplate, ...patch } }));

  const tmpl = validateTemplate(config.salaryTemplate);
  const parsed = configSchema.safeParse(config);
  const valid = parsed.success && tmpl.ok;

  useEffect(() => {
    setData('config', { ...config, valid });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, valid]);

  const slabs = PT_SLABS_AP[config.ptFinancialYear] || PT_SLABS_AP['2025-26'];
  const num = (v) => (v === '' ? 0 : Number(v));

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        <Settings2 size={20} className="text-indigo-600" /> Configure the payroll engine
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        These statutory and structural settings drive every computed figure. Use the
        what-if simulator to preview the impact before you continue.
      </p>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Attendance source">
          <RadioCards name="attendanceSource" options={ATTENDANCE_SOURCES} value={config.attendanceSource}
            onChange={(v) => set({ attendanceSource: v }, `Attendance source = ${v}`)} />
        </Card>

        <Card title="LOP method" explain={EXPLANATIONS.lopMethod}>
          <RadioCards name="lopMethod" options={LOP_METHODS} value={config.lopMethod}
            onChange={(v) => set({ lopMethod: v }, `LOP method = ${v}`)} />
        </Card>

        <Card title="Provident Fund (PF)" explain={EXPLANATIONS.pfCap}>
          <Toggle
            checked={config.pfOnFull}
            onChange={(v) => set({ pfOnFull: v }, `PF on full Basic+DA = ${v}`)}
            label="Contribute on full Basic + DA"
            description={config.pfOnFull ? '12% of full Basic+DA (no cap).' : 'Capped at ₹15,000 base → max ₹1,800/month.'}
          />
        </Card>

        <Card
          title="Professional Tax (AP)"
          explain={EXPLANATIONS.ptSlabs}
          badge={<SmartDefaultBadge why="PT slabs are keyed by state (Andhra Pradesh) and financial year." />}
        >
          <div className="mb-3 max-w-[12rem]">
            <SelectField value={config.ptFinancialYear} onChange={(v) => set({ ptFinancialYear: v }, `PT FY = ${v}`)}
              options={PT_FINANCIAL_YEARS} aria-label="Financial year" />
          </div>
          <table className="w-full text-sm">
            <tbody>
              {slabs.map((s) => (
                <tr key={s.label} className="border-t border-slate-100">
                  <td className="py-1.5 text-slate-600">{s.label}</td>
                  <td className="py-1.5 text-right font-medium text-slate-900">₹{s.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="TDS regime" explain={EXPLANATIONS.tdsRegime}>
          <RadioCards name="tdsRegime" options={TDS_REGIMES} value={config.tdsRegime}
            onChange={(v) => set({ tdsRegime: v }, `TDS regime = ${v}`)} />
        </Card>

        <Card title="Pay date" explain={EXPLANATIONS.payDate}
          badge={<SmartDefaultBadge why="Defaults to the last working day via SalaryDayCalculator." />}>
          <SelectField value={config.payDateRule} onChange={(v) => set({ payDateRule: v }, `Pay-date rule = ${v}`)}
            options={PAY_DATE_RULES.map((r) => ({ value: r.value, label: r.label }))} aria-label="Pay date rule" />
          {(config.payDateRule === 'FIXED_DAY' || config.payDateRule === 'CUSTOM') && (
            <input
              type={config.payDateRule === 'CUSTOM' ? 'date' : 'number'}
              value={config.payDateValue || ''} min={1} max={28}
              onChange={(e) => set({ payDateValue: e.target.value })}
              placeholder={config.payDateRule === 'FIXED_DAY' ? 'Day of month (1–28)' : ''}
              className="mt-2 w-48 rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            />
          )}
        </Card>
      </div>

      {/* Salary template */}
      <Card title="Salary structure template" explain={{ title: 'Salary structure', body: 'Components are % of monthly gross. HRA is a % of Basic. Special is the balancing figure so the structure always sums to 100%.' }}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {[
            ['basicPct', 'Basic (% of gross)'],
            ['hraPctOfBasic', 'HRA (% of Basic)'],
            ['daPct', 'DA (% of gross)'],
            ['conveyancePct', 'Conveyance (% of gross)'],
            ['medicalPct', 'Medical (% of gross)'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-sm text-slate-600">
              <span className="flex items-center gap-1"><Percent size={12} className="text-slate-400" /> {label}</span>
              <input type="number" min={0} max={100} value={config.salaryTemplate[key]} className={pctInput}
                onChange={(e) => setTemplate({ [key]: num(e.target.value) })} />
            </label>
          ))}
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium text-slate-700">Special (balance)</span>
            <span className={`tabular-nums font-semibold ${tmpl.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
              {tmpl.specialPct}%
            </span>
          </div>
        </div>
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-slate-500">Direct gross components used</span>
            <span className={tmpl.ok ? 'text-slate-500' : 'font-semibold text-rose-600'}>{tmpl.usedPct}% / 100%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div className={`h-full ${tmpl.ok ? 'bg-indigo-600' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, tmpl.usedPct)}%` }} />
          </div>
          {!tmpl.ok && <p className="mt-1 text-xs text-rose-600">Basic + DA + Conveyance + Medical exceed 100%. Reduce a component.</p>}
        </div>
      </Card>

      {/* What-if simulator */}
      <div className="mt-4">
        <SimulatorBlock config={config} />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Banknote size={14} className={valid ? 'text-emerald-600' : 'text-slate-400'} />
        <span className={`text-sm ${valid ? 'text-emerald-600' : 'text-slate-500'}`}>
          {valid ? 'Configuration is valid.' : 'Resolve the highlighted configuration issues to continue.'}
        </span>
      </div>

      <WizardFooter nextLabel="Next: Review" />
    </div>
  );
}

// Memo wrapper so typing in the template doesn't thrash the simulator unnecessarily.
// Employees are the REAL synced employees for the current cycle (review-summary),
// not a sample set — so the what-if preview reflects actual people and salaries.
const SimulatorBlock = React.memo(function SimulatorBlock({ config }) {
  const { data: employees, isLoading } = useQuery({
    queryKey: ['payroll-setup', 'sim-employees'],
    queryFn: api.getEmployees,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 text-sm text-slate-500">
        <Loader2 size={15} className="animate-spin text-indigo-600" /> Loading employees for the simulator…
      </div>
    );
  }
  if (!employees || employees.length === 0) {
    return (
      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 text-sm text-slate-500">
        No synced employees yet — complete the attendance sync (Step 3) to preview real figures here.
      </div>
    );
  }
  return <WhatIfSimulator config={config} employees={employees} />;
});
