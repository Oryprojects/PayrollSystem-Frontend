import { useEffect, useState } from 'react';
import { Scale, Info, Calculator, FileText, Building2 } from 'lucide-react';
import api from '../../../../services/api';
import { formatINR } from '../../../../utils/formatINR';
import styles from '../../Settings.module.css';
import NetPayExplainer from './statutory/NetPayExplainer';

/* ══════════════════════════════════════════════════════════════════════════
   Settings › Statutory — the whole statutory chain, end to end:
   Gross Pay → PF / ESI / Professional Tax / TDS / LOP → Net Pay → employer
   contributions → reports. Figures that are configurable elsewhere (PT ladder,
   tax configuration, salary split, policy switches) are read live; the fixed
   statutory rates are text. Where the live read fails the static values below
   are shown instead, so the tab never goes blank.
   ══════════════════════════════════════════════════════════════════════════ */

const FALLBACK_PT = [
  { minSalary: 0,     maxSalary: 15000, monthlyPt: 0 },
  { minSalary: 15001, maxSalary: 20000, monthlyPt: 150 },
  { minSalary: 20001, maxSalary: null,  monthlyPt: 200 },
];

const FALLBACK_SPLIT = [
  { name: 'Basic', percentage: 40 },
  { name: 'HRA', percentage: 20 },
  { name: 'Conveyance Allowance', percentage: 11.25 },
  { name: 'Medical Allowance', percentage: 6.25 },
  { name: 'Special Allowance (balancing)', percentage: 22.5 },
];

const F = ({ label, hint, children }) => (
  <div className={styles.fieldRow}>
    <div className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</div>
    <div>{children}</div>
  </div>
);

const Card = ({ icon: Icon, title, desc, children }) => (
  <div className={styles.card}>
    <div className={styles.cardHeader}>
      <div className={styles.cardIcon}><Icon size={18} /></div>
      <div>
        <p className={styles.cardTitle}>{title}</p>
        <p className={styles.cardDesc}>{desc}</p>
      </div>
    </div>
    <div className={styles.cardBody}>{children}</div>
  </div>
);

const StatRow = ({ label, value, badge, badgeClass }) => (
  <tr>
    <td>{label}</td>
    <td>{value}</td>
    <td><span className={`${styles.badge} ${badgeClass}`}>{badge}</span></td>
  </tr>
);

const Info_ = ({ children }) => (
  <div className={styles.infoAlert}>
    <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
    <p>{children}</p>
  </div>
);

const Applies = ({ on, onText = 'Deducted', offText = 'Not deducted' }) => (
  <span className={on ? styles.statusOn : styles.statusOff}>{on ? onText : offText}</span>
);

const slabLabel = (slab) => {
  const min = Number(slab.minSalary ?? 0);
  if (slab.maxSalary == null) return `${formatINR(min)} and above`;
  const max = Number(slab.maxSalary);
  return min <= 0 ? `Up to ${formatINR(max)}` : `${formatINR(min)} – ${formatINR(max)}`;
};

/** The configuration the Taxes page and the Salary Structure tab own, read live (never written from here). */
function useLiveConfig() {
  const [overview, setOverview] = useState(null);
  const [components, setComponents] = useState(null);
  useEffect(() => {
    let cancelled = false;
    api.get('/v1/taxes/overview')
      .then((r) => { if (!cancelled) setOverview(r?.data?.data ?? null); })
      .catch(() => {});
    api.get('/settings/salary-components')
      .then((r) => { if (!cancelled) setComponents(Array.isArray(r?.data) ? r.data : null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return { overview, components };
}

export default function StatutoryTab({ settings }) {
  const s = settings || {};
  const { overview, components } = useLiveConfig();

  const ceilingOn = s.pfApplyStatutoryCeiling === true;      // the engine reads exactly this: Boolean.TRUE.equals(...)
  const esiOn = s.esiEnabled === true;

  const ptSlabs = overview?.professionalTax?.slabs?.length ? overview.professionalTax.slabs : FALLBACK_PT;
  const ptYear = overview?.professionalTax?.effectiveYear;

  // The regime payroll applies to an employee with no choice of their own comes from the Taxes configuration (and falls
  // back to New, like the engine). company_settings.taxRegime is NOT it: nothing in payroll reads that field.
  const defaultRegime = overview?.defaultRegime === 'OLD' ? 'OLD' : 'NEW';
  const newCfg = overview?.incomeTax?.newConfig;
  const oldCfg = overview?.incomeTax?.oldConfig;
  const stdNew = Number(newCfg?.standardDeduction ?? 75000);
  const stdOld = Number(oldCfg?.standardDeduction ?? 50000);
  const cessPct = Number(newCfg?.cessPercent ?? 4);

  const split = (components || [])
    .filter((c) => c.active && c.componentType === 'EARNING' && c.percentage != null)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .map((c) => ({ name: /special/i.test(c.name) ? `${c.name} (balancing)` : c.name, percentage: Number(c.percentage) }));
  const splitRows = split.length ? split : FALLBACK_SPLIT;

  return (
    <>
      <NetPayExplainer />

      <Card icon={Scale} title="Provident Fund (EPF)"
        desc={ceilingOn
          ? 'Employee PF = 12% of PF wage, with the wage capped at ₹15,000 — at most ₹1,800 a month'
          : 'Employee PF = 12% of PF wage (no wage ceiling is applied)'}>
        <Info_>
          Statutory rates are read-only. PF wage = Basic + DA (DA is ₹0 today). Whether probationers and interns pay PF is
          set under Attendance › Probation Policy; the current setting is shown below.
        </Info_>
        <table className={styles.table}>
          <thead>
            <tr><th>Component</th><th>Basis</th><th>Rate / Cap</th></tr>
          </thead>
          <tbody>
            <StatRow label="Employee PF"  value="12% of PF wage"               badge="12%"   badgeClass={styles.badgeBlue} />
            <StatRow label="Employer EPS" value="8.33% of PF wage (up to ₹15,000)" badge="8.33%" badgeClass={styles.badgePurple} />
            <StatRow label="Employer EPF" value="3.67% of PF wage"             badge="3.67%" badgeClass={styles.badgeGreen} />
            <StatRow label="PF wage ceiling"
              value={ceilingOn ? 'Wage capped at ₹15,000' : 'Not applied — PF is charged on the full PF wage'}
              badge={ceilingOn ? '₹1,800/mo max' : 'No cap'} badgeClass={styles.badgeAmber} />
          </tbody>
        </table>
        <table className={styles.table} style={{ marginTop: 14 }}>
          <thead>
            <tr><th>Who is charged PF</th><th>Setting</th><th>Today</th></tr>
          </thead>
          <tbody>
            <tr><td>Full-time, part-time, contract and consultant staff</td><td>Always</td><td><Applies on /></td></tr>
            <tr><td>Employees on probation</td><td>PF During Probation</td><td><Applies on={!!s.pfDuringProbation} /></td></tr>
            <tr><td>Interns</td><td>PF For Interns</td><td><Applies on={!!s.pfForInterns} offText="Not deducted (exempt)" /></td></tr>
          </tbody>
        </table>
        <p className={styles.mutedText} style={{ margin: '10px 2px 0' }}>
          An employee counts as an intern when their Employment Type or their Designation is Intern.
        </p>
      </Card>

      <Card icon={Scale} title="Professional Tax — Andhra Pradesh"
        desc={`State slab as per the AP PT Act${ptYear ? ` (FY ${ptYear})` : ''} — a fixed monthly amount picked by the slab the monthly gross falls in`}>
        <table className={styles.table}>
          <thead>
            <tr><th>Gross Salary Slab</th><th>Monthly PT</th><th>Annual PT</th></tr>
          </thead>
          <tbody>
            {ptSlabs.map((slab, i) => (
              <tr key={slab.id ?? i}>
                <td>{slabLabel(slab)}</td>
                <td>{formatINR(slab.monthlyPt)}</td>
                <td>{formatINR(Number(slab.monthlyPt) * 12)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.mutedText} style={{ margin: '10px 2px 0' }}>
          During probation: <Applies on={s.ptDuringProbation !== false} /> (PT During Probation, under Attendance › Probation Policy).
          The ladder itself is managed on the Taxes page.
        </p>
      </Card>

      <Card icon={Scale} title="ESI (Employee State Insurance)"
        desc={esiOn ? 'ESI is switched ON by company policy' : '₹0 by company policy — threshold logic kept dormant'}>
        <Info_>
          {esiOn
            ? <>ESI is <strong>deducted</strong> from employees whose monthly gross is ₹21,000 or less, rounded up to the next rupee.</>
            : <>ESI is <strong>not deducted</strong> by company policy (all payslips show ESI ₹0.00). The statutory rates below apply only if the policy is ever switched on.</>}
        </Info_>
        <table className={styles.table}>
          <thead>
            <tr><th>Contributor</th><th>Rate</th><th>Basis</th></tr>
          </thead>
          <tbody>
            <StatRow label="Employee" value="0.75% of Gross" badge="0.75%" badgeClass={styles.badgeBlue} />
            <StatRow label="Employer" value="3.25% of Gross" badge="3.25%" badgeClass={styles.badgeGreen} />
            <tr>
              <td>Eligibility</td>
              <td colSpan={2}>Gross salary ≤ ₹21,000/month (only when ESI is switched on)</td>
            </tr>
          </tbody>
        </table>
      </Card>

      <Card icon={Scale} title="Income Tax (TDS)" desc="The default regime and how the monthly TDS deduction is worked out">
        <F label="Default Tax Regime" hint="For employees who have not chosen one">
          <span className={`${styles.badge} ${defaultRegime === 'OLD' ? styles.badgeAmber : styles.badgeBlue}`}>
            {defaultRegime === 'OLD' ? 'Old Regime' : 'New Regime'}
          </span>
          <p className={styles.mutedText} style={{ margin: '8px 0 0' }}>
            Read from the Taxes configuration, which is what payroll applies. Employees can choose their own regime; to change
            this default, use the Taxes page (Income Tax).
          </p>
        </F>
        <div style={{ padding: '8px 0 4px' }}>
          <Info_>
            {defaultRegime !== 'OLD'
              ? `New Regime (FY 2025-26): 0–4L Nil · 4–8L 5% · 8–12L 10% · 12–16L 15% · 16–20L 20% · 20–24L 25% · above 24L 30%. Standard deduction ${formatINR(stdNew)}; §87A rebate makes tax zero up to ₹12L taxable.`
              : `Old Regime: up to ₹2.5L Nil · 2.5–5L 5% · 5–10L 20% · above ₹10L 30%. Allows 80C (₹1.5L), 80D, HRA exemption, 24(b), and ${formatINR(stdOld)} standard deduction; §87A rebate up to ₹5L taxable.`}
          </Info_>
          <p className={styles.exampleHead}>How the monthly TDS on a payslip is worked out</p>
          <ol className={styles.stepList}>
            <li>Annual income = monthly gross × 12.</li>
            <li>Less the standard deduction ({formatINR(stdNew)} new regime, {formatINR(stdOld)} old regime).</li>
            <li>Old regime only: less the employee&apos;s declared deductions (80C, 80D, NPS) and the HRA exemption.</li>
            <li>Tax on the slabs of the employee&apos;s regime, less the §87A rebate.</li>
            <li>Add {cessPct}% health &amp; education cess on that tax.</li>
            <li>Monthly TDS = annual tax ÷ 12, rounded to the nearest rupee. A one-off bonus is taxed on the extra annual tax it creates.</li>
          </ol>
        </div>
      </Card>

      <Card icon={Calculator} title="Loss of Pay (LOP)" desc="How unpaid days reduce Gross Pay">
        <div className={styles.formulaBanner} style={{ fontSize: 16, marginTop: 14 }}>
          <span className={styles.formulaTerm}>LOP amount</span>
          <span className={styles.formulaOp}>=</span>
          <span className={styles.formulaTerm}>Gross Pay ÷ cycle days</span>
          <span className={styles.formulaOp}>×</span>
          <span className={styles.formulaTerm}>LOP days</span>
        </div>
        <ul className={styles.noteList} style={{ marginTop: 8 }}>
          <li>Cycle days = the days of the pay cycle chosen under Payroll (by default the 21st of the previous month to the 20th of the pay month).</li>
          <li>A half-day LOP counts as 0.5. The amount is rounded to the whole rupee.</li>
          <li>Absent marked as approved paid leave never reduces pay; only LOP days do.</li>
          <li>A joiner or leaver is paid only for the days they were on the payroll: Gross Pay × days employed ÷ cycle days. A day not employed is worth exactly what a LOP day costs.</li>
        </ul>
      </Card>

      <Card icon={Scale} title="Gross Pay — fixed salary split" desc="Gross Pay = annual CTC ÷ 12, split into components as a percentage of gross">
        <table className={styles.table}>
          <thead>
            <tr><th>Component</th><th>% of Gross</th></tr>
          </thead>
          <tbody>
            {splitRows.map((row) => (
              <tr key={row.name}><td>{row.name}</td><td>{row.percentage}%</td></tr>
            ))}
          </tbody>
        </table>
        <p className={styles.mutedText} style={{ margin: '10px 2px 0' }}>
          Percentages live in the Salary Structure tab; Special Allowance always balances the total to 100%.
        </p>
      </Card>

      <Card icon={Building2} title="Employer contributions" desc="Shown for information — they are never part of Net Pay">
        <table className={styles.table}>
          <thead>
            <tr><th>Contribution</th><th>Basis</th><th>Counted in Net Pay?</th></tr>
          </thead>
          <tbody>
            <tr><td>Employer PF</td><td>12% of PF wage (EPS 8.33% + EPF 3.67%), the same wage ceiling as the employee share</td><td>No</td></tr>
            <tr><td>Employer ESI</td><td>3.25% of gross when ESI is on and gross is ₹21,000 or less</td><td>No</td></tr>
          </tbody>
        </table>
        <p className={styles.mutedText} style={{ margin: '10px 2px 0' }}>
          They are not deducted from the employee, so they never reduce Net Pay. They appear on the PF report and the payroll summary.
        </p>
      </Card>

      <Card icon={FileText} title="Statutory reports" desc="Produced from Run Payroll once a run reaches Paid">
        <ul className={styles.noteList} style={{ marginTop: 14 }}>
          <li><strong>PF Report</strong> — PF wage, employee PF and the employer EPS / EPF split for each employee.</li>
          <li><strong>PT Report</strong> — Professional Tax deducted for the month.</li>
          <li><strong>TDS Report</strong> — income tax deducted for the month.</li>
          <li><strong>Bank File (NEFT)</strong> — the net pay to transfer to each employee&apos;s bank account.</li>
        </ul>
      </Card>
    </>
  );
}
