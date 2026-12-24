import { X, Cpu, GitBranch, Table2, TrendingUp, Gauge, BadgeCheck } from 'lucide-react';

/**
 * "Inside the forecast" — the proof behind the Predictive Intelligence number.
 * Renders the explainability payload from /admin/ai/predict-payroll:
 * methodology steps, the baseline→forecast driver waterfall (reconciles to the
 * rupee), deduction breakdown, per-employee engine output, the actual-vs-forecast
 * trend, and an honest confidence score with its reasons.
 */

const inr = (n) => '₹' + Number(n ?? 0).toLocaleString('en-IN');
const signed = (n) => (n >= 0 ? '+' : '−') + inr(Math.abs(n));

const S = {
  ink: '#0f172a', mid: '#334155', muted: '#64748b', faint: '#94a3b8',
  line: '#e2e8f0', border: '#cbd5e1', blue: '#1B6FC2', violet: '#6C5CE7',
  green: '#0FA47F', red: '#E5484D', amber: '#B45309', sunken: '#f8fafc',
};

const LABEL = { fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: S.muted };
const MONO = "'JetBrains Mono','SFMono-Regular',monospace";

const Section = ({ Icon, title, children }) => (
  <section style={{ marginBottom: 22 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, ...LABEL, marginBottom: 10 }}>
      <Icon size={14} color={S.blue} /> {title}
    </div>
    {children}
  </section>
);

/** Waterfall row: label + signed amount + a bar proportional to |amount|. */
const WaterRow = ({ label, sub, amount, max, tone, mono }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) 90px minmax(0,1fr)', gap: 10, alignItems: 'center', padding: '7px 0', borderBottom: `1px solid ${S.line}` }}>
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: S.ink }}>{label}</div>
      {sub && <div style={{ fontSize: '0.72rem', color: S.faint }}>{sub}</div>}
    </div>
    <div style={{ fontFamily: MONO, fontSize: '0.82rem', fontWeight: 700, textAlign: 'right', color: tone }}>
      {mono || signed(amount)}
    </div>
    <div style={{ height: 8, borderRadius: 99, background: S.sunken, overflow: 'hidden' }}>
      <div style={{ height: '100%', borderRadius: 99, background: tone, width: `${Math.min(100, Math.abs(amount) / (max || 1) * 100)}%`, opacity: 0.75 }} />
    </div>
  </div>
);

/** Inline SVG sparkline of past actuals + the forecast point (hollow, dashed). */
const TrendSpark = ({ series }) => {
  if (!series || series.length < 2) return null;
  const W = 560, H = 120, PAD = 26;
  const vals = series.map(p => p.netPay);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i) => PAD + (i * (W - PAD * 2)) / (series.length - 1);
  const y = (v) => H - PAD - ((v - min) * (H - PAD * 2)) / span;
  const pts = series.map((p, i) => [x(i), y(p.netPay)]);
  const actualPts = pts.slice(0, -1);
  const lastActual = pts[pts.length - 2];
  const forecastPt = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Payroll trend">
      <polyline points={actualPts.map(p => p.join(',')).join(' ')} fill="none" stroke={S.blue} strokeWidth="2.5" strokeLinejoin="round" />
      <line x1={lastActual[0]} y1={lastActual[1]} x2={forecastPt[0]} y2={forecastPt[1]} stroke={S.violet} strokeWidth="2.5" strokeDasharray="6 5" />
      {actualPts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="4" fill={S.blue} />)}
      <circle cx={forecastPt[0]} cy={forecastPt[1]} r="5.5" fill="#fff" stroke={S.violet} strokeWidth="2.5" />
      {series.map((p, i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill={i === series.length - 1 ? S.violet : S.faint} fontWeight={i === series.length - 1 ? 800 : 500}>
          {p.label}
        </text>
      ))}
      {series.map((p, i) => (
        <text key={'v' + i} x={x(i)} y={y(p.netPay) - 9} textAnchor="middle" fontSize="9.5" fill={S.muted} fontFamily={MONO}>
          {'₹' + Math.round(p.netPay / 1000) + 'k'}
        </text>
      ))}
    </svg>
  );
};

export default function ForecastExplainer({ pred, onClose }) {
  if (!pred) return null;
  const d = pred.drivers;
  const ded = pred.deductionBreakdown || {};
  const conf = pred.confidence || {};
  const waterMax = d ? Math.max(
    Math.abs(d.baselineNet || 0), Math.abs(d.forecastNet || 0),
    Math.abs(d.newJoiners?.amount || 0), Math.abs(d.exits?.amount || 0),
    Math.abs(d.existingStaffChanges?.amount || 0), 1) : 1;

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(11,27,51,0.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 20, width: 'min(760px, 100%)', maxHeight: '90vh', overflowY: 'auto', padding: '24px 26px', boxShadow: '0 24px 80px rgba(11,27,51,0.35)', fontFamily: "'Inter', sans-serif" }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
          <div>
            <div style={{ ...LABEL, color: S.violet }}>Inside the forecast</div>
            <h2 style={{ margin: '6px 0 2px', fontSize: '1.35rem', color: S.ink, fontWeight: 800 }}>
              {pred.month} {pred.year} · {inr(pred.predictedTotalNetPay)}
            </h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: S.muted }}>
              Every number below is auditable — tap nothing, hide nothing.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close"
            style={{ border: `1px solid ${S.line}`, background: '#fff', borderRadius: 10, width: 34, height: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: S.muted }}>
            <X size={16} />
          </button>
        </div>

        {/* Engine parity banner */}
        <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start', background: 'rgba(27,111,194,0.06)', border: '1px solid rgba(27,111,194,0.2)', borderRadius: 12, padding: '10px 13px', margin: '12px 0 20px' }}>
          <BadgeCheck size={16} color={S.blue} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: '0.8rem', color: S.mid, lineHeight: 1.5 }}>{pred.engineParity}</div>
        </div>

        {/* Confidence */}
        <Section Icon={Gauge} title={`Confidence · ${conf.score ?? '—'}%`}>
          <div style={{ height: 9, borderRadius: 99, background: S.sunken, overflow: 'hidden', marginBottom: 9 }}>
            <div style={{ height: '100%', width: `${conf.score || 0}%`, borderRadius: 99, background: `linear-gradient(90deg, ${S.blue}, ${S.violet})` }} />
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {(conf.reasons || []).map((r, i) => (
              <li key={i} style={{ fontSize: '0.78rem', color: S.muted }}>{r}</li>
            ))}
          </ul>
        </Section>

        {/* How it was computed */}
        <Section Icon={Cpu} title="How this number was computed">
          <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(pred.methodology || []).map((s, i) => (
              <li key={i} style={{ display: 'flex', gap: 11 }}>
                <span style={{ flexShrink: 0, width: 22, height: 22, borderRadius: 99, background: 'rgba(108,92,231,0.1)', color: S.violet, fontSize: '0.72rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: S.ink }}>{s.title}</div>
                  <div style={{ fontSize: '0.78rem', color: S.muted, lineHeight: 1.5 }}>{s.detail}</div>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        {/* Driver waterfall */}
        {d && (
          <Section Icon={GitBranch} title={`Why it moved vs ${d.baselineLabel}`}>
            <WaterRow label={`Baseline · ${d.baselineLabel}`} sub="Actual net payout of the last processed run"
              amount={d.baselineNet} max={waterMax} tone={S.muted} mono={inr(d.baselineNet)} />
            <WaterRow label={`New joiners (${d.newJoiners?.count || 0})`}
              sub={(d.newJoiners?.names || []).slice(0, 3).join(', ') || 'None'}
              amount={d.newJoiners?.amount || 0} max={waterMax} tone={S.green} />
            <WaterRow label={`Exits (${d.exits?.count || 0})`}
              sub={(d.exits?.names || []).slice(0, 3).join(', ') || 'None'}
              amount={d.exits?.amount || 0} max={waterMax} tone={S.red} />
            <WaterRow label="Existing staff changes" sub="LOP risk, salary revisions"
              amount={d.existingStaffChanges?.amount || 0} max={waterMax}
              tone={(d.existingStaffChanges?.amount || 0) >= 0 ? S.green : S.amber} />
            {Math.abs(d.baselineReconciliation || 0) >= 1 && (
              <WaterRow label="Baseline adjustments" sub="One-time items in the baseline run (bonuses, arrears, rounding)"
                amount={d.baselineReconciliation} max={waterMax} tone={S.faint} />
            )}
            <WaterRow label={`Forecast · ${pred.month} ${pred.year}`} sub="Sum of every row above — reconciles to the rupee"
              amount={d.forecastNet} max={waterMax} tone={S.violet} mono={inr(d.forecastNet)} />

            {(d.existingStaffChanges?.topMovers || []).length > 0 && (
              <div style={{ marginTop: 10, background: S.sunken, borderRadius: 12, padding: '10px 13px' }}>
                <div style={{ ...LABEL, fontSize: '0.66rem', marginBottom: 6 }}>Top movers</div>
                {(d.existingStaffChanges.topMovers).map((mv, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.8rem', padding: '3px 0' }}>
                    <span style={{ color: S.ink, fontWeight: 600 }}>{mv.employeeName} <span style={{ color: S.faint, fontWeight: 400 }}>· {mv.reason}</span></span>
                    <span style={{ fontFamily: MONO, fontWeight: 700, color: mv.delta >= 0 ? S.green : S.amber }}>{signed(mv.delta)}</span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}

        {/* Trend */}
        {(pred.trendSeries || []).length >= 2 && (
          <Section Icon={TrendingUp} title="Actuals vs this forecast">
            <div style={{ border: `1px solid ${S.line}`, borderRadius: 14, padding: '12px 8px 4px' }}>
              <TrendSpark series={pred.trendSeries} />
              <div style={{ display: 'flex', gap: 14, padding: '4px 10px 8px', fontSize: '0.72rem', color: S.faint }}>
                <span><span style={{ display: 'inline-block', width: 16, height: 3, background: S.blue, borderRadius: 2, verticalAlign: 'middle', marginRight: 5 }} />Processed runs (actual)</span>
                <span><span style={{ display: 'inline-block', width: 16, height: 3, background: S.violet, borderRadius: 2, verticalAlign: 'middle', marginRight: 5, opacity: 0.7 }} />Forecast</span>
              </div>
            </div>
          </Section>
        )}

        {/* Deduction breakdown */}
        <Section Icon={Table2} title="Forecast deduction breakdown">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 9, marginBottom: 16 }}>
            {[['PF', ded.pf], ['ESI', ded.esi], ['PT', ded.pt], ['TDS', ded.tds], ['LOP', ded.lop]].map(([k, v]) => (
              <div key={k} style={{ border: `1px solid ${S.line}`, borderRadius: 12, padding: '9px 11px', background: S.sunken }}>
                <div style={{ ...LABEL, fontSize: '0.62rem' }}>{k}</div>
                <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: '0.88rem', color: S.ink }}>{inr(v)}</div>
              </div>
            ))}
          </div>

          {/* Per-employee engine output. Column set is complete on purpose: a
              reader doing row arithmetic (Gross − PF − ESI − PT − TDS − LOP)
              must land exactly on Net. Regime tag explains why an old-regime
              mid-earner pays TDS while a new-regime higher earner pays ₹0. */}
          {(() => {
            const showEsi = (pred.perEmployee || []).some(e => (e.esi || 0) > 0);
            const heads = ['Employee', 'Gross', 'LOP days', 'LOP ₹', 'PF', ...(showEsi ? ['ESI'] : []), 'PT', 'TDS', 'Net'];
            return (
              <div style={{ border: `1px solid ${S.line}`, borderRadius: 14, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead>
                      <tr style={{ background: S.sunken }}>
                        {heads.map(h => (
                          <th key={h} style={{ textAlign: h === 'Employee' ? 'left' : 'right', padding: '8px 10px', ...LABEL, fontSize: '0.62rem', borderBottom: `1px solid ${S.line}`, whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(pred.perEmployee || []).map((e, i) => {
                        const cells = [e.monthlyGross, e.predictedLopDays, e.lopAmount, e.pf,
                          ...(showEsi ? [e.esi] : []), e.pt, e.tds, e.predictedNet];
                        const netIdx = cells.length - 1;
                        return (
                          <tr key={i} style={{ borderBottom: `1px solid ${S.line}` }}>
                            <td style={{ padding: '7px 10px', fontWeight: 600, color: S.ink, whiteSpace: 'nowrap' }}>
                              {e.employeeName}{' '}
                              <span style={{ color: S.faint, fontWeight: 400 }}>{e.employeeId}</span>{' '}
                              {e.taxRegime && (
                                <span style={{ fontSize: '0.6rem', fontWeight: 800, letterSpacing: '0.04em', padding: '1px 6px', borderRadius: 99, background: e.taxRegime === 'OLD' ? 'rgba(180,83,9,0.12)' : 'rgba(27,111,194,0.1)', color: e.taxRegime === 'OLD' ? S.amber : S.blue }}>
                                  {e.taxRegime}
                                </span>
                              )}
                            </td>
                            {cells.map((v, j) => (
                              <td key={j} style={{ padding: '7px 10px', textAlign: 'right', fontFamily: MONO, color: j === netIdx ? S.ink : S.mid, fontWeight: j === netIdx ? 700 : 500 }}>
                                {j === 1 ? v : inr(v)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div style={{ padding: '7px 12px', fontSize: '0.7rem', color: S.faint, background: S.sunken, borderTop: `1px solid ${S.line}` }}>
                  Row check: Gross − PF{showEsi ? ' − ESI' : ''} − PT − TDS − LOP = Net{!showEsi ? ' · ESI is ₹0 by company policy' : ''} · OLD/NEW = income-tax regime elected by the employee
                </div>
              </div>
            );
          })()}
        </Section>
      </div>
    </div>
  );
}
