import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import api from '../../../services/api';
import NoteField from '../../../components/common/NoteField';
import { Badge, Button, C } from '../../../components/ui-kit';
import { formatINR } from '../../../utils/formatINR';
import { numberToWords } from '../../../utils/numberToWords';
import {
  chronological, defaultMonth, firstMonthOfNextYear, firstPayable, monthlyChange, parseRupees, payMonthOption, percentUp, raiseMonthNote,
  raiseProblem, raiseRange, typesOfKind, yearlyUse,
} from '../../../utils/compensation';
import { errorText, field, hint, label, money } from './styles';
import { dayText } from '../../../utils/employmentPeriods';
import { ctcOptions } from '../../../utils/salaryStructure';
import { useSalaryPolicy } from '../../../utils/salaryPolicy';

/** 7,41,600 for a placeholder: the least a raise of this pay type can be, in the way it is typed. */
const typed = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });

/**
 * Propose a raise for one person. Nothing here decides anything: HR does, every time. The form's job is to make the proposal clear
 * (which pay type it is, what it allows, what it costs a month, whether paid months turn into arrears) and to keep it from sending
 * what the server would refuse.
 */
export default function RaiseDialog({ employee, months, structure, onClose, onDone }) {
  // the new CTC's gross under the company's rule depends on whether PF applies to this person and on the PF ceiling in Settings
  const salaryPolicy = useSalaryPolicy();
  const ctcOpts = ctcOptions(employee?.employmentType, employee?.designation, salaryPolicy);
  const options = useMemo(() => chronological(months), [months]);
  const raiseTypes = useMemo(() => typesOfKind(structure, 'INCREMENT'), [structure]);
  const [typeCode, setTypeCode] = useState(() => raiseTypes[0]?.code || '');
  const [ctcText, setCtcText] = useState('');
  // opens on the first month the raise can start in: the earliest open one, or the first after their probation
  const [monthKey, setMonthKey] = useState(() => (
    (employee.raiseFromCycle && firstPayable(months, employee.raiseFromCycle)) || defaultMonth(months))?.cycleStart || '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const payType = raiseTypes.find((t) => t.code === typeCode) || null;
  const range = raiseRange(employee, payType);
  const current = Number(employee.annualCtc);
  const next = parseRupees(ctcText);
  const problem = ctcText.trim() ? raiseProblem(current, next, payType, range) : '';
  const chosen = options.find((m) => m.cycleStart === monthKey) || null;
  const note = raiseMonthNote(options, chosen);
  const use = payType ? yearlyUse(employee.usageByYear?.[payType.code], chosen, payType.maxPerYear) : null;
  const nextYear = use?.full ? firstMonthOfNextYear(options, chosen) : null;
  const tooEarly = !!employee.raiseFromCycle && !!chosen && chosen.cycleStart < employee.raiseFromCycle;
  const valid = !!payType && ctcText.trim() !== '' && !problem && !!chosen && reason.trim() !== '' && !use?.full && !tooEarly;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/manager/compensation/increments', {
        employeeId: employee.employeeId, payType: payType.code, newAnnualCtc: next, payMonth: chosen.month, payYear: chosen.year,
        reason: reason.trim(),
      });
      toast.success(data?.message || 'Raise proposed. HR will review it.');
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send the proposal. Try again.');
      setBusy(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <form
        role="dialog" aria-modal="true" aria-labelledby="raise-title" onSubmit={submit}
        style={{ background: C.white, borderRadius: 16, padding: 24, width: '100%', maxWidth: 520, maxHeight: '90vh',
                 overflowY: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <h2 id="raise-title" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: C.text }}>
              Propose a raise for {employee.name}
            </h2>
            <div style={hint}>{employee.employeeId}{employee.department ? ` · ${employee.department}` : ''}</div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
            style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.3rem', color: C.muted }}>×</button>
        </div>

        <div style={{ padding: '10px 12px', background: C.sunken, borderRadius: 8, marginBottom: 14, fontSize: '0.88rem' }}>
          Annual CTC now <b style={money}>{formatINR(current)}</b> · monthly gross{' '}
          <span style={money}>{formatINR(Number(employee.monthlyGross) || current / 12)}</span>
        </div>

        {employee.onProbation && (
          <div data-testid="probation-note" style={{ ...hint, color: C.amberDeep, marginBottom: 10 }}>
            {employee.name} is on probation{employee.probationEndDate ? ` until ${dayText(employee.probationEndDate)}` : ''}.{' '}
            {employee.eligibility?.raise ? employee.eligibility.reason : 'A raise can be proposed once they are confirmed.'}
          </div>
        )}

        <label htmlFor="raise-type" style={label}>Kind of raise</label>
        <select id="raise-type" value={typeCode} onChange={(e) => setTypeCode(e.target.value)} style={field}>
          {raiseTypes.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
        </select>
        {payType && (
          <div style={hint} data-testid="type-help">
            {payType.rangeText}, {payType.limitText}.{payType.note ? ` ${payType.note}` : ''}
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <label htmlFor="raise-ctc" style={label}>New annual CTC (₹)</label>
          <input id="raise-ctc" type="text" inputMode="numeric" autoFocus autoComplete="off" value={ctcText}
            onChange={(e) => setCtcText(e.target.value)} placeholder={range?.newCtcLow != null ? typed(range.newCtcLow) : undefined}
            style={{ ...field, ...money }} aria-invalid={!!problem} aria-describedby="raise-ctc-help" />
          <div id="raise-ctc-help" aria-live="polite">
            {problem ? (
              <div style={errorText}>{problem}</div>
            ) : ctcText.trim() && Number.isFinite(next) ? (
              <div style={{ ...hint, color: C.text }} data-testid="raise-preview">
                <Badge tone="success">+{percentUp(current, next)}%</Badge>{' '}
                adds <b style={money}>{formatINR(monthlyChange(current, next, employee.monthlyGross, ctcOpts))}</b> a month · {numberToWords(next)}
              </div>
            ) : range && range.newCtcLow != null && range.newCtcHigh != null ? (
              <div style={hint} data-testid="raise-range">
                For {employee.name} this kind of raise is between <b style={money}>{formatINR(range.newCtcLow)}</b> and{' '}
                <b style={money}>{formatINR(range.newCtcHigh)}</b> a year.
              </div>
            ) : range && range.newCtcLow != null ? (
              <div style={hint} data-testid="raise-range">
                For {employee.name} this kind of raise is at least <b style={money}>{formatINR(range.newCtcLow)}</b> a year.
              </div>
            ) : range && range.newCtcHigh != null ? (
              <div style={hint} data-testid="raise-range">
                For {employee.name} this kind of raise is at most <b style={money}>{formatINR(range.newCtcHigh)}</b> a year.
              </div>
            ) : (
              <div style={hint}>Whole rupees, higher than today&apos;s.</div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <label htmlFor="raise-month" style={label}>First pay month on the new CTC</label>
          <select id="raise-month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} style={field}>
            {options.map((m) => <option key={m.cycleStart} value={m.cycleStart}>{payMonthOption(m)}</option>)}
          </select>
          {note && <div style={{ ...hint, color: C.amberDeep }} data-testid="arrears-note">{note}</div>}
          {tooEarly && (
            <div role="alert" style={errorText} data-testid="too-early">
              Probation holds this back for {employee.name}: a raise can start from {employee.raiseFromPayMonth} pay.
            </div>
          )}
          {use && use.max > 0 && use.year && (
            use.full ? (
              <div role="alert" style={errorText} data-testid="yearly-limit">
                {employee.name} already has {use.count} of the {use.max} {payType.label.toLowerCase()} allowed in {use.year}.{' '}
                {nextYear ? `Choose ${nextYear.label} pay or a later month.` : 'Choose a month in a later year.'}
              </div>
            ) : (
              <div style={hint} data-testid="yearly-use">{payType.label} in {use.year}: {use.count} of {use.max}.</div>
            )
          )}
        </div>

        <div style={{ marginTop: 14 }}>
          <label htmlFor="raise-reason" style={label}>Reason (HR sees this)</label>
          <NoteField id="raise-reason" value={reason} onChange={setReason} placeholder="e.g. Annual appraisal, promoted to Senior Engineer"
            style={field} />
        </div>

        <div style={{ ...hint, marginTop: 10 }}>HR decides every raise. It takes effect only once HR has approved it.</div>
        {error && <div role="alert" style={errorText}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={!valid || busy} style={{ opacity: !valid || busy ? 0.6 : 1 }}>
            {busy ? 'Sending…' : 'Send to HR'}
          </Button>
        </div>
      </form>
    </div>
  );
}
