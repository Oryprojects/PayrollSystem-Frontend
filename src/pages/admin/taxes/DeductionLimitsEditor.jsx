import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { C } from '../../../components/ui-kit';
import { ShieldCheck, Pencil, Check, X, Plus, Trash2, AlertTriangle, Infinity as InfinityIcon } from 'lucide-react';

import { cardSx, cellTh, cellTd, moneyTd, inputSx, MONO, INR } from './tokens';
import { SectionHeader, TopRule, MoneyInput } from './ui';
import { ConfirmPaidYear } from './SlabLadderEditor';
import { getDeductions, saveDeductions, errorMessage } from './api';

/**
 * Old-Regime deduction limits — editable, because the engine actually applies them.
 *
 * These were `Math.min(declared, 1_50_000)` and friends inside TaxCalculationService, plus a
 * second hardcoded copy in this page purely for display. Two hardcoded copies of a Finance
 * Act figure is the exact duplication the Taxes feature exists to remove: they could drift
 * apart, and neither could be corrected without a deploy.
 *
 * ── The distinction that has to survive editing ───────────────────────────────
 * A blank limit means UNCAPPED (80E education-loan interest has no ceiling). Zero means
 * nothing is deductible. Those are different facts and an input that renders both as an
 * empty-looking box would silently merge them, so blank is labelled "No limit" wherever it
 * appears.
 *
 * HRA is deliberately absent: it is not a cap but a formula (least of actual HRA, 50/40% of
 * basic, rent less 10% of basic), so there is no single number to edit. It is described
 * below the table instead of being faked as a row.
 */

const HRA_NOTE = 'Least of: actual HRA received, 50% of basic (metro) or 40% (non-metro), '
               + 'or rent paid less 10% of basic.';

const DeductionLimitsEditor = ({ financialYear, locked, lockReason, onChanged }) => {
    const [data, setData] = useState(null);
    const [rows, setRows] = useState([]);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [serverError, setServerError] = useState(null);
    const [confirming, setConfirming] = useState(false);

    const load = useCallback(async () => {
        try {
            setData(await getDeductions(financialYear));
        } catch (e) {
            setServerError(errorMessage(e, 'Could not load deduction limits.'));
        }
    }, [financialYear]);

    useEffect(() => { load(); }, [load]);

    if (!data) return <div style={{ ...cardSx, height: 220, background: 'var(--color-surface-page)' }} />;

    const stored = data.deductions || [];

    const startEdit = () => {
        setRows(stored.map(d => ({
            section: d.section || '',
            label: d.label || '',
            limitAmount: d.limitAmount === null || d.limitAmount === undefined ? '' : d.limitAmount,
            description: d.description || '',
        })));
        setServerError(null);
        setEditing(true);
    };

    const setCell = (i, key, value) =>
        setRows(prev => prev.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));

    const addRow = () =>
        setRows(prev => [...prev, { section: '', label: '', limitAmount: '', description: '' }]);

    const removeRow = (i) => setRows(prev => prev.filter((_, idx) => idx !== i));

    const attemptSave = () => {
        const seen = new Set();
        for (let i = 0; i < rows.length; i++) {
            const code = (rows[i].section || '').trim().toUpperCase();
            if (!code) { toast.error(`Row ${i + 1}: a section code is required (for example 80C).`); return; }
            if (seen.has(code)) {
                toast.error(`Section ${code} appears more than once — each section may only have one limit.`);
                return;
            }
            seen.add(code);
            if (!(rows[i].label || '').trim()) { toast.error(`Row ${i + 1} (${code}): a name is required.`); return; }
            const amt = rows[i].limitAmount;
            if (amt !== '' && Number(amt) < 0) {
                toast.error(`Row ${i + 1} (${code}): the limit cannot be negative. Leave it blank for no upper limit.`);
                return;
            }
        }
        if (locked) { setConfirming(true); return; }
        save(false);
    };

    const save = async (acknowledged) => {
        setConfirming(false);
        setSaving(true);
        setServerError(null);
        try {
            await saveDeductions(financialYear, rows.map(r => ({
                section: r.section.trim().toUpperCase(),
                label: r.label.trim(),
                // '' → null: no upper limit. Not 0, which would mean nothing is deductible.
                limitAmount: r.limitAmount === '' ? null : Number(r.limitAmount),
                description: r.description,
            })), acknowledged);
            toast.success('Deduction limits saved.');
            setEditing(false);
            await load();
            onChanged?.();
        } catch (e) {
            const message = errorMessage(e, 'Could not save the deduction limits.');
            setServerError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    const show = editing ? rows : stored.map(d => ({
        section: d.section,
        label: d.label,
        limitAmount: d.limitAmount === null || d.limitAmount === undefined ? '' : d.limitAmount,
        description: d.description,
    }));

    return (
        <div style={cardSx}>
            <TopRule from="var(--color-success)" to="var(--color-primary)" />
            <SectionHeader
                icon={ShieldCheck} title="Old-Regime Deduction Limits" accent={C.green}
                subtitle="The most an employee may claim under each section. Applied by the payroll engine to what they declare — these are Finance Act figures, so change them when the Act does."
                right={editing ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => { setEditing(false); setServerError(null); }} disabled={saving} style={btn(false)}>
                            <X size={13} /> Cancel
                        </button>
                        <button onClick={attemptSave} disabled={saving} style={btn(true, saving)}>
                            <Check size={13} /> {saving ? 'Saving…' : 'Save limits'}
                        </button>
                    </div>
                ) : (
                    <button onClick={startEdit} style={btn(false)}>
                        <Pencil size={13} /> Edit
                    </button>
                )}
            />

            {confirming && (
                <ConfirmPaidYear
                    reason={lockReason}
                    subject="these deduction limits"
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
                    <span><strong>Not saved — your stored limits are unchanged.</strong> {serverError}</span>
                </div>
            )}

            <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 620, borderCollapse: 'collapse' }}>
                    <thead>
                        <tr>
                            <th style={{ ...cellTh, width: 110 }}>Section</th>
                            <th style={cellTh}>What it covers</th>
                            <th style={{ ...cellTh, width: 175 }}>Maximum claimable</th>
                            {editing && <th style={{ ...cellTh, width: 52 }} />}
                        </tr>
                    </thead>
                    <tbody>
                        {show.map((d, i) => (
                            <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-surface-page)' }}>
                                <td style={{ ...cellTd, verticalAlign: 'top' }}>
                                    {editing ? (
                                        <input
                                            value={d.section}
                                            onChange={e => setCell(i, 'section', e.target.value)}
                                            placeholder="80C"
                                            aria-label={`Row ${i + 1} section`}
                                            style={{ ...inputSx, textTransform: 'uppercase' }}
                                        />
                                    ) : (
                                        <span style={{ fontWeight: 700, color: C.blue, fontFamily: MONO, fontSize: '0.82rem' }}>
                                            {d.section}
                                        </span>
                                    )}
                                </td>
                                <td style={{ ...cellTd, verticalAlign: 'top' }}>
                                    {editing ? (
                                        <>
                                            <input
                                                value={d.label}
                                                onChange={e => setCell(i, 'label', e.target.value)}
                                                placeholder="Investments & savings"
                                                aria-label={`Row ${i + 1} name`}
                                                style={{ ...inputSx, fontFamily: 'inherit' }}
                                            />
                                            <input
                                                value={d.description || ''}
                                                onChange={e => setCell(i, 'description', e.target.value)}
                                                placeholder="What qualifies — shown to employees"
                                                aria-label={`Row ${i + 1} description`}
                                                style={{ ...inputSx, fontFamily: 'inherit', marginTop: 6, fontSize: '0.79rem' }}
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <div style={{ fontWeight: 600 }}>{d.label}</div>
                                            {d.description && (
                                                <div style={{ fontSize: '0.79rem', color: C.muted, marginTop: 2, lineHeight: 1.45 }}>
                                                    {d.description}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </td>
                                <td style={{ ...moneyTd, verticalAlign: 'top' }}>
                                    {editing ? (
                                        <MoneyInput
                                            value={d.limitAmount}
                                            placeholder="No limit"
                                            onChange={e => setCell(i, 'limitAmount', e.target.value)}
                                            ariaLabel={`Row ${i + 1} limit`}
                                        />
                                    ) : d.limitAmount === '' ? (
                                        <span style={{
                                            display: 'inline-flex', alignItems: 'center', gap: 5,
                                            color: C.green, fontWeight: 700,
                                        }}>
                                            <InfinityIcon size={14} /> No limit
                                        </span>
                                    ) : (
                                        <strong>{INR(d.limitAmount)}</strong>
                                    )}
                                </td>
                                {editing && (
                                    <td style={{ ...cellTd, textAlign: 'center', verticalAlign: 'top' }}>
                                        <button
                                            onClick={() => removeRow(i)}
                                            title="Remove this deduction"
                                            aria-label={`Remove row ${i + 1}`}
                                            style={{
                                                background: 'none', border: 'none', cursor: 'pointer',
                                                color: C.red, padding: 4, display: 'inline-flex', marginTop: 4,
                                            }}
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </td>
                                )}
                            </tr>
                        ))}
                        {!show.length && (
                            <tr>
                                <td colSpan={editing ? 4 : 3} style={{ ...cellTd, color: C.muted, textAlign: 'center', padding: '22px 14px' }}>
                                    No deduction limits configured for this year.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {editing && (
                <div style={{ padding: '12px 22px 6px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <button onClick={addRow} style={btn(false)}>
                        <Plus size={13} /> Add deduction
                    </button>
                    <span style={{ fontSize: '0.75rem', color: C.faint, lineHeight: 1.5, maxWidth: '58ch' }}>
                        Leave the maximum blank for a section with no upper limit. Blank and zero are
                        not the same — zero means nothing can be claimed under that section.
                    </span>
                </div>
            )}

            <div style={{
                margin: '14px 22px 18px', padding: '11px 15px', borderRadius: 10,
                background: 'var(--color-surface-page)', border: `1px solid ${C.border}`,
                fontSize: '0.8rem', color: C.muted, lineHeight: 1.55,
            }}>
                <strong style={{ color: C.text }}>HRA is not listed here</strong> because it is not a
                fixed cap but a formula: {HRA_NOTE} There is no single number to edit, so it stays in
                the engine rather than pretending to be a limit.
            </div>
        </div>
    );
};

const btn = (primary, disabled = false) => ({
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '6px 12px', borderRadius: 8, cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: '0.76rem', fontWeight: 700, opacity: disabled ? 0.55 : 1,
    border: primary ? 'none' : `1px solid ${C.border}`,
    background: primary ? C.blue : C.white,
    color: primary ? '#fff' : C.textMid,
});

export default DeductionLimitsEditor;
