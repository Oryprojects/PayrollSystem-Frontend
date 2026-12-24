import React, { useState, useEffect } from 'react';
import { motion as Motion } from 'framer-motion';
import { C } from '../../../components/ui-kit';
import { Calculator, ChevronDown, ChevronUp, Info, TrendingUp } from 'lucide-react';
import { LABEL, cardSx, INR, MONO, inputSx } from './tokens';
import { TopRule } from './ui';
import { estimateTds, errorMessage } from './api';

/**
 * Tax under both regimes for a given salary — computed by the payroll engine.
 *
 * This page used to implement the slab ladder a second time in JavaScript, and the copy
 * had drifted: it applied the §87A rebate against GROSS income and omitted marginal
 * relief, where the engine uses TAXABLE income and applies relief. Between roughly ₹12L
 * and ₹14L gross the two disagreed by as much as ₹62,400 on the same salary — the page
 * confidently showed a figure payroll would never charge.
 *
 * So the estimator asks `POST /tax-declaration/calculate`, the same endpoint payroll
 * computes through. It is slower than local arithmetic and needs loading and error states
 * that local arithmetic did not, which is the whole cost of the fix — and it is why the
 * page and payroll can no longer disagree.
 */
const TdsEstimator = () => {
    const [income, setIncome] = useState('');
    const [deductions, setDeductions] = useState('');
    const [open, setOpen] = useState(true);
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);

    const raw = parseFloat((income || '0').replace(/,/g, '')) || 0;
    const ded = parseFloat((deductions || '0').replace(/,/g, '')) || 0;

    useEffect(() => {
        if (raw <= 0) { setResult(null); setErr(null); return; }
        let alive = true;
        setBusy(true);
        const t = setTimeout(async () => {
            try {
                const [newR, oldR] = await Promise.all([
                    estimateTds('NEW_REGIME', raw),
                    // The savings box is the Old Regime's 80C total; the server applies the
                    // statutory ₹1.5L cap, so no capping is done here.
                    estimateTds('OLD_REGIME', raw, { section80c: ded }),
                ]);
                if (!alive) return;
                setResult({ newR, oldR });
                setErr(null);
            } catch (e) {
                if (!alive) return;
                setResult(null);
                setErr(errorMessage(e, 'Could not reach the payroll engine to calculate.'));
            } finally {
                if (alive) setBusy(false);
            }
        }, 400);   // debounce so typing a salary does not fire a request per keystroke
        return () => { alive = false; clearTimeout(t); };
    }, [raw, ded]);

    const num = (v) => Number(v ?? 0);
    const newR = result?.newR;
    const oldR = result?.oldR;
    const better = newR && oldR ? (num(newR.annualTax) <= num(oldR.annualTax) ? 'new' : 'old') : null;

    return (
        <div style={cardSx}>
            <TopRule from="var(--color-primary)" />

            <button
                onClick={() => setOpen(o => !o)}
                style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0 }}
                aria-expanded={open}
            >
                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    gap: 8, padding: '16px 22px 14px',
                    borderBottom: open ? `1px solid ${C.border}` : 'none',
                    background: 'var(--color-surface-page)',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            width: 28, height: 28, borderRadius: 8,
                            background: `color-mix(in srgb, ${C.blue} 12%, transparent)`,
                        }}>
                            <Calculator size={14} color={C.blue} />
                        </span>
                        <span style={{ ...LABEL, color: C.text, fontSize: '0.78rem', letterSpacing: '0.06em' }}>
                            TDS Estimator — both regimes side by side
                        </span>
                    </div>
                    {open ? <ChevronUp size={16} color={C.faint} /> : <ChevronDown size={16} color={C.faint} />}
                </div>
            </button>

            {open && (
                <div style={{ padding: '20px 22px' }}>
                    <p style={{ color: C.muted, fontSize: '0.83rem', margin: '0 0 18px', lineHeight: 1.55 }}>
                        Enter a yearly salary to see the tax under both regimes — computed by the payroll
                        engine itself, using the rates configured above, so this figure and the payslip
                        cannot disagree. If the employee saves or invests (PF, LIC, health insurance…),
                        add that yearly amount: it lowers the Old Regime's tax only, and often decides
                        which regime is cheaper.
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 22 }}>
                        <div>
                            <label style={{ ...LABEL, display: 'block', marginBottom: 5 }}>Annual Gross Income (₹)</label>
                            <input
                                type="number" placeholder="e.g. 1200000" value={income}
                                onChange={e => setIncome(e.target.value)}
                                style={{ ...inputSx, padding: '10px 14px', fontSize: '0.9rem' }}
                            />
                        </div>
                        <div>
                            <label style={{ ...LABEL, display: 'block', marginBottom: 5 }}>
                                Yearly Savings &amp; Investments (₹)
                                <span style={{ marginLeft: 5, fontSize: '0.66rem', color: C.faint, fontWeight: 500, textTransform: 'none' }}>optional</span>
                            </label>
                            <input
                                type="number" placeholder="PF, LIC, ELSS… e.g. 150000" value={deductions}
                                onChange={e => setDeductions(e.target.value)}
                                style={{ ...inputSx, padding: '10px 14px', fontSize: '0.9rem' }}
                            />
                            <span style={{ fontSize: '0.73rem', color: C.faint, marginTop: 4, display: 'block' }}>
                                Counted only under the Old Regime, capped at ₹1,50,000. The New Regime
                                ignores savings entirely.
                            </span>
                        </div>
                    </div>

                    {raw > 0 && busy && !result && (
                        <div style={{ padding: '14px 2px', fontSize: '0.85rem', color: C.muted }}>
                            Calculating with the payroll engine…
                        </div>
                    )}
                    {err && (
                        <div style={{
                            padding: '10px 14px', borderRadius: 10, fontSize: '0.83rem',
                            background: 'color-mix(in srgb, var(--color-danger) 8%, transparent)',
                            border: '1px solid color-mix(in srgb, var(--color-danger) 25%, transparent)',
                            color: C.text,
                        }}>
                            {err}
                        </div>
                    )}

                    {newR && oldR && (
                        <Motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                                <RegimeResult
                                    label="New Regime" best={better === 'new'} r={newR}
                                    rows={[['Std. Deduction', INR(num(newR.standardDeduction))],
                                           ['Taxable Income', INR(num(newR.annualTaxableIncome))]]}
                                />
                                <RegimeResult
                                    label="Old Regime" best={better === 'old'} r={oldR}
                                    rows={[['Std. Deduction', INR(num(oldR.standardDeduction))],
                                           ['Savings & Investments (80C)', INR(num(oldR.totalChapter6Deductions))],
                                           ['Taxable Income', INR(num(oldR.annualTaxableIncome))]]}
                                />
                            </div>

                            {num(newR.annualTax) !== num(oldR.annualTax) && (
                                <div style={{
                                    marginTop: 12, padding: '10px 16px', borderRadius: 10,
                                    background: 'color-mix(in srgb, var(--color-success) 8%, transparent)',
                                    border: '1px solid color-mix(in srgb, var(--color-success) 25%, transparent)',
                                    display: 'flex', alignItems: 'center', gap: 8,
                                    fontSize: '0.83rem', color: C.text,
                                }}>
                                    <TrendingUp size={15} color={C.green} style={{ flexShrink: 0 }} />
                                    <span>
                                        <strong>{better === 'new' ? 'New' : 'Old'} Regime</strong> saves{' '}
                                        <strong style={{ fontFamily: MONO }}>
                                            {INR(Math.abs(num(newR.annualTax) - num(oldR.annualTax)))}
                                        </strong>{' '}
                                        annually ({INR(Math.abs(num(newR.monthlyTds) - num(oldR.monthlyTds)))}/month).
                                    </span>
                                </div>
                            )}

                            <p style={{ fontSize: '0.72rem', color: C.faint, marginTop: 10, marginBottom: 0, lineHeight: 1.5 }}>
                                <Info size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                                Estimate only — HRA exemption and other employee-specific declarations
                                change the final TDS. Surcharge is not computed.
                            </p>
                        </Motion.div>
                    )}
                </div>
            )}
        </div>
    );
};

const RegimeResult = ({ label, best, r, rows }) => {
    const num = (v) => Number(v ?? 0);
    return (
        <div style={{
            border: best ? `2px solid ${C.green}` : `1px solid ${C.border}`,
            borderRadius: 14, padding: '16px 18px',
            background: best ? 'color-mix(in srgb, var(--color-success) 6%, transparent)' : C.bg,
        }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ ...LABEL, color: C.text }}>{label}</span>
                {best && (
                    <span style={{
                        fontSize: '0.68rem', fontWeight: 700, color: C.green,
                        background: 'color-mix(in srgb, var(--color-success) 14%, transparent)',
                        padding: '2px 8px', borderRadius: 99,
                    }}>
                        ✓ Lower Tax
                    </span>
                )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {rows.map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', color: C.textMid, gap: 10 }}>
                        <span>{k}</span>
                        <span style={{ fontFamily: MONO }}>{v}</span>
                    </div>
                ))}
                <div style={{ borderTop: `1px solid ${C.border}`, marginTop: 4, paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.92rem', gap: 10 }}>
                    <span style={{ color: C.text }}>Annual TDS (incl. cess)</span>
                    <span style={{ fontFamily: MONO, color: C.blue }}>{INR(num(r.annualTax))}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: C.muted }}>
                    <span>Monthly TDS</span>
                    <span style={{ fontFamily: MONO }}>{INR(num(r.monthlyTds))}</span>
                </div>
            </div>
        </div>
    );
};

export default TdsEstimator;
