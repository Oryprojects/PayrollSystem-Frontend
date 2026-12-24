import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import api from '../../../../../services/api';
import { formatINR } from '../../../../../utils/formatINR';
import styles from '../../../Settings.module.css';

/**
 * Settings > Statutory > "How Net Pay is calculated".
 *
 * The explanation (formula, three steps) is fixed text; the WORKED EXAMPLE is not. It is computed by the backend with
 * the same payroll engine a payslip uses (GET /v1/taxes/net-pay-example), so it always follows the live policy
 * settings - PF For Interns, PF During Probation, ESI, the PT ladder, the default tax regime - and can never drift
 * from what an employee's payslip actually shows.
 */

const DEFAULTS = { monthlyGross: '50000', employmentType: 'FULL_TIME', probation: false, lopDays: '0' };
const MAX_GROSS = 10000000;

const shortDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function NetPayExplainer() {
  const [form, setForm] = useState(DEFAULTS);
  const [data, setData] = useState(null);
  const [fetchState, setFetchState] = useState('loading');   // loading | ready | error

  // "invalid" is worked out from the inputs, not stored, so the effect below never sets state synchronously.
  const grossNow = Number(form.monthlyGross);
  const lopNow = Number(form.lopDays);
  const invalid = !(grossNow > 0) || grossNow > MAX_GROSS || !(lopNow >= 0) || lopNow > 31;
  const state = invalid ? 'invalid' : fetchState;

  useEffect(() => {
    if (invalid) return undefined;
    const gross = Number(form.monthlyGross);
    const lop = Number(form.lopDays);
    let cancelled = false;
    const timer = setTimeout(async () => {
      setFetchState((prev) => (prev === 'ready' ? prev : 'loading'));
      try {
        const res = await api.get('/v1/taxes/net-pay-example', {
          params: { monthlyGross: gross, employmentType: form.employmentType, probation: form.probation, lopDays: lop },
        });
        if (cancelled) return;
        const payload = res.data?.data ?? null;
        setData(payload);
        setFetchState(payload ? 'ready' : 'error');
      } catch {
        if (!cancelled) setFetchState('error');
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [form, invalid]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardIcon}><Calculator size={18} /></div>
        <div>
          <p className={styles.cardTitle}>How Net Pay is calculated</p>
          <p className={styles.cardDesc}>Gross Pay − Deductions = Net Pay, step by step, using this company&apos;s live settings</p>
        </div>
      </div>

      <div className={styles.cardBody}>
        <div className={styles.formulaBanner} aria-label="Net pay formula">
          <span className={styles.formulaTerm}>Net Pay</span>
          <span className={styles.formulaOp}>=</span>
          <span className={styles.formulaTerm}>Gross Pay</span>
          <span className={styles.formulaOp}>−</span>
          <span className={styles.formulaTerm}>Total Deductions</span>
        </div>
        <p className={styles.formulaSub}>
          Total Deductions = Provident Fund + ESI + Professional Tax + Income Tax (TDS) + Loss of Pay (LOP).
        </p>

        <div className={styles.flowGrid}>
          <div className={styles.flowStep}>
            <div className={styles.flowStepNo}>Step 1</div>
            <p className={styles.flowStepTitle}>Gross Pay</p>
            <ul>
              <li>Monthly gross = annual CTC ÷ 12, in whole rupees.</li>
              <li>Split into Basic, HRA, Conveyance, Medical and a balancing Special Allowance.</li>
              <li>A joiner or leaver is paid only for the days on the payroll.</li>
            </ul>
          </div>
          <div className={styles.flowStep}>
            <div className={styles.flowStepNo}>Step 2</div>
            <p className={styles.flowStepTitle}>Deductions</p>
            <ul>
              <li>Provident Fund (employee share)</li>
              <li>ESI, only when switched on</li>
              <li>Professional Tax (state slab)</li>
              <li>Income Tax / TDS (annual tax ÷ 12)</li>
              <li>Loss of Pay for unpaid days</li>
            </ul>
          </div>
          <div className={styles.flowStep}>
            <div className={styles.flowStepNo}>Step 3</div>
            <p className={styles.flowStepTitle}>Net Pay</p>
            <ul>
              <li>Net Pay = Gross Pay − Total Deductions, to the rupee.</li>
              <li>Employer PF and ESI are not deducted from the employee and are not part of Net Pay.</li>
              <li>Net Pay never goes below ₹0.</li>
            </ul>
          </div>
        </div>

        <p className={styles.exampleHead}>Worked example</p>
        <div className={styles.exampleControls}>
          <label>
            Monthly gross (₹)
            <input className={styles.input} type="number" min="1" max={MAX_GROSS} step="1000"
              value={form.monthlyGross} onChange={set('monthlyGross')} aria-label="Monthly gross" />
          </label>
          <label>
            Employment type
            <select className={styles.select} value={form.employmentType} onChange={set('employmentType')} aria-label="Employment type">
              <option value="FULL_TIME">Full-time</option>
              <option value="INTERN">Intern</option>
            </select>
          </label>
          <label>
            Status
            <select className={styles.select} value={form.probation ? 'PROBATION' : 'CONFIRMED'}
              onChange={(e) => setForm((f) => ({ ...f, probation: e.target.value === 'PROBATION' }))} aria-label="Status">
              <option value="CONFIRMED">Confirmed</option>
              <option value="PROBATION">On probation</option>
            </select>
          </label>
          <label>
            LOP days
            <input className={styles.input} type="number" min="0" max="31" step="0.5"
              value={form.lopDays} onChange={set('lopDays')} aria-label="LOP days" />
          </label>
        </div>

        {state === 'invalid' && (
          <p className={styles.exampleNote}>Enter a monthly gross between ₹1 and ₹1,00,00,000 and 0 to 31 LOP days to see the example.</p>
        )}
        {state === 'error' && (
          <p className={styles.exampleNote}>The worked example could not be loaded. The explanation above still applies.</p>
        )}
        {state === 'loading' && !data && <p className={styles.exampleNote}>Calculating…</p>}

        {data && state !== 'invalid' && (
          <>
            <p className={styles.exampleNote}>
              Calculated by the payroll engine for the {data.inputs.payMonth} cycle
              ({shortDate(data.inputs.cycleStart)} – {shortDate(data.inputs.cycleEnd)}, {data.lop.cycleDays} days),
              {' '}{data.inputs.taxRegime === 'OLD' ? 'old' : 'new'} tax regime.
            </p>
            <table className={styles.table} aria-label="Worked example of net pay">
              <thead>
                <tr><th>Item</th><th className={styles.amountCol}>Amount</th><th>How it is worked out</th></tr>
              </thead>
              <tbody>
                <tr className={styles.groupRow}><td colSpan={3}>1 · Gross Pay (earnings)</td></tr>
                {data.earnings.map((e) => (
                  <tr key={e.code}>
                    <td>{e.label}</td>
                    <td className={styles.amountCol}>{formatINR(e.amount)}</td>
                    <td className={styles.ruleText}>
                      {e.percentOfGross != null ? `${Number(e.percentOfGross)}% of gross` : ''}{e.rule ? `${e.percentOfGross != null ? ' · ' : ''}${e.rule}` : ''}
                    </td>
                  </tr>
                ))}
                <tr className={styles.totalRow}>
                  <td>Gross Pay</td>
                  <td className={styles.amountCol}>{formatINR(data.grossPay)}</td>
                  <td className={styles.ruleText}>Sum of the earnings above</td>
                </tr>

                <tr className={styles.groupRow}><td colSpan={3}>2 · Deductions</td></tr>
                {data.deductions.map((d) => (
                  <tr key={d.code}>
                    <td>{d.label}</td>
                    <td className={styles.amountCol}>{formatINR(d.amount)}</td>
                    <td className={styles.ruleText}>{d.rule}</td>
                  </tr>
                ))}
                <tr className={styles.totalRow}>
                  <td>Total Deductions</td>
                  <td className={styles.amountCol}>{formatINR(data.totalDeductions)}</td>
                  <td className={styles.ruleText}>PF + ESI + Professional Tax + TDS + LOP</td>
                </tr>

                <tr className={styles.netRow}>
                  <td>Net Pay</td>
                  <td className={styles.amountCol}>{formatINR(data.netPay)}</td>
                  <td className={styles.ruleText}>{formatINR(data.grossPay)} − {formatINR(data.totalDeductions)}</td>
                </tr>
              </tbody>
            </table>

            <p className={styles.exampleNote} style={{ marginTop: 12 }}>
              Employer contributions for this example (information only): PF {formatINR(data.employer.pf)}, ESI {formatINR(data.employer.esi)}.
              {' '}{data.employer.note}
            </p>
            <ul className={styles.noteList}>
              {data.rounding.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
