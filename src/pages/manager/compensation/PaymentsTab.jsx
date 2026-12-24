import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import api from '../../../services/api';
import NoteField from '../../../components/common/NoteField';
import { Button, C } from '../../../components/ui-kit';
import { formatINR } from '../../../utils/formatINR';
import { numberToWords } from '../../../utils/numberToWords';
import {
  defaultMonth, firstMonthOfNextYear, PAYMENT_KINDS, parseRupees, paymentMonths, paymentRange, paymentRangeProblem, rangeInRupees,
  SKIPPED_SALARY, typesOfKind, yearlyUse,
} from '../../../utils/compensation';
import PayStructure from './PayStructure';
import RequestList from './RequestList';
import { card, errorText, field, hint, label, money, sectionTitle } from './styles';

/** 1,000 for a placeholder: the least this pay type can be, in the way it is typed. */
const typed = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/**
 * A bonus, performance allowance or arrears payment for one pay month, and the ones already asked for. Each is of a PAY TYPE from the
 * company's pay structure (a spot award, a festival bonus, a quarterly allowance, the salary of a month that was skipped...), and the
 * form says what that type allows for the person chosen: the least and most, and how many of the year they already have.
 *
 * Every payment goes to HR for approval, whatever its size. The form keeps a request from being sent that the server would refuse.
 */
export default function PaymentsTab({ team, months, structure, requests, onChanged }) {
  const open = useMemo(() => paymentMonths(months), [months]);
  const [employeeId, setEmployeeId] = useState('');
  const [typeCode, setTypeCode] = useState(() => typesOfKind(structure, 'BONUS')[0]?.code || '');
  const [skippedKey, setSkippedKey] = useState('');
  const [amountText, setAmountText] = useState('');
  const [monthKey, setMonthKey] = useState(() => defaultMonth(months)?.cycleStart || '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [tick, setTick] = useState(0);
  const [skippedLoaded, setSkippedLoaded] = useState({ key: null, rows: [], error: '' });

  const allTypes = useMemo(() => (structure?.types || []).filter((t) => t.manual !== false), [structure]);
  const payType = allTypes.find((t) => t.code === typeCode) || null;
  const person = team.find((t) => t.employeeId === employeeId) || null;
  const isSkipped = payType?.code === SKIPPED_SALARY;

  // The months a skipped salary can be asked for come from the server (only months OFPS holds no payroll for), once a person is
  // chosen. The list is "loading" whenever what is shown was fetched for someone else, so no state is set while an effect starts.
  const wantsSkipped = isSkipped && !!employeeId;
  const skippedFetchKey = wantsSkipped ? `${employeeId}|${tick}` : null;
  useEffect(() => {
    if (!skippedFetchKey) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/manager/compensation/skipped-months', { params: { employeeId } });
        if (!cancelled) setSkippedLoaded({ key: skippedFetchKey, rows: Array.isArray(data?.data) ? data.data : [], error: '' });
      } catch (e) {
        if (!cancelled) setSkippedLoaded({ key: skippedFetchKey, rows: [], error: e.response?.data?.message || 'Could not load the months.' });
      }
    })();
    return () => { cancelled = true; };
  }, [skippedFetchKey, employeeId]);
  const skippedLoading = wantsSkipped && skippedLoaded.key !== skippedFetchKey;
  const skippedRows = wantsSkipped && !skippedLoading ? skippedLoaded.rows : [];
  const skipped = isSkipped ? skippedRows.find((m) => m.cycleStart === skippedKey) || null : null;

  const amount = parseRupees(amountText);
  const range = paymentRange(person, payType, skipped);
  const formProblem = amountText.trim() === '' ? ''
    : !(amount > 0) ? 'Enter an amount greater than zero.'
    : Math.round(amount * 100) !== amount * 100 ? 'The amount can have at most two decimal places.' : '';
  const amountProblem = formProblem || (amountText.trim() === '' ? '' : paymentRangeProblem(amount, range, payType));
  const chosen = open.find((m) => m.cycleStart === monthKey) || null;
  const use = payType && person ? yearlyUse(person.usageByYear?.[payType.code], chosen, payType.maxPerYear) : null;
  const nextYear = use?.full ? firstMonthOfNextYear(months, chosen) : null;
  const needsCtc = !!person && !!payType && payType.basis !== 'RUPEES' && !isSkipped && !range;
  // someone serving notice gets nothing discretionary; interns and probation staff get no performance pay; arrears are money owed
  const performance = payType?.kind === 'PERFORMANCE_ALLOWANCE' || payType?.code === 'PERFORMANCE_BONUS';
  const allowed = performance ? person?.eligibility?.performancePay : person?.eligibility?.extraPay;
  const blocked = person?.eligibility && allowed === false && payType?.kind !== 'ARREARS' ? person.eligibility.reason
    : performance && person?.raiseFromCycle && chosen && chosen.cycleStart < person.raiseFromCycle
      ? `Probation holds performance pay back for ${person.name}: it can be paid from ${person.raiseFromPayMonth} pay.` : '';
  const valid = !blocked && !!employeeId && !!payType && amountText.trim() !== '' && !amountProblem && !!chosen && reason.trim() !== '' && !use?.full
    && (!isSkipped || (!!skipped && !skipped.requestId));

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const body = { employeeId, payType: payType.code, amount, payMonth: chosen.month, payYear: chosen.year, reason: reason.trim() };
      if (isSkipped) { body.relatesMonth = skipped.month; body.relatesYear = skipped.year; }
      const { data } = await api.post('/manager/compensation/adjustments', body);
      toast.success(data?.message || 'Payment requested.');
      setAmountText('');
      setReason('');
      setSkippedKey('');
      setTick((n) => n + 1);
      onChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send the request. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r) => {
    setBusyId(r.id);
    try {
      await api.post(`/manager/compensation/requests/${r.id}/cancel`);
      toast.success('Request cancelled.');
      setTick((n) => n + 1);
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not cancel the request.');
    } finally {
      setBusyId(null);
    }
  };

  const payments = requests.filter((r) => r.kind !== 'INCREMENT');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section aria-labelledby="payment-title" style={card}>
        <h2 id="payment-title" style={sectionTitle}>Add a payment</h2>
        <p style={{ ...hint, marginTop: -6, marginBottom: 14, color: C.text }} data-testid="hr-note">
          Every payment goes to HR for approval, whatever its size. Once HR approves it, it is paid with the salary of the month you
          choose. What each kind of payment can be, and how many times a year one person can have it, is set by the pay structure.
        </p>
        <form onSubmit={submit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <div>
            <label htmlFor="pay-employee" style={label}>Employee</label>
            <select id="pay-employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} style={field}>
              <option value="">Choose…</option>
              {team.map((t) => <option key={t.employeeId} value={t.employeeId}>{t.name} ({t.employeeId})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pay-type" style={label}>What for</label>
            <select id="pay-type" value={typeCode} onChange={(e) => setTypeCode(e.target.value)} style={field}>
              {PAYMENT_KINDS.map((k) => {
                const types = typesOfKind(structure, k.value);
                return types.length ? (
                  <optgroup key={k.value} label={k.label}>
                    {types.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
                  </optgroup>
                ) : null;
              })}
            </select>
            {payType && <div style={hint} data-testid="type-help">{payType.rangeText}, {payType.limitText}.</div>}
          </div>
          {isSkipped && (
            <div>
              <label htmlFor="pay-skipped" style={label}>Month whose salary was skipped</label>
              <select id="pay-skipped" value={skippedKey} onChange={(e) => setSkippedKey(e.target.value)} style={field} disabled={!employeeId || skippedLoading}>
                <option value="">{!employeeId ? 'Choose an employee first' : skippedLoading ? 'Loading…' : skippedRows.length ? 'Choose…' : 'No month to choose'}</option>
                {skippedRows.map((m) => (
                  <option key={m.cycleStart} value={m.cycleStart} disabled={!!m.requestId}>
                    {m.label}{m.requestId ? ` — already asked for (request #${m.requestId})` : ''}
                  </option>
                ))}
              </select>
              <div style={hint} data-testid="skipped-help">
                {skippedLoaded.error && wantsSkipped && !skippedLoading ? skippedLoaded.error
                  : 'Only months OFPS holds no payroll for are listed: a month that was paid through OFPS was not skipped.'}
              </div>
            </div>
          )}
          <div>
            <label htmlFor="pay-amount" style={label}>Amount (₹)</label>
            <input id="pay-amount" type="text" inputMode="decimal" autoComplete="off" value={amountText}
              onChange={(e) => setAmountText(e.target.value)} placeholder={range ? typed(range.low) : undefined} style={{ ...field, ...money }}
              aria-invalid={!!amountProblem} aria-describedby="pay-amount-help" />
            <div id="pay-amount-help" aria-live="polite">
              {amountProblem
                ? <div style={errorText}>{amountProblem}</div>
                : amount > 0 ? (
                  // numberToWords rounds to whole rupees, so paise are shown as figures rather than put into words wrongly
                  <div style={hint} data-testid="amount-preview">{Number.isInteger(amount) ? numberToWords(amount) : formatINR(amount, { paise: true })}</div>
                ) : range ? (
                  <div style={hint} data-testid="amount-range">
                    {person ? `For ${person.name}: ` : ''}between <b style={money}>{formatINR(range.low)}</b> and <b style={money}>{formatINR(range.high)}</b>.
                  </div>
                ) : needsCtc ? (
                  <div style={hint} data-testid="amount-range">{person.name} has no CTC on record, so the range cannot be worked out. Ask the Admin to set it first.</div>
                ) : payType && !person ? (
                  <div style={hint} data-testid="amount-range">{payType.rangeText}.</div>
                ) : null}
            </div>
          </div>
          <div>
            <label htmlFor="pay-month" style={label}>Paid with the salary of</label>
            <select id="pay-month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} style={field}>
              {open.map((m) => <option key={m.cycleStart} value={m.cycleStart}>{m.label}{m.current ? ' (current)' : ''}</option>)}
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="pay-reason" style={label}>Reason (it goes on the payroll record)</label>
            <NoteField id="pay-reason" value={reason} onChange={setReason} style={field}
              placeholder="e.g. Diwali bonus, Q3 targets exceeded" />
          </div>
          {use && use.max > 0 && use.year && (
            use.full ? (
              <div role="alert" style={{ ...errorText, gridColumn: '1 / -1', marginTop: 0 }} data-testid="yearly-limit">
                {person.name} already has {use.count} of the {use.max} {payType.label.toLowerCase()} allowed in {use.year}.{' '}
                {nextYear ? `Choose ${nextYear.label} pay or a later month.` : 'Choose a month in a later year.'}
              </div>
            ) : (
              <div style={{ ...hint, gridColumn: '1 / -1' }} data-testid="yearly-use">
                {payType.label} for {person.name} in {use.year}: {use.count} of {use.max}.
              </div>
            )
          )}
          {skipped && (
            <div style={{ ...hint, gridColumn: '1 / -1' }} data-testid="skipped-range">
              {skipped.label} pay was {formatINR(skipped.monthlyPay)} a month ({formatINR(skipped.annualCtc)} a year), so a skipped
              salary of that month can be {rangeInRupees({ low: Number(skipped.least), high: Number(skipped.most) })}.
            </div>
          )}
          {blocked && <div role="alert" data-testid="payment-blocked" style={{ ...errorText, gridColumn: '1 / -1', marginTop: 0 }}>{blocked}</div>}
          {error && <div role="alert" style={{ ...errorText, gridColumn: '1 / -1', marginTop: 0 }}>{error}</div>}
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <Button type="submit" disabled={!valid || busy} style={{ opacity: !valid || busy ? 0.6 : 1 }}>
              {busy ? 'Sending…' : 'Send to HR'}
            </Button>
          </div>
        </form>
      </section>

      <PayStructure structure={structure} kinds={['BONUS', 'PERFORMANCE_ALLOWANCE', 'ARREARS']} />

      <section aria-labelledby="payment-requests-title">
        <h2 id="payment-requests-title" style={sectionTitle}>Payment requests</h2>
        <RequestList requests={payments} onCancel={cancel} busyId={busyId} emptyText="You have not asked for any payments." />
      </section>
    </div>
  );
}
