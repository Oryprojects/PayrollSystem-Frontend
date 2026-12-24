import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Badge } from '../../components/ui-kit';
import { formatINR } from '../../utils/formatINR';
import { wrapText } from '../../utils/textLimits';

const RESULT = {
  MATCHES: { label: 'Matches', tone: 'success' },
  DIFFERENT: { label: 'Different', tone: 'danger' },
  MISSING: { label: 'Missing', tone: 'danger' },
  NOT_YET: { label: 'Not in yet', tone: 'neutral' },
  EXTRA: { label: 'Not approved', tone: 'warning' },
};

const mono = { fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontVariantNumeric: 'tabular-nums' };
const paise = (v) => formatINR(v, { paise: Number(v) % 1 !== 0 });

/** A raise is held as the annual CTC it pays on, everything else as the rupees of the line. */
const amount = (item, value) => (value == null ? '—' : (
  <span style={mono}>{paise(value)}{item.kind === 'INCREMENT' ? ' a year' : ''}</span>
));

/**
 * The manager's check of a pay run: what HR approved for this pay month for their team, against what the run holds.
 *
 * HR approves every compensation request and payroll applies it by itself, so nobody has to take it on trust that the right amount
 * went in. Each approved bonus, allowance, arrears or raise is shown beside what the run actually has, with whether it matches; a
 * line in the run that no approved request accounts for is named too. It changes nothing: a difference is for HR to put right.
 * Folded away when everything matches, open when something needs attention.
 */
export default function CompensationCheck({ runId }) {
  const [loaded, setLoaded] = useState({ runId: null, check: null, error: '' });

  // "loading" is whenever what is shown was fetched for another run, so no state is set while an effect starts
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/manager/compensation/run-check', { params: { runId } });
        if (!cancelled) setLoaded({ runId, check: data?.data || null, error: '' });
      } catch (e) {
        if (!cancelled) setLoaded({ runId, check: null, error: e.response?.data?.message || 'Could not load the compensation check.' });
      }
    })();
    return () => { cancelled = true; };
  }, [runId]);

  if (loaded.runId !== runId) return null;
  if (loaded.error) {
    return <div role="alert" data-testid="comp-check-error" style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--color-danger)' }}>{loaded.error}</div>;
  }
  const check = loaded.check;
  if (!check || !Array.isArray(check.items)) return null;       // an answer that is not a check shows nothing rather than failing the page

  const attention = check.needAttention;
  const empty = check.items.length === 0;
  const summary = empty
    ? `HR approved no raise or payment for your team in ${check.period} pay.`
    : attention > 0
      ? `${attention} of ${check.items.length} ${check.items.length === 1 ? 'item' : 'items'} ${attention === 1 ? 'needs' : 'need'} attention`
      : `Everything HR approved for your team is in the run as approved (${check.matching})`;
  const tone = empty ? 'neutral' : attention > 0 ? 'danger' : 'success';

  return (
    <details open={attention > 0} data-testid="comp-check"
      style={{ margin: '0 0 18px', border: '1px solid var(--color-hairline)', borderRadius: 10, padding: '10px 14px' }}>
      <summary style={{ cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontWeight: 700, color: 'var(--color-ink)', fontSize: 14 }}>
        Compensation check
        <Badge tone={tone}><span data-testid="comp-check-summary">{summary}</span></Badge>
        {check.notYet > 0 && <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-ink-muted)' }}>{check.notYet} not in the run yet</span>}
      </summary>

      {!empty && (
        <>
          <p style={{ fontSize: 12.5, color: 'var(--color-ink-muted)', margin: '10px 0' }}>
            What HR approved for {check.period} pay, against what this run holds. Nothing here changes the run: if something is wrong,
            tell HR and they can correct it and recompute.
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {['Employee', 'What', 'HR approved', 'In the run', 'Result'].map((h, i) => (
                    <th key={h} scope="col" style={{ padding: '8px 10px', textAlign: i >= 2 && i <= 3 ? 'right' : 'left', fontSize: 11, fontWeight: 700,
                      color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-hairline)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {check.items.map((item, i) => {
                  const r = RESULT[item.result] || { label: item.result, tone: 'neutral' };
                  return (
                    <tr key={`${item.requestId ?? 'x'}-${item.employeeId}-${item.kind}-${i}`} data-testid="comp-check-row"
                      style={{ borderBottom: '1px solid var(--color-hairline)', verticalAlign: 'top' }}>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ fontWeight: 600 }}>{item.employeeName || item.employeeId}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-ink-muted)' }}>{item.employeeId}</div>
                      </td>
                      <td style={{ padding: '8px 10px', maxWidth: 360 }}>
                        <div>{item.what}</div>
                        {item.note && <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 2, ...wrapText }}>{item.note}</div>}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>{amount(item, item.expected)}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>{amount(item, item.applied)}</td>
                      <td style={{ padding: '8px 10px' }}><Badge tone={r.tone}>{r.label}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </details>
  );
}
