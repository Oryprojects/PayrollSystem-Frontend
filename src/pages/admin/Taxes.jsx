import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { C, fonts } from '../../components/ui-kit';
import {
    Percent, Landmark, PiggyBank, MapPin, HeartPulse,
    ChevronRight, ArrowLeft, Lock, AlertTriangle, Calendar,
} from 'lucide-react';

import IncomeTaxDetail from './taxes/IncomeTaxDetail';
import ProfessionalTaxDetail from './taxes/ProfessionalTaxDetail';
import ProvidentFundDetail from './taxes/ProvidentFundDetail';
import EsiDetail from './taxes/EsiDetail';
import ChangeHistory from './taxes/ChangeHistory';
import { cardSx, LABEL, VALUE, INR } from './taxes/tokens';
import { getOverview, errorMessage } from './taxes/api';

/**
 * The Taxes hub — one home for every statutory rate, all editable.
 *
 * Governments change rates every year, and an admin has to be able to enter the new ones
 * without waiting for a deploy. This page replaces the old hardcoded read-only reference
 * table, whose figures were literals in the JSX and could silently fall out of step with
 * what the payroll engine actually applied.
 *
 * ── The organising rule ──────────────────────────────────────────────────────
 * A rate Parliament (or a state) sets belongs here. A choice Ory Folks makes — the
 * 40/20/11.25/6.25/22.5 salary split, whether ESI is switched on — belongs in Settings.
 * Settings links across to here rather than mirroring the rates, because a read-only copy
 * of a rate is exactly the duplication this feature exists to remove.
 *
 * ── Shape ────────────────────────────────────────────────────────────────────
 * Landing: four cards, each with its headline figure. Drill in for the full detail — rate
 * table first, then the rules that bind it, then reference material and history.
 */

const TAXES = [
    {
        key: 'income-tax',
        title: 'Income Tax',
        icon: Landmark,
        accent: 'var(--color-primary)',
        blurb: 'Slabs, standard deduction, §87A rebate and cess — for both regimes.',
    },
    {
        key: 'provident-fund',
        title: 'Provident Fund',
        icon: PiggyBank,
        accent: 'var(--color-success)',
        blurb: 'Retirement saving deducted from Basic, matched by the employer.',
    },
    {
        key: 'professional-tax',
        title: 'Professional Tax',
        icon: MapPin,
        accent: 'var(--color-brand-amber)',
        blurb: 'A flat monthly state levy, by salary band. Andhra Pradesh.',
    },
    {
        key: 'esi',
        title: 'ESI',
        icon: HeartPulse,
        accent: 'var(--color-danger)',
        blurb: 'State health insurance for lower-paid employees.',
    },
];

const Taxes = () => {
    const [params, setParams] = useSearchParams();
    const selected = params.get('tax');
    const yearParam = params.get('fy');

    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [historyKey, setHistoryKey] = useState(0);

    const financialYear = yearParam || overview?.financialYear || '';

    const load = useCallback(async (fy) => {
        setLoading(true);
        try {
            setOverview(await getOverview(fy));
            setError(null);
        } catch (e) {
            setError(errorMessage(e, 'Could not load tax configuration.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(yearParam || undefined); }, [load, yearParam]);

    // Selection and year live in the URL so a specific tax in a specific year is a link
    // someone can send — "the PT slabs we ran 2025-26 under" is a real question.
    const setSelected = (key) => {
        const next = new URLSearchParams(params);
        if (key) next.set('tax', key); else next.delete('tax');
        setParams(next, { replace: false });
    };

    const setYear = (fy) => {
        const next = new URLSearchParams(params);
        next.set('fy', fy);
        setParams(next, { replace: false });
    };

    const onChanged = () => {
        setHistoryKey(k => k + 1);
        load(yearParam || undefined);
    };

    const shell = (children) => (
        <div style={{
            position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem',
            minHeight: 'calc(100vh - 52px)', background: C.bg,
            fontFamily: "'Inter', sans-serif",
        }}>
            <div style={{ position: 'relative', maxWidth: 1060, margin: '0 auto' }}>{children}</div>
        </div>
    );

    if (loading && !overview) return shell(<LandingSkeleton />);
    if (error && !overview) return shell(<ErrorState message={error} onRetry={() => load(yearParam || undefined)} />);
    if (!overview) return shell(null);

    const locked = overview.locked === true;
    const current = TAXES.find(t => t.key === selected);

    // The first year in the list newer than the one selected — where new rates belong when
    // this year is closed. availableYears is sorted newest-first.
    const nextYear = (overview.availableYears || [])
        .filter(y => y > financialYear)
        .slice(-1)[0] || null;

    return shell(
        <>
            <Header
                selected={current}
                onBack={() => setSelected(null)}
                financialYear={financialYear}
                availableYears={overview.availableYears || []}
                onYear={setYear}
                locked={locked}
            />

            {/* One banner for the whole page. The detail views deliberately do not render
                their own — two copies of the same sentence stacked on top of each other is
                what the first build did. */}
            {locked && overview.lockReason && (
                <div style={{
                    display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 20,
                    background: 'color-mix(in srgb, var(--color-brand-amber) 10%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--color-brand-amber) 32%, transparent)',
                    borderRadius: 10, padding: '11px 16px',
                    fontSize: '0.83rem', color: C.text, lineHeight: 1.55,
                }}>
                    <Lock size={15} style={{ color: C.amberDeep, flexShrink: 0, marginTop: 2 }} />
                    <div>
                        <div>{overview.lockReason}</div>
                        {/* A quiet link, not a call to action. Rates on this year can still be
                            edited — saving just asks for confirmation first — so the next year
                            is an option to offer, not the only road out. */}
                        {nextYear && (
                            <button
                                onClick={() => setYear(nextYear)}
                                style={{
                                    marginTop: 7, padding: 0, border: 'none', background: 'none',
                                    cursor: 'pointer', color: C.blue,
                                    fontSize: '0.79rem', fontWeight: 700, textDecoration: 'underline',
                                }}
                            >
                                Switch to FY {nextYear} instead
                            </button>
                        )}
                    </div>
                </div>
            )}

            {!current ? (
                <>
                    <Landing overview={overview} onOpen={setSelected} />
                    <div style={{ marginTop: 18 }}>
                        <ChangeHistory refreshKey={historyKey} />
                    </div>
                </>
            ) : (
                <Motion.div
                    key={current.key}
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28 }}
                >
                    {/* Keyed by financial year for the same reason the editors inside are keyed
                        by regime: they hold unsaved drafts in local state, and changing the year
                        only refetches. Without the remount, a ladder edited for one year would
                        stay on screen under another year's heading and could be saved there. */}
                    {current.key === 'income-tax' && (
                        <IncomeTaxDetail key={financialYear} financialYear={financialYear} onChanged={onChanged} />
                    )}
                    {current.key === 'professional-tax' && (
                        <ProfessionalTaxDetail key={financialYear} financialYear={financialYear} onChanged={onChanged} />
                    )}
                    {current.key === 'provident-fund' && <ProvidentFundDetail pf={overview.providentFund} />}
                    {current.key === 'esi' && <EsiDetail esi={overview.esi} />}

                    <div style={{ marginTop: 18 }}>
                        <ChangeHistory refreshKey={historyKey} />
                    </div>
                </Motion.div>
            )}
        </>
    );
};

// ── Header ───────────────────────────────────────────────────────────────────

const Header = ({ selected, onBack, financialYear, availableYears, onYear, locked }) => (
    <Motion.div
        initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        style={{ marginBottom: 22 }}
    >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div>
                {selected ? (
                    <button
                        onClick={onBack}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                            padding: '5px 12px', borderRadius: 99, cursor: 'pointer',
                            background: C.blueL, color: C.blue, border: 'none',
                            fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                        }}
                    >
                        <ArrowLeft size={13} /> All taxes
                    </button>
                ) : (
                    <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 7,
                        padding: '5px 12px', borderRadius: 99,
                        background: C.blueL, color: C.blue,
                        fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                    }}>
                        <Percent size={13} /> Statutory rates
                    </span>
                )}

                <h1 style={{ ...VALUE, fontSize: '2rem', margin: '12px 0 4px' }}>
                    {selected ? selected.title : 'Taxes'}
                </h1>
                <p style={{ color: C.muted, fontSize: '0.9rem', margin: 0, maxWidth: '72ch', lineHeight: 1.55 }}>
                    {selected
                        ? selected.blurb
                        : 'Every statutory rate the payroll engine applies, editable here — because these change '
                          + 'with each Finance Act and should not need a deploy. Company policy, like the salary '
                          + 'split, stays in Settings.'}
                </p>
            </div>

            <YearPicker
                financialYear={financialYear}
                availableYears={availableYears}
                onYear={onYear}
                locked={locked}
            />
        </div>
    </Motion.div>
);

/**
 * The financial-year selector.
 *
 * Rates are keyed by year and a closed year keeps the ladder it was actually run under —
 * reissuing an old payslip must not restate it under this year's rates. So the year is a
 * first-class control, not a caption.
 */
const YearPicker = ({ financialYear, availableYears, onYear, locked }) => {
    const years = availableYears.length ? availableYears : [financialYear].filter(Boolean);
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 190 }}>
            <label style={{ ...LABEL, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Calendar size={12} /> Financial Year
            </label>
            <select
                value={financialYear}
                onChange={e => onYear(e.target.value)}
                style={{
                    padding: '9px 13px', borderRadius: 10,
                    border: `1.5px solid ${locked ? 'color-mix(in srgb, var(--color-brand-amber) 45%, transparent)' : C.border}`,
                    background: C.white, color: C.text,
                    fontSize: '0.88rem', fontWeight: 700, fontFamily: fonts.mono,
                    cursor: 'pointer', outline: 'none',
                }}
            >
                {years.map(y => <option key={y} value={y}>FY {y}</option>)}
            </select>
            <span style={{ fontSize: '0.7rem', color: locked ? C.amberDeep : C.faint, fontWeight: locked ? 700 : 500 }}>
                {locked ? 'Closed — payroll already paid' : 'Open for changes'}
            </span>
        </div>
    );
};

// ── Landing ──────────────────────────────────────────────────────────────────

const Landing = ({ overview, onOpen }) => {
    const headline = {
        'income-tax': () => {
            const cfg = overview.incomeTax?.newConfig;
            const top = overview.incomeTax?.topRatePercent;
            return {
                figure: top != null ? `0 – ${Number(top)}%` : '—',
                note: `${overview.incomeTax?.newSlabCount ?? 0} slabs · ${overview.defaultRegime === 'OLD' ? 'Old' : 'New'} Regime default`,
                sub: cfg ? `Standard deduction ${INR(cfg.standardDeduction)}` : null,
            };
        },
        'provident-fund': () => ({
            figure: `${overview.providentFund?.employeeRatePct ?? 12}%`,
            note: `of Basic, capped at ${INR(overview.providentFund?.monthlyCap ?? 1800)}/month`,
            sub: 'Employer matches the same',
        }),
        'professional-tax': () => {
            const slabs = overview.professionalTax?.slabs || [];
            const amounts = slabs.map(s => Number(s.monthlyPt)).filter(n => Number.isFinite(n));
            const max = amounts.length ? Math.max(...amounts) : 0;
            return {
                figure: amounts.length ? `₹0 – ₹${max}` : '—',
                note: `per month · ${overview.professionalTax?.state || 'Andhra Pradesh'}`,
                sub: `${slabs.length} salary bands`,
            };
        },
        esi: () => ({
            figure: overview.esi?.enabled ? `${overview.esi?.employeeRatePct ?? 0.75}%` : '₹0',
            note: overview.esi?.enabled ? 'of gross salary' : 'disabled by company policy',
            sub: overview.esi?.enabled ? null : 'Statutory rates preserved, deduction off',
            muted: !overview.esi?.enabled,
        }),
    };

    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(248px, 1fr))',
            gap: 16,
        }}>
            {TAXES.map((t, i) => {
                const h = headline[t.key]();
                return (
                    <Motion.button
                        key={t.key}
                        onClick={() => onOpen(t.key)}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05, duration: 0.32 }}
                        whileHover={{ y: -3 }}
                        style={{
                            ...cardSx, textAlign: 'left', cursor: 'pointer', padding: 0,
                            border: `1px solid ${C.border}`, font: 'inherit',
                            display: 'flex', flexDirection: 'column',
                        }}
                    >
                        <div style={{
                            position: 'absolute', top: 0, left: 0, right: 0, height: 3,
                            background: `linear-gradient(90deg, ${t.accent} 0%, var(--color-brand-amber) 100%)`,
                        }} />
                        <div style={{ padding: '20px 20px 16px', flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                                <span style={{
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                    width: 34, height: 34, borderRadius: 10,
                                    background: `color-mix(in srgb, ${t.accent} 12%, transparent)`,
                                }}>
                                    <t.icon size={17} color={t.accent} />
                                </span>
                                <ChevronRight size={16} color={C.faint} />
                            </div>

                            <div style={{ ...LABEL, marginBottom: 7 }}>{t.title}</div>

                            <div style={{
                                ...VALUE, fontSize: '1.6rem', lineHeight: 1.1, marginBottom: 6,
                                color: h.muted ? C.muted : C.text,
                            }}>
                                {h.figure}
                            </div>

                            <div style={{ fontSize: '0.79rem', color: C.textMid, lineHeight: 1.45 }}>
                                {h.note}
                            </div>
                            {h.sub && (
                                <div style={{ fontSize: '0.73rem', color: C.faint, marginTop: 4, lineHeight: 1.45 }}>
                                    {h.sub}
                                </div>
                            )}
                        </div>
                    </Motion.button>
                );
            })}
        </div>
    );
};

// ── States ───────────────────────────────────────────────────────────────────

const LandingSkeleton = () => (
    <>
        <div style={{ height: 88, marginBottom: 22, borderRadius: 12, background: 'var(--color-surface-page)' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(248px, 1fr))', gap: 16 }}>
            {[0, 1, 2, 3].map(i => (
                <div key={i} style={{ ...cardSx, height: 178, background: 'var(--color-surface-page)' }} />
            ))}
        </div>
    </>
);

const ErrorState = ({ message, onRetry }) => (
    <div style={{ ...cardSx, padding: 26, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <AlertTriangle size={19} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: 2 }} />
        <div>
            <div style={{ ...VALUE, fontSize: '1.05rem', marginBottom: 5 }}>Could not load taxes</div>
            <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: C.muted, lineHeight: 1.55, maxWidth: '58ch' }}>
                {message}
            </p>
            <button
                onClick={onRetry}
                style={{
                    padding: '8px 16px', borderRadius: 9, border: 'none', cursor: 'pointer',
                    background: C.blue, color: '#fff', fontSize: '0.82rem', fontWeight: 700,
                }}
            >
                Try again
            </button>
        </div>
    </div>
);

export default Taxes;
