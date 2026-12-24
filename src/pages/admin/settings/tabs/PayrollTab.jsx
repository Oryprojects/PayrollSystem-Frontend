import { Calculator, AlertCircle, Lock, RefreshCw } from 'lucide-react';
import styles from '../../Settings.module.css';
import { formatCalendarDate } from '../../../../utils/dateTime';
import CompensationStructureCard from './CompensationStructureCard';
import RaisePolicyCard from './RaisePolicyCard';

const F = ({ label, hint, children }) => (
  <div className={styles.fieldRow}>
    <div className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</div>
    <div>{children}</div>
  </div>
);

const Toggle = ({ checked, onChange, label, desc, disabled }) => (
  <div
    className={styles.toggle}
    onClick={disabled ? undefined : onChange}
    style={disabled ? { cursor: 'not-allowed', opacity: 0.6 } : undefined}
    aria-disabled={disabled || undefined}
  >
    <div className={`${styles.toggleTrack} ${checked ? styles.on : ''}`}>
      <div className={styles.toggleThumb} />
    </div>
    <div>
      <div className={styles.toggleLabel}>{label}</div>
      {desc && <div className={styles.toggleDesc}>{desc}</div>}
    </div>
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


// The attendance cutoff is the last day of the pay cycle, so those two lists are one choice shown twice. HR's review time is set
// to suit the cycle when it is chosen (a later cutoff leaves less time before salary day) and can then be adjusted.
const PAY_CYCLES = [
  { rule: 'DAY_20', cycle: '21st of previous month → 20th of pay month', cutoff: '20th of the pay month' },
  { rule: 'DAY_25', cycle: '26th of previous month → 25th of pay month', cutoff: '25th of the pay month' },
  { rule: 'LAST_WORKING_DAY', cycle: "Previous month's last working day → pay month's last working day", cutoff: 'Last working day of the month' },
];
const DEFAULT_CYCLE = 'DAY_20';
const REVIEW_DAYS_FOR = { DAY_20: 2, DAY_25: 1, LAST_WORKING_DAY: 0 };

const day = (iso) => formatCalendarDate(iso, { day: 'numeric', month: 'short', year: 'numeric' }) || iso;
const span = (c) => `${day(c.start)} → ${day(c.end)}`;

// What the chosen cycle means in dates: what is in force, or, while a change is being made or waits to start, from which pay month.
function cycleNote(payCycle, rule, savedRule) {
  if (!payCycle) return null;
  if (savedRule && rule !== savedRule) {
    const option = payCycle.options?.find(o => o.rule === rule);
    if (!option) return null;
    const difference = option.first.days - option.then.days;
    const oneOff = difference > 3 ? ', a one-off longer month' : difference < -3 ? ', a one-off shorter month' : '';
    return `When you save: from ${option.first.month} pay the cycle is ${span(option.first)} (${option.first.days} days${oneOff}), then ${span(option.then)}. Months before it keep their dates.`;
  }
  const now = `${payCycle.current.month} pay: ${span(payCycle.current)} (${payCycle.current.days} days).`;
  return payCycle.pending
    ? `${now} The new cycle starts with ${payCycle.pending.month} pay: ${span(payCycle.pending)} (${payCycle.pending.days} days).`
    : now;
}

export default function PayrollTab({ settings: s, savedSettings, payCycle, onChange, readOnly }) {
  const rule = s.payCycleRule || DEFAULT_CYCLE;
  const note = cycleNote(payCycle, rule, savedSettings?.payCycleRule);
  const reviewDays = s.hrReviewDays ?? 2;
  const set    = (field) => (e) => onChange('payroll', field, e.target.value);
  const toggle = (field) => () => onChange('payroll', field, !s[field]);
  const chooseCycle = (e) => {
    const next = e.target.value;
    onChange('payroll', 'payCycleRule', next);
    onChange('payroll', 'hrReviewDays', REVIEW_DAYS_FOR[next] ?? 2);
  };
  const cycleList = (label, text) => (
    <select className={styles.select} aria-label={label} value={rule} onChange={chooseCycle} disabled={readOnly || !payCycle}>
      {PAY_CYCLES.map(c => (
        <option key={c.rule} value={c.rule}>{c[text]}{c.rule === DEFAULT_CYCLE ? ' (Default)' : ''}</option>
      ))}
    </select>
  );

  return (
    <>
      <Card icon={Calculator} title="Payroll Schedule" desc="Controls when attendance is locked and payroll runs">
        <F label="Pay Cycle" hint="The days a pay month covers. Changing it also sets the cutoff day and HR review period below to suit.">
          {cycleList('Pay Cycle', 'cycle')}
          {note && <p className={styles.cardDesc} style={{ marginTop: 6 }}>{note}</p>}
          {rule === 'LAST_WORKING_DAY' && (
            <div className={styles.warnAlert} style={{ marginTop: 8 }}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <p>Attendance closes on salary day itself, so review and approvals can only finish after salary day. A cycle's last working day is paid once, in that month.</p>
            </div>
          )}
        </F>
        <F label="Attendance Cutoff Day" hint="Attendance data is frozen after this day: the last day of the pay cycle">
          {cycleList('Attendance Cutoff Day', 'cutoff')}
        </F>
        <F label="HR Review Period" hint="Working days HR has after the cutoff. Set to suit the cycle when you choose one; change it here if needed. Shown to HR as the due date.">
          <select className={styles.select} aria-label="HR Review Period" value={reviewDays}
            onChange={(e) => onChange('payroll', 'hrReviewDays', Number(e.target.value))} disabled={readOnly}>
            <option value={2}>2 days after the cutoff (Default)</option>
            <option value={1}>1 day after the cutoff</option>
            <option value={0}>None</option>
          </select>
          {rule === 'DAY_25' && reviewDays === 2 && (
            <p className={styles.cardDesc} style={{ marginTop: 6 }}>With the 25th cutoff, 2 days can end after salary day in a short month such as February.</p>
          )}
        </F>
        <F label="Salary Day" hint="Locked — Indian payroll standard">
          <input className={styles.input} value="Last Working Day of Month" disabled />
        </F>
        <F label="Financial Year">
          <input className={styles.input} value="April → March (Indian Standard)" disabled />
        </F>
      </Card>

      <Card icon={Lock} title="Approvals &amp; Record Locking" desc="Critical controls — both should remain ON for audit compliance">
        <div className={styles.warnAlert}>
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <p>Disabling these controls removes payroll audit protection. Not recommended for production.</p>
        </div>
        <F label="Require HR Approval" hint="Attendance must be approved before payroll">
          <Toggle checked={s.attendanceApprovalRequired !== false} onChange={toggle('attendanceApprovalRequired')} disabled={readOnly}
            label="Require HR approval for attendance cycles"
            desc="HR must approve each attendance cycle before payroll processing" />
        </F>
        <F label="Lock After Approval" hint="Critical — prevents retroactive changes">
          <Toggle checked={s.lockAfterPayroll !== false} onChange={toggle('lockAfterPayroll')} disabled={readOnly}
            label="Lock records after payroll approval"
            desc="Payroll records become immutable once approved by admin" />
        </F>
        <F label="Allow Corrections" hint="Only if lock is enabled">
          <Toggle checked={!!s.allowCorrectionsAfterLock} onChange={toggle('allowCorrectionsAfterLock')} disabled={readOnly}
            label="Allow corrections after lock (requires re-approval)"
            desc="Enables amendments to locked records with a new approval cycle" />
        </F>
      </Card>

      <CompensationStructureCard />
      <RaisePolicyCard />

      <Card icon={Calculator} title="Pay Components" desc="Toggle automatic calculation features">
        <F label="Auto Tax Calculation">
          <Toggle checked={s.autoTaxCalculation !== false} onChange={toggle('autoTaxCalculation')} disabled={readOnly}
            label="Calculate TDS automatically" desc="Based on selected tax regime and declarations" />
        </F>
        <F label="Performance Bonus">
          <Toggle checked={s.includePerformanceBonus !== false} onChange={toggle('includePerformanceBonus')} disabled={readOnly}
            label="Include performance bonus in payroll" desc="Configurable per employee or department" />
        </F>
        <F label="Pro-rata for Joiners">
          <Toggle checked={s.proRataForNewJoiners !== false} onChange={toggle('proRataForNewJoiners')} disabled={readOnly}
            label="Calculate pro-rata salary for new joiners" desc="Based on joining date within the pay period" />
        </F>
      </Card>

      <Card icon={RefreshCw} title="Auto Sync (Cron Scheduler)" desc="Scheduled attendance pull from HRMS">
        <F label="Auto Sync" hint="Runs at 18:00 on the last day of the pay cycle">
          <Toggle checked={s.autoSyncEnabled !== false} onChange={toggle('autoSyncEnabled')} disabled={readOnly}
            label="Enable scheduled attendance sync"
            desc="Pulls attendance from HRMS at 18:00 on the last day of the pay cycle" />
        </F>
        <F label="Retry Attempts">
          <select className={styles.select} value={s.syncRetryAttempts || 3} onChange={set('syncRetryAttempts')} disabled={readOnly}>
            {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} attempts</option>)}
          </select>
        </F>
        <F label="Retry Gap">
          <select className={styles.select} value={s.syncRetryGapHours || 2} onChange={set('syncRetryGapHours')} disabled={readOnly}>
            {[1,2,3,6,12].map(n => <option key={n} value={n}>{n} hour{n>1?'s':''}</option>)}
          </select>
        </F>
      </Card>
    </>
  );
}
