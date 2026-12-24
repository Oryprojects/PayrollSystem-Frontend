import React, { useState, useEffect, useCallback } from 'react';
import { motion as Motion } from 'framer-motion';
import { toast } from 'sonner';
import { C } from '../../../components/ui-kit';
import {
    SlidersHorizontal, ShieldCheck, TrendingUp, Check, Pencil, X, AlertTriangle,
} from 'lucide-react';

import SlabLadderEditor, { ConfirmPaidYear } from './SlabLadderEditor';
import DeductionLimitsEditor from './DeductionLimitsEditor';
import TdsEstimator from './TdsEstimator';
import { LABEL, cardSx, cellTh, cellTd, moneyTd, inputSx, MONO, INR } from './tokens';
import { SectionHeader, TopRule, InheritedBanner, Hint } from './ui';
import { formatDateTime } from '../../../utils/dateTime';
import {
    getIncomeTax, saveIncomeTaxSlabs, saveIncomeTaxConfig, setDefaultRegime, errorMessage,
} from './api';

const REGIMES = [
    { key: 'NEW', label: 'New Regime' },
    { key: 'OLD', label: 'Old Regime' },
];

/**
 * Surcharge is reference material, not configuration.
 *
 * The payroll engine does not compute surcharge at all, and the top salary at Ory Folks is
 * about ₹11.4L against a ₹50L threshold. Showing it as an editable rate would imply it is
 * being applied; showing it with no caveat at all would be worse. It stays here, static
 * and explicitly labelled "not applied", until the engine implements it.
 */
const SURCHARGE_SLABS = [
    { income: '₹50L – ₹1Cr', rate: '10%' },
    { income: '₹1Cr – ₹2Cr', rate: '15%' },
    { income: '₹2Cr – ₹5Cr', rate: '25% (old) / 15% (new)' },
    { income: 'Above ₹5Cr',  rate: '37% (old) / 15% (new)' },
];


const GLOSSARY = [
    ['Slab', 'An income band. Yearly income is cut into bands and each band is taxed at its own rate — only the money inside a band pays that band\'s rate, never the whole salary.'],
    ['Regime', 'The rule-set used to tax someone. New: lower rates, no deductions. Old: higher rates, but declared investments reduce taxable income.'],
    ['Standard Deduction', 'A fixed amount everyone subtracts from salary before tax. No proof needed.'],
    ['Rebate (Section 87A)', 'A discount on the final tax bill for lower incomes. It is why modest salaries pay zero tax despite falling in a taxed band.'],
    ['Rebate basis', 'Whether the rebate ceiling is measured against taxable income (after deductions) or gross. The two give materially different answers, so it is stored explicitly rather than assumed.'],
    ['Marginal relief', 'Caps the tax just above the rebate ceiling so that earning one rupee more cannot cost far more than one rupee in tax.'],
    ['Cess', 'A "Health & Education" add-on charged on top of whatever tax remains after the rebate. Both regimes pay it.'],
    ['Surcharge', 'An extra charge only for very high incomes. Displayed here for reference — not computed by payroll.'],
    ['TDS', 'Tax Deducted at Source — the yearly tax estimate divided by 12 and taken from each month\'s salary.'],
];

const IncomeTaxDetail = ({ financialYear, onChanged }) => {
    const [regime, setRegime] = useState('NEW');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    // Which editors currently hold an unsaved draft, so switching regime can warn instead of
    // silently throwing typed work away.
    const [dirty, setDirty] = useState({});
    const [pendingRegime, setPendingRegime] = useState(null);

    // One stable callback per editor. `markDirty('slabs')` built a fresh closure on every
    // render, which is what made the child's effect loop; these keep the same identity for
    // the life of the component, so the child sees a dependency that never churns.
    const markSlabsDirty = useCallback(
        (v) => setDirty(d => (d.slabs === v ? d : { ...d, slabs: v })), []);
    const markRulesDirty = useCallback(
        (v) => setDirty(d => (d.rules === v ? d : { ...d, rules: v })), []);

    const hasDraft = Object.values(dirty).some(Boolean);

    /**
     * Switching regime with a draft open used to carry that draft across.
     *
     * The editors keep their rows in local state, and changing regime only refetched — it did
     * not remount them — so the New Regime's edited ladder stayed on screen under the Old
     * Regime's heading, and saving would have written one regime's rates into the other. The
     * `key={regime}` on each editor below is the fix that makes that impossible; this
     * confirmation exists so the discard is not silent.
     */
    const requestRegime = (next) => {
        if (next === regime) return;
        if (hasDraft) { setPendingRegime(next); return; }
        setRegime(next);
    };

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setData(await getIncomeTax(regime, financialYear));
            setError(null);
        } catch (e) {
            setError(errorMessage(e, 'Could not load income tax configuration.'));
        } finally {
            setLoading(false);
        }
    }, [regime, financialYear]);

    useEffect(() => { load(); }, [load]);

    if (loading && !data) return <Skeleton />;
    if (error && !data) return <ErrorCard message={error} onRetry={load} />;
    if (!data) return null;

    const locked = data.locked === true;
    const slabs = (data.slabs || []).map(s => ({
        min: Number(s.minIncome),
        max: s.maxIncome === null || s.maxIncome === undefined ? null : Number(s.maxIncome),
        rate: Number(s.ratePercent),
    }));

    const saveSlabs = async (rows, ack) => {
        await saveIncomeTaxSlabs(regime, financialYear, rows.map(r => ({
            minIncome: r.min,
            maxIncome: r.max,        // null = open-ended top band
            ratePercent: r.rate,
        })), ack);
        await load();
        onChanged?.();
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* No lock banner here — the hub renders one for the whole page. */}
            {data.inherited && (
                <InheritedBanner selectedYear={data.financialYear} effectiveYear={data.effectiveYear} />
            )}

            {/* Regime switch + which regime new employees get by default */}
            {pendingRegime && (
                <DiscardDraftDialog
                    from={regime === 'NEW' ? 'New' : 'Old'}
                    to={pendingRegime === 'NEW' ? 'New' : 'Old'}
                    onCancel={() => setPendingRegime(null)}
                    onDiscard={() => { setRegime(pendingRegime); setPendingRegime(null); }}
                />
            )}

            <RegimeBar
                regime={regime} setRegime={requestRegime}
                defaultRegime={data.defaultRegime}
                locked={locked} lockReason={data.lockReason}
                financialYear={financialYear}
                onChanged={async () => { await load(); onChanged?.(); }}
            />

            {/* 1 — The rate table, first.
                   The key is load-bearing, not cosmetic: it forces a remount when the regime
                   changes, so an open draft cannot survive the switch and be saved against the
                   wrong regime.

                   It MUST be namespaced. This and the rules editor below are siblings, and
                   keying both with a bare `regime` gave two children the same key — React
                   then duplicated and omitted them at will, which is what put two identical
                   slab tables on screen and left Edit and the regime switch dead, because the
                   clicks were landing on a phantom copy. */}
            <SlabLadderEditor
                key={`slabs-${regime}`}
                onEditingChange={markSlabsDirty}
                title={`Tax Slabs — ${regime === 'NEW' ? 'New' : 'Old'} Regime, FY ${data.effectiveYear}`}
                subtitle="How each band of yearly income is taxed. Only the money inside a band pays that band's rate — a raise never re-taxes the whole salary at the higher rate."
                accent={regime === 'NEW' ? 'var(--color-primary)' : 'var(--color-brand-amber)'}
                slabs={slabs}
                rateLabel="Tax Rate"
                rateSuffix="%"
                rateMax={100}
                locked={locked}
                lockReason={data.lockReason}
                onSave={saveSlabs}
                /* While editing, the input already shows the number — the bar alone is what
                   adds something, namely the shape of the ladder you are changing. */
                renderRate={(s, editing) => <SlabBar rateNum={Number(s.rate)} hideNumber={editing} />}
            />

            {/* 2 — The rules that bind the table. Same remount-on-regime rule as the ladder:
                   it holds a draft in local state and had the identical defect. */}
            <RulesEditor
                key={`rules-${regime}`}
                onEditingChange={markRulesDirty}
                regime={regime}
                config={data.config}
                financialYear={financialYear}
                locked={locked} lockReason={data.lockReason}
                onSaved={async () => { await load(); onChanged?.(); }}
            />

            {/* 3 — The estimator, asking the engine. */}
            <TdsEstimator />

            {/* 4 — The other rates the engine applies. These were hardcoded twice, in the
                   engine and again here for display, until the limits became config. */}
            <DeductionLimitsEditor
                financialYear={financialYear}
                locked={locked}
                lockReason={data.lockReason}
                onChanged={onChanged}
            />

            {/* 5 — Genuine reference material: displayed, but not computed by payroll. */}
            <SurchargeCard />

            <GlossaryCard />
        </div>
    );
};

// ── Regime switch ────────────────────────────────────────────────────────────

const RegimeBar = ({ regime, setRegime, defaultRegime, locked, lockReason, financialYear, onChanged }) => {
    const [busy, setBusy] = useState(false);
    const [confirming, setConfirming] = useState(false);

    const makeDefault = async (acknowledged) => {
        setConfirming(false);
        setBusy(true);
        try {
            const res = await setDefaultRegime(regime, financialYear, acknowledged);
            toast.success(res?.message || `${regime} is now the default regime.`);
            await onChanged();
        } catch (e) {
            toast.error(errorMessage(e, 'Could not change the default regime.'));
        } finally {
            setBusy(false);
        }
    };

    const isDefault = defaultRegime === regime;

    return (
        <div style={{ ...cardSx, padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6 }}>
                {REGIMES.map(r => (
                    <button
                        key={r.key}
                        onClick={() => setRegime(r.key)}
                        style={{
                            padding: '7px 16px', borderRadius: 9, cursor: 'pointer',
                            fontSize: '0.82rem', fontWeight: 700,
                            border: `1px solid ${regime === r.key ? C.blue : C.border}`,
                            background: regime === r.key ? `color-mix(in srgb, ${C.blue} 10%, transparent)` : C.white,
                            color: regime === r.key ? C.blue : C.textMid,
                        }}
                    >
                        {r.label}
                        {defaultRegime === r.key && (
                            <span style={{ marginLeft: 7, fontSize: '0.66rem', fontWeight: 800, color: C.green }}>
                                DEFAULT
                            </span>
                        )}
                    </button>
                ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', color: C.faint, maxWidth: '46ch', lineHeight: 1.5 }}>
                    The default applies to employees who have not declared a choice. Changing it
                    does not move anyone who already declared.
                </span>
                {confirming && (
                    <ConfirmPaidYear
                        reason={lockReason}
                        subject="this default-regime change"
                        onCancel={() => setConfirming(false)}
                        onConfirm={() => makeDefault(true)}
                    />
                )}
                {!isDefault && (
                    <button
                        onClick={() => (locked ? setConfirming(true) : makeDefault(false))}
                        disabled={busy}
                        style={{
                            padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                            background: C.blue, color: '#fff', fontSize: '0.76rem', fontWeight: 700,
                            opacity: busy ? 0.6 : 1, whiteSpace: 'nowrap',
                        }}
                    >
                        {busy ? 'Setting…' : `Make ${regime === 'NEW' ? 'New' : 'Old'} the default`}
                    </button>
                )}
            </div>
        </div>
    );
};

// ── The scalars that sit outside the ladder ──────────────────────────────────

const RULE_FIELDS = [
    {
        key: 'standardDeduction', label: 'Standard Deduction', money: true,
        hint: 'Subtracted from salary before any slab applies. No proof required from the employee.',
    },
    {
        key: 'rebateMax', label: '§87A Rebate — maximum', money: true,
        hint: 'The largest discount applied to the computed tax before cess.',
    },
    {
        key: 'rebateCeiling', label: '§87A Rebate — income ceiling', money: true,
        hint: 'The rebate applies at or below this income. Above it, none is given.',
    },
    {
        key: 'cessPercent', label: 'Health & Education Cess', suffix: '%',
        hint: 'Charged on the tax remaining after the rebate.',
    },
];

/**
 * These four are Finance Act figures — a genuine 0 is never a valid entry (cess is always
 * charged, a rebate always has a real ceiling, standard deduction is always a fixed nonzero
 * amount). The `₹0` Standard Deduction that showed up on screen before this was a data-entry
 * slip, not a legitimate value, so it is rejected here rather than saved and trusted.
 */
const validateRuleFields = (draft) => {
    const errors = {};
    RULE_FIELDS.forEach(f => {
        const raw = draft[f.key];
        const n = Number(raw);
        if (raw === '' || raw === null || raw === undefined || Number.isNaN(n) || n <= 0) {
            errors[f.key] = 'Must be greater than 0.';
        }
    });
    return errors;
};

const RulesEditor = ({ regime, config, financialYear, locked, lockReason, onSaved, onEditingChange }) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState({});
    const [saving, setSaving] = useState(false);
    const [serverError, setServerError] = useState(null);
    const [confirming, setConfirming] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    // Ref, not a dependency — see the note in SlabLadderEditor: an inline callback from the
    // parent changes identity every render and turns this effect into an infinite loop.
    const notifyEditing = React.useRef(onEditingChange);
    notifyEditing.current = onEditingChange;
    useEffect(() => {
        notifyEditing.current?.(editing);
        return () => notifyEditing.current?.(false);
    }, [editing]);

    const startEdit = () => {
        setDraft({
            standardDeduction: config?.standardDeduction ?? 0,
            rebateMax: config?.rebateMax ?? 0,
            rebateCeiling: config?.rebateCeiling ?? 0,
            cessPercent: config?.cessPercent ?? 4,
            rebateBasis: config?.rebateBasis ?? 'TAXABLE',
            marginalRelief: !!config?.marginalRelief,
        });
        setServerError(null);
        setFieldErrors({});
        setEditing(true);
    };

    const attemptSave = () => {
        const errors = validateRuleFields(draft);
        if (Object.keys(errors).length) {
            setFieldErrors(errors);
            toast.error('Fix the highlighted fields before saving.');
            return;
        }
        setFieldErrors({});
        if (locked) { setConfirming(true); return; }
        save(false);
    };

    const save = async (acknowledged) => {
        setConfirming(false);
        setSaving(true);
        setServerError(null);
        try {
            await saveIncomeTaxConfig(regime, financialYear, {
                standardDeduction: Number(draft.standardDeduction),
                rebateMax: Number(draft.rebateMax),
                rebateCeiling: Number(draft.rebateCeiling),
                cessPercent: Number(draft.cessPercent),
                rebateBasis: draft.rebateBasis,
                marginalRelief: !!draft.marginalRelief,
            }, acknowledged);
            toast.success('Tax rules saved.');
            setEditing(false);
            await onSaved();
        } catch (e) {
            // Same contract as the ladder: nothing was written, so the draft stays put.
            const message = errorMessage(e, 'Could not save the tax rules.');
            setServerError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    if (!config && !editing) {
        return (
            <div style={cardSx}>
                <TopRule from="var(--color-primary)" />
                <SectionHeader icon={SlidersHorizontal} title="Rules that bind the table"
                    subtitle="No configuration is stored for this regime and year yet." />
                <div style={{ padding: '18px 22px', fontSize: '0.85rem', color: C.muted }}>
                    Nothing configured. Use Edit to enter the standard deduction, rebate, and
                    cess for this year.
                    <div style={{ marginTop: 12 }}>
                        <button onClick={startEdit} style={smallBtn(true)}>
                            <Pencil size={13} /> Enter rules
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const show = editing ? draft : {
        standardDeduction: config?.standardDeduction,
        rebateMax: config?.rebateMax,
        rebateCeiling: config?.rebateCeiling,
        cessPercent: config?.cessPercent,
        rebateBasis: config?.rebateBasis,
        marginalRelief: config?.marginalRelief,
    };

    return (
        <div style={cardSx}>
            <TopRule from="var(--color-primary)" />
            <SectionHeader
                icon={SlidersHorizontal}
                title={`Rules that bind the table — ${regime === 'NEW' ? 'New' : 'Old'} Regime`}
                subtitle="Applied before and after the slab maths: what is subtracted first, what is discounted at the end, and what is added on top. These are Finance Act figures — change them when the Act does."
                right={editing ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => { setEditing(false); setServerError(null); }} disabled={saving} style={smallBtn(false)}>
                            <X size={13} /> Cancel
                        </button>
                        <button onClick={attemptSave} disabled={saving} style={smallBtn(true)}>
                            <Check size={13} /> {saving ? 'Saving…' : 'Save rules'}
                        </button>
                    </div>
                ) : (
                    <button onClick={startEdit} style={smallBtn(false)}>
                        <Pencil size={13} /> Edit
                    </button>
                )}
            />

            {confirming && (
                <ConfirmPaidYear
                    reason={lockReason}
                    subject="these tax rules"
                    onCancel={() => setConfirming(false)}
                    onConfirm={() => save(true)}
                />
            )}

            {serverError && (
                <div style={{
                    margin: '14px 22px 0', padding: '10px 14px', borderRadius: 10,
                    display: 'flex', gap: 9, alignItems: 'flex-start',
                    fontSize: '0.82rem', lineHeight: 1.55, color: C.text,
                    background: 'color-mix(in srgb, var(--color-danger) 9%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--color-danger) 30%, transparent)',
                }}>
                    <AlertTriangle size={14} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: 2 }} />
                    <span><strong>Not saved — your stored rules are unchanged.</strong> {serverError}</span>
                </div>
            )}

            <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px 20px' }}>
                {RULE_FIELDS.map(f => (
                    <div key={f.key}>
                        <label style={{ ...LABEL, display: 'block', marginBottom: 5 }}>{f.label}</label>
                        {editing ? (
                            <>
                                <input
                                    type="number" step="0.01" min="0.01"
                                    value={show[f.key] ?? ''}
                                    onChange={e => {
                                        const value = e.target.value;
                                        setDraft(d => ({ ...d, [f.key]: value }));
                                        setFieldErrors(errs => {
                                            if (!errs[f.key]) return errs;
                                            const { [f.key]: _drop, ...rest } = errs;
                                            return rest;
                                        });
                                    }}
                                    style={fieldErrors[f.key]
                                        ? { ...inputSx, borderColor: 'var(--color-danger)' }
                                        : inputSx}
                                />
                                {fieldErrors[f.key] && (
                                    <p style={{ fontSize: '0.75rem', color: 'var(--color-danger)', margin: '5px 0 0' }}>
                                        {fieldErrors[f.key]}
                                    </p>
                                )}
                            </>
                        ) : (
                            <div style={{ ...moneyTd, border: 'none', padding: '4px 0', fontSize: '1.05rem', fontWeight: 700 }}>
                                {f.money ? INR(show[f.key]) : `${Number(show[f.key] ?? 0)}${f.suffix || ''}`}
                            </div>
                        )}
                        <Hint>{f.hint}</Hint>
                    </div>
                ))}

                {/* Rebate basis — a column rather than an assumption, deliberately. */}
                <div>
                    <label style={{ ...LABEL, display: 'block', marginBottom: 5 }}>§87A Rebate measured against</label>
                    {editing ? (
                        <select
                            value={show.rebateBasis ?? 'TAXABLE'}
                            onChange={e => setDraft(d => ({ ...d, rebateBasis: e.target.value }))}
                            style={{ ...inputSx, fontFamily: 'inherit' }}
                        >
                            <option value="TAXABLE">Taxable income (after deductions)</option>
                            <option value="GROSS">Gross income</option>
                        </select>
                    ) : (
                        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: C.text, padding: '4px 0' }}>
                            {show.rebateBasis === 'GROSS' ? 'Gross income' : 'Taxable income'}
                        </div>
                    )}
                    <Hint>
                        Stored explicitly because it is not obvious and the answer matters: measuring
                        the ceiling against gross rather than taxable income moved the tax on the same
                        salary by tens of thousands of rupees.
                    </Hint>
                </div>

                <div>
                    <label style={{ ...LABEL, display: 'block', marginBottom: 5 }}>Marginal relief</label>
                    {editing ? (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', color: C.text, cursor: 'pointer', padding: '8px 0' }}>
                            <input
                                type="checkbox"
                                checked={!!show.marginalRelief}
                                onChange={e => setDraft(d => ({ ...d, marginalRelief: e.target.checked }))}
                                style={{ width: 16, height: 16, cursor: 'pointer' }}
                            />
                            Apply marginal relief above the rebate ceiling
                        </label>
                    ) : (
                        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: show.marginalRelief ? C.green : C.muted, padding: '4px 0' }}>
                            {show.marginalRelief ? 'Applied' : 'Not applied'}
                        </div>
                    )}
                    <Hint>
                        Caps the tax just above the ceiling so one extra rupee of income cannot cost
                        many rupees of tax.
                    </Hint>
                </div>
            </div>

            {config?.updatedBy && !editing && (
                <div style={{ padding: '0 22px 16px', fontSize: '0.73rem', color: C.faint }}>
                    Last changed by {config.updatedBy}
                    {config.updatedAt ? ` on ${formatDateTime(config.updatedAt)}` : ''}.
                </div>
            )}
        </div>
    );
};

/**
 * Shown when switching regime would throw away an open draft.
 *
 * The switch itself is safe either way — each editor is keyed by regime and remounts, so a
 * draft can never be saved against the wrong regime. This dialog is about the other half of
 * the problem: losing what someone typed without telling them.
 */
const DiscardDraftDialog = ({ from, to, onCancel, onDiscard }) => (
    <div
        role="dialog" aria-modal="true" aria-label="Discard unsaved changes"
        onClick={onCancel}
        style={{
            position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}
    >
        <div
            onClick={e => e.stopPropagation()}
            style={{
                background: C.white, borderRadius: 16, maxWidth: 460, width: '100%',
                boxShadow: '0 24px 60px -20px rgba(11,27,51,0.45)', overflow: 'hidden',
            }}
        >
            <div style={{ padding: '20px 22px 14px', display: 'flex', gap: 11, alignItems: 'flex-start' }}>
                <AlertTriangle size={18} style={{ color: 'var(--color-brand-amber)', flexShrink: 0, marginTop: 2 }} />
                <div>
                    <div style={{ fontWeight: 800, fontSize: '0.98rem', color: C.text, marginBottom: 5 }}>
                        Discard your unsaved changes?
                    </div>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: C.muted, lineHeight: 1.55 }}>
                        You have edits to the <strong>{from} Regime</strong> that have not been saved.
                        Switching to the {to} Regime will discard them — each regime has its own rates,
                        so a draft cannot move across.
                    </p>
                </div>
            </div>
            <div style={{
                padding: '13px 22px', display: 'flex', justifyContent: 'flex-end', gap: 9,
                borderTop: `1px solid ${C.border}`, background: 'var(--color-surface-page)',
            }}>
                <button onClick={onCancel} style={smallBtn(false)}>Keep editing</button>
                <button
                    onClick={onDiscard}
                    style={{ ...smallBtn(true), background: 'var(--color-danger)' }}
                >
                    Discard and switch
                </button>
            </div>
        </div>
    </div>
);

// ── Reference cards ──────────────────────────────────────────────────────────

const SlabBar = ({ rateNum, hideNumber = false }) => {
    const safe = Number.isFinite(rateNum) ? rateNum : 0;
    const pct = Math.max(0, Math.min(100, (safe / 30) * 100));
    const color = safe === 0 ? C.green : safe <= 10 ? C.blue : safe <= 20 ? C.amber : C.red;
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!hideNumber && (
                <span style={{ fontFamily: MONO, fontWeight: 700, minWidth: 42, color }}>{safe}%</span>
            )}
            <div style={{ flex: 1, height: 6, borderRadius: 99, background: C.border, minWidth: 48 }}>
                <div style={{ height: '100%', width: `${pct}%`, borderRadius: 99, background: color, transition: 'width 0.3s' }} />
            </div>
        </div>
    );
};

const SurchargeCard = () => (
    <div style={cardSx}>
        <TopRule from="var(--color-danger)" />
        <SectionHeader icon={TrendingUp} title="Surcharge on Income Tax" accent={C.red}
            subtitle="An extra charge on the tax bill itself, only when yearly income crosses ₹50 lakh." />
        <div style={{
            margin: '0 22px 14px', padding: '9px 14px', borderRadius: 10,
            fontSize: '0.79rem', lineHeight: 1.5, color: C.text,
            background: 'color-mix(in srgb, var(--color-brand-amber) 12%, transparent)',
            border: '1px solid color-mix(in srgb, var(--color-brand-amber) 32%, transparent)',
        }}>
            <strong>Reference only — not applied.</strong> Payroll does not compute surcharge, so it
            is not deducted on any payslip and these rates are not editable. No Ory Folks salary is
            near the ₹50 lakh threshold; if that changes, it must be implemented in the engine before
            it can be relied on.
        </div>
        <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={cellTh}>Income Range</th><th style={cellTh}>Surcharge Rate</th></tr></thead>
                <tbody>
                    {SURCHARGE_SLABS.map((s, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-surface-page)' }}>
                            <td style={cellTd}>{s.income}</td>
                            <td style={{ ...moneyTd, fontWeight: 700, color: C.red }}>{s.rate}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    </div>
);

const GlossaryCard = () => (
    <div style={cardSx}>
        <TopRule from="var(--color-success)" to="var(--color-primary)" />
        <SectionHeader icon={ShieldCheck} title="Tax Terms — Quick Reference" accent={C.green}
            subtitle="Definitions of the terms used on this page and on payslips." />
        <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '10px 20px' }}>
            {GLOSSARY.map(([term, meaning]) => (
                <div key={term} style={{ fontSize: '0.82rem', lineHeight: 1.55, color: C.muted }}>
                    <strong style={{ color: C.text }}>{term}</strong> — {meaning}
                </div>
            ))}
        </div>
    </div>
);

// ── States ───────────────────────────────────────────────────────────────────

const Skeleton = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {[180, 260, 200].map((h, i) => (
            <div key={i} style={{ ...cardSx, height: h, background: 'var(--color-surface-page)' }} />
        ))}
    </div>
);

const ErrorCard = ({ message, onRetry }) => (
    <div style={{ ...cardSx, padding: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <AlertTriangle size={17} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: 2 }} />
            <div>
                <div style={{ fontWeight: 700, color: C.text, marginBottom: 4 }}>Could not load</div>
                <div style={{ fontSize: '0.85rem', color: C.muted, marginBottom: 12 }}>{message}</div>
                <button onClick={onRetry} style={smallBtn(true)}>Try again</button>
            </div>
        </div>
    </div>
);

const smallBtn = (primary) => ({
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
    fontSize: '0.76rem', fontWeight: 700,
    border: primary ? 'none' : `1px solid ${C.border}`,
    background: primary ? C.blue : C.white,
    color: primary ? '#fff' : C.textMid,
});

export default IncomeTaxDetail;
