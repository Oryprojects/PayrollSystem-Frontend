import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import api from '../../../services/api';
import NoteField from '../../../components/common/NoteField';
import { Button, C } from '../../../components/ui-kit';
import { formatINR } from '../../../utils/formatINR';
import { annualCtcFor } from '../../../utils/salaryStructure';
import { useSalaryPolicy } from '../../../utils/salaryPolicy';
import { conversionProblem, defaultMonth, parseRupees, payMonthOption, paymentMonths } from '../../../utils/compensation';
import { DEFAULT_PROBATION_MONTHS, PROBATION_MONTHS, dayText, endOfPeriod, probationLabel } from '../../../utils/employmentPeriods';
import { errorText, field, hint, label, money } from './styles';

/**
 * Move an intern to Full-Time. The manager says the new role and pay and the first pay month; nothing changes on the employee until
 * HR approves, and then the employee's own record is updated. The annual CTC fills itself from the Monthly Gross the way the Add
 * Employee form does, and can be corrected.
 */
export default function InternConversionDialog({ employee, months, onClose, onDone }) {
  // an open month with a later one already signed off is not offered: that month would stay on the intern's pay (the server refuses it too)
  const options = useMemo(() => {
    const signedOff = (Array.isArray(months) ? months : []).filter((m) => !m.payable && (m.state === 'SIGNED_OFF' || m.state === 'PAID'))
      .map((m) => String(m.cycleStart));
    const lastSignedOff = signedOff.sort().pop();
    return paymentMonths(months).filter((m) => !lastSignedOff || String(m.cycleStart) > lastSignedOff);
  }, [months]);
  const [role, setRole] = useState('');
  const [grossText, setGrossText] = useState('');
  const [ctcText, setCtcText] = useState('');
  const [ctcEdited, setCtcEdited] = useState(false);
  const [monthKey, setMonthKey] = useState(() => defaultMonth(months)?.cycleStart || '');
  const [probationMonths, setProbationMonths] = useState(DEFAULT_PROBATION_MONTHS);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const gross = parseRupees(grossText);
  const ctc = parseRupees(ctcText);
  // Full-Time from the pay month chosen, so PF applies; CTC = Monthly Gross × 12
  const salaryPolicy = useSalaryPolicy();
  const ctcOpts = { pfApplies: true, pfCeiling: salaryPolicy.pfCeiling !== false };
  const problem = conversionProblem({ role, gross, ctc, currentGross: employee.monthlyGross, opts: ctcOpts });
  const chosen = options.find((m) => m.cycleStart === monthKey) || null;
  const valid = role.trim() !== '' && gross > 0 && ctc > 0 && !problem && !!chosen && reason.trim() !== '';

  const changeGross = (text) => {
    setGrossText(text);
    const g = parseRupees(text);
    if (!ctcEdited) setCtcText(g > 0 ? String(annualCtcFor(g, ctcOpts)) : '');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/manager/compensation/intern-conversions', {
        employeeId: employee.employeeId, newDesignation: role.trim(), newMonthlyGross: gross, newAnnualCtc: ctc,
        payMonth: chosen.month, payYear: chosen.year, probationMonths, reason: reason.trim(),
      });
      toast.success(data?.message || 'Sent to HR.');
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send the request. Try again.');
      setBusy(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <form
        role="dialog" aria-modal="true" aria-labelledby="convert-title" onSubmit={submit}
        style={{ background: C.white, borderRadius: 16, padding: 24, width: '100%', maxWidth: 520, maxHeight: '90vh',
                 overflowY: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <h2 id="convert-title" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: C.text }}>
              Move {employee.name} to Full-Time
            </h2>
            <div style={hint}>{employee.employeeId}{employee.department ? ` · ${employee.department}` : ''}</div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
            style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.3rem', color: C.muted }}>×</button>
        </div>

        <div style={{ padding: '10px 12px', background: C.sunken, borderRadius: 8, marginBottom: 14, fontSize: '0.88rem' }}>
          Now: <b>{employee.designation || 'Intern'}</b> · monthly gross <b style={money}>{formatINR(employee.monthlyGross)}</b> · annual CTC{' '}
          <b style={money}>{formatINR(employee.annualCtc)}</b>
        </div>

        <label htmlFor="convert-role" style={label}>New role</label>
        <input id="convert-role" type="text" autoFocus autoComplete="off" maxLength={150} value={role}
          onChange={(e) => setRole(e.target.value)} placeholder="e.g. Software Engineer" style={field} />

        <div style={{ display: 'flex', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 200px' }}>
            <label htmlFor="convert-gross" style={label}>New monthly gross (₹)</label>
            <input id="convert-gross" type="text" inputMode="numeric" autoComplete="off" value={grossText}
              onChange={(e) => changeGross(e.target.value)} style={{ ...field, ...money }} />
          </div>
          <div style={{ flex: '1 1 200px' }}>
            <label htmlFor="convert-ctc" style={label}>New annual CTC (₹)</label>
            <input id="convert-ctc" type="text" inputMode="numeric" autoComplete="off" value={ctcText}
              onChange={(e) => { setCtcEdited(true); setCtcText(e.target.value); }} style={{ ...field, ...money }} />
          </div>
        </div>
        <div aria-live="polite">
          {problem
            ? <div style={errorText} data-testid="convert-problem">{problem}</div>
            : <div style={hint}>The CTC fills in from the monthly gross; change it if the offer says otherwise.</div>}
        </div>

        <div style={{ marginTop: 14 }}>
          <label htmlFor="convert-month" style={label}>First pay month on Full-Time</label>
          <select id="convert-month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} style={field}>
            {options.map((m) => <option key={m.cycleStart} value={m.cycleStart}>{payMonthOption(m)}</option>)}
          </select>
          <div style={hint}>Only months that are still open are offered: a month already signed off stays on the intern&apos;s pay.</div>
        </div>

        {employee.probationEndDate ? (
          <div style={{ ...hint, marginTop: 14 }} data-testid="convert-probation-running">
            Probation has run since they joined and ends on {dayText(employee.probationEndDate)}. The move does not restart it.
          </div>
        ) : (
          <div style={{ marginTop: 14 }}>
            <label htmlFor="convert-probation" style={label}>Probation from date of joining</label>
            <select id="convert-probation" value={probationMonths} onChange={(e) => setProbationMonths(Number(e.target.value))} style={field}>
              {PROBATION_MONTHS.map((n) => <option key={n} value={n}>{probationLabel(n)}</option>)}
            </select>
            <div style={hint} data-testid="convert-probation-hint">
              {probationMonths === 0
                ? 'No probation: they are Active from the first Full-Time pay month.'
                : (employee.joinDate
                  ? `Counted from the date of joining: ends on ${dayText(endOfPeriod(employee.joinDate, probationMonths))}.`
                  : 'Counted from the date of joining.')}
            </div>
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <label htmlFor="convert-reason" style={label}>Reason (HR sees this)</label>
          <NoteField id="convert-reason" value={reason} onChange={setReason}
            placeholder="e.g. Delivered the payments module, consistently ahead of plan" style={field} />
        </div>

        <div style={{ ...hint, marginTop: 10 }}>
          HR decides it. Until then {employee.name} stays an intern; once HR approves, their role, employment type and pay change.
        </div>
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
