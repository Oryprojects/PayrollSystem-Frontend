import React, { useState, useMemo } from 'react';
import { toast } from 'sonner';
import { C } from '../../../components/ui-kit';
import {
    Layers, Plus, Trash2, Pencil, Check, X, AlertTriangle,
} from 'lucide-react';
import { cardSx, cellTh, cellTd, moneyTd, inputSx, MONO, INR } from './tokens';
import { SectionHeader, TopRule, MoneyInput } from './ui';
import { validateLadder, toNumber as num } from './validateLadder';
import { errorMessage } from './api';

/**
 * The editable slab ladder, shared by income tax and professional tax.
 *
 * ── Why one component for both ────────────────────────────────────────────────
 * The two ladders are the same object: contiguous bands, an open-ended top, a number
 * attached to each band. They also have the same failure mode (QA bug TAX-003) and the
 * same server-side contract protecting against it. Two editors would mean two chances to
 * get the off-by-one-rupee band arithmetic wrong.
 *
 * ── What this component does NOT do ───────────────────────────────────────────
 * It does not treat its own validation as authoritative. The checks below exist to give
 * immediate feedback while typing; the server re-runs all six invariants before any write
 * and its rejection message — which names the offending slab — is what the user is shown.
 * If the two ever disagree, the server wins and says so.
 *
 * ── The rule that is easy to get wrong ────────────────────────────────────────
 * A band's `min` is the FIRST rupee taxed at that rate, so a band that follows one ending
 * at ₹4,00,000 starts at ₹4,00,001, not ₹4,00,000. Getting this off by one rupee produced
 * ₹3,19,799 where ₹3,19,800 was correct — invisible below ₹24L because the §87A rebate
 * masks it. Editing a row's upper limit therefore moves the next row's lower limit with
 * it, so the ladder stays contiguous by construction rather than by the admin's arithmetic.
 */

const SlabLadderEditor = ({
    title,
    subtitle,
    accent = C.blue,
    slabs,                 // [{ min, max, rate }] — server-confirmed, never mutated here
    rateLabel,             // 'Tax Rate' | 'Monthly PT'
    rateSuffix = '',       // '%' | '₹'
    rateMax = null,        // 100 for a percentage; null for a rupee amount
    locked = false,        // this year has already been paid — confirm before saving
    lockReason,            // the server's description of what was paid
    onSave,                // async (rows, ack) => void; throws with a server message on rejection
    renderRate,            // optional read-mode renderer for the rate cell
    onEditingChange,       // (bool) => void — lets the parent guard navigation away mid-edit
}) => {
    const [editing, setEditing] = useState(false);
    const [rows, setRows] = useState([]);
    const [saving, setSaving] = useState(false);
    const [serverError, setServerError] = useState(null);
    const [confirming, setConfirming] = useState(false);

    // Tell the parent whether there is an open draft, and say "no draft" on the way out.
    // Without the cleanup, remounting this editor (which is how switching regime discards a
    // draft) would leave the parent believing an edit is still in progress.
    //
    // The callback is held in a ref and kept OUT of the dependency list on purpose. A parent
    // that builds this prop inline — `onEditingChange={markDirty('slabs')}` — hands over a new
    // function identity on every render; with that identity as a dependency the effect re-runs
    // each render, the cleanup and the body write opposite values, each write re-renders, and
    // the page dies on "Maximum update depth exceeded" the instant Edit is pressed. Depending
    // only on `editing` makes this correct for any parent rather than for careful ones.
    const notifyEditing = React.useRef(onEditingChange);
    notifyEditing.current = onEditingChange;
    React.useEffect(() => {
        notifyEditing.current?.(editing);
        return () => notifyEditing.current?.(false);
    }, [editing]);

    const startEdit = () => {
        setRows(slabs.map(s => ({
            min: s.min ?? 0,
            max: s.max === null || s.max === undefined ? '' : s.max,
            rate: s.rate ?? 0,
        })));
        setServerError(null);
        setEditing(true);
    };

    const cancelEdit = () => {
        setRows([]);
        setServerError(null);
        setEditing(false);
    };

    const liveError = useMemo(
        () => (editing ? validateLadder(rows, { rateLabel, rateMax }) : null),
        [editing, rows, rateLabel, rateMax],
    );

    const setCell = (i, key, value) => {
        setRows(prev => {
            const next = prev.map((r, idx) => (idx === i ? { ...r, [key]: value } : r));
            // Keep the ladder contiguous by construction: the next band starts one rupee
            // above this one's ceiling. See the note at the top of this file — this is the
            // arithmetic that is easy to get wrong by hand and expensive to get wrong.
            if (key === 'max' && i + 1 < next.length) {
                const max = num(value);
                if (max !== null && !Number.isNaN(max)) {
                    next[i + 1] = { ...next[i + 1], min: max + 1 };
                }
            }
            return next;
        });
    };

    const addRow = () => {
        setRows(prev => {
            if (!prev.length) return [{ min: 0, max: '', rate: 0 }];
            const next = [...prev];
            const last = next[next.length - 1];
            const lastMin = num(last.min) ?? 0;
            // The previous top band was open-ended; it has to be given a ceiling so the new
            // band can sit above it, and the new band inherits the open end.
            const newCeiling = num(last.max) ?? lastMin + 100000;
            next[next.length - 1] = { ...last, max: newCeiling };
            next.push({ min: newCeiling + 1, max: '', rate: 0 });
            return next;
        });
    };

    const removeRow = (i) => {
        setRows(prev => {
            const next = prev.filter((_, idx) => idx !== i);
            if (!next.length) return next;
            // Close the hole the removed band left: the row that followed it takes over the
            // gap, and the new top band becomes open-ended.
            if (i > 0 && i < prev.length) {
                const prevRow = next[i - 1];
                if (i < next.length) {
                    next[i] = { ...next[i], min: (num(prevRow.max) ?? 0) + 1 };
                }
            } else if (i === 0) {
                next[0] = { ...next[0], min: 0 };
            }
            next[next.length - 1] = { ...next[next.length - 1], max: '' };
            return next;
        });
    };

    /**
     * Saving a year that has already been paid asks first.
     *
     * The confirmation is the whole protection: such a change is legitimate — rates do get
     * revised mid-year — but it is the one that can make stored configuration stop describing
     * payslips that were actually issued, so it must not happen by a stray click.
     */
    const attemptSave = () => {
        const err = validateLadder(rows, { rateLabel, rateMax });
        if (err) { toast.error(err); return; }
        if (locked) { setConfirming(true); return; }
        save(false);
    };

    const save = async (acknowledged) => {
        setConfirming(false);
        setSaving(true);
        setServerError(null);
        try {
            await onSave(rows.map(r => ({
                min: num(r.min),
                max: num(r.max),        // null = open-ended
                rate: num(r.rate),
            })), acknowledged);
            toast.success(`${title} saved.`);
            setEditing(false);
            setRows([]);
        } catch (e) {
            // Surface the server's message verbatim — it names the offending slab, and that
            // detail is the whole point. The draft deliberately stays on screen and in edit
            // mode: nothing was written server-side (validation runs before the write), so
            // discarding what the admin typed would be the only data actually lost here.
            const message = errorMessage(e, 'Could not save. Please try again.');
            setServerError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    const showRows = editing ? rows : slabs.map(s => ({
        min: s.min, max: s.max === null || s.max === undefined ? '' : s.max, rate: s.rate,
    }));

    return (
        <div style={cardSx}>
            <TopRule from={accent} />
            <SectionHeader
                icon={Layers} title={title} subtitle={subtitle} accent={accent}
                /* Edit is always offered. An earlier build hid it whenever the year had been
                   paid, which meant that once any payroll had run there was no way to enter
                   a rate change at all — the page silently became read-only. A paid year now
                   warns and confirms instead of refusing. */
                right={editing ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={cancelEdit} disabled={saving} style={btn(C, 'ghost')}>
                            <X size={13} /> Cancel
                        </button>
                        <button
                            onClick={attemptSave}
                            disabled={saving || !!liveError}
                            style={btn(C, 'primary', saving || !!liveError)}
                        >
                            <Check size={13} /> {saving ? 'Saving…' : 'Save ladder'}
                        </button>
                    </div>
                ) : (
                    <button onClick={startEdit} style={btn(C, 'ghost')}>
                        <Pencil size={13} /> Edit
                    </button>
                )}
            />

            {/* Live validation — shown while typing, before anything is sent. */}
            {editing && liveError && (
                <Callout tone="warn" icon={AlertTriangle}>{liveError}</Callout>
            )}

            {/* The server's rejection, kept visible after the toast fades. */}
            {serverError && (
                <Callout tone="danger" icon={AlertTriangle}>
                    <strong>Not saved — your stored rates are unchanged.</strong>{' '}{serverError}
                </Callout>
            )}

            <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse' }}>
                    <thead>
                        <tr>
                            <th style={cellTh}>From (₹)</th>
                            <th style={cellTh}>To (₹)</th>
                            <th style={{ ...cellTh, minWidth: 170 }}>{rateLabel}{rateSuffix && ` (${rateSuffix})`}</th>
                            {editing && <th style={{ ...cellTh, width: 52 }} />}
                        </tr>
                    </thead>
                    <tbody>
                        {showRows.map((s, i) => (
                            <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-surface-page)' }}>
                                <td style={moneyTd}>
                                    {editing ? (
                                        <MoneyInput
                                            value={s.min}
                                            onChange={e => setCell(i, 'min', e.target.value)}
                                            ariaLabel={`Slab ${i + 1} from`}
                                        />
                                    ) : INR(s.min)}
                                </td>
                                <td style={moneyTd}>
                                    {editing ? (
                                        <MoneyInput
                                            value={s.max}
                                            placeholder="No upper limit"
                                            onChange={e => setCell(i, 'max', e.target.value)}
                                            ariaLabel={`Slab ${i + 1} to`}
                                        />
                                    ) : (s.max === '' ? 'and above' : INR(s.max))}
                                </td>
                                <td style={{ ...cellTd, paddingRight: 20 }}>
                                    {editing ? (
                                        /* The input, then whatever the caller thinks is worth
                                           showing beside it — the ladder's shape for a percentage,
                                           the annual figure for a rupee amount. It is passed
                                           `editing` so it can drop anything the input already
                                           says: repeating the number next to the box that holds
                                           it is noise, which is what the first attempt did. */
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <div style={{ position: 'relative', width: 86, flexShrink: 0 }}>
                                                <input
                                                    type="text" inputMode="decimal" value={s.rate}
                                                    onChange={e => setCell(i, 'rate', e.target.value.replace(/[^\d.]/g, ''))}
                                                    style={{ ...inputSx, paddingRight: 26, textAlign: 'right' }}
                                                    aria-label={`Slab ${i + 1} ${rateLabel}`}
                                                />
                                                <span style={{
                                                    position: 'absolute', right: 9, top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    fontSize: '0.8rem', color: C.faint, pointerEvents: 'none',
                                                }}>
                                                    {rateSuffix === '₹' ? '/mo' : '%'}
                                                </span>
                                            </div>
                                            <div style={{ flex: 1, minWidth: 50 }}>
                                                {renderRate ? renderRate(s, true) : null}
                                            </div>
                                        </div>
                                    ) : (renderRate ? renderRate(s, false) : (
                                        <span style={{ fontFamily: MONO, fontWeight: 700 }}>
                                            {rateSuffix === '₹' ? INR(s.rate) : `${s.rate}%`}
                                        </span>
                                    ))}
                                </td>
                                {editing && (
                                    <td style={{ ...cellTd, textAlign: 'center' }}>
                                        <button
                                            onClick={() => removeRow(i)}
                                            title="Remove this slab"
                                            aria-label={`Remove slab ${i + 1}`}
                                            style={{
                                                background: 'none', border: 'none', cursor: 'pointer',
                                                color: C.red, padding: 4, display: 'inline-flex',
                                            }}
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </td>
                                )}
                            </tr>
                        ))}
                        {!showRows.length && (
                            <tr>
                                <td colSpan={editing ? 4 : 3} style={{ ...cellTd, color: C.muted, textAlign: 'center', padding: '22px 14px' }}>
                                    No slabs configured for this year.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {editing && (
                <div style={{ padding: '12px 22px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <button onClick={addRow} style={btn(C, 'ghost')}>
                        <Plus size={13} /> Add slab
                    </button>
                    <span style={{ fontSize: '0.75rem', color: C.faint, lineHeight: 1.5 }}>
                        Leave the highest slab's upper limit blank. Changing a slab's upper limit moves
                        the next slab's lower limit with it, so the bands stay contiguous.
                    </span>
                </div>
            )}

            {confirming && (
                <ConfirmPaidYear
                    reason={lockReason}
                    onCancel={() => setConfirming(false)}
                    onConfirm={() => save(true)}
                />
            )}
        </div>
    );
};

/**
 * The dialog shown before changing a financial year that has already been paid.
 *
 * It states what actually happens rather than asking "are you sure?" — the change does NOT
 * recompute the payslips that already went out, but anything regenerated afterwards will
 * show the new figures. That asymmetry is the whole risk, and it is not obvious, so it is
 * spelled out rather than left to the word "confirm".
 */
export const ConfirmPaidYear = ({ reason, onCancel, onConfirm, subject = 'these rates' }) => (
    <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm change to a paid financial year"
        style={{
            position: 'fixed', inset: 0, zIndex: 10000,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}
        onClick={onCancel}
    >
        <div
            onClick={e => e.stopPropagation()}
            style={{
                background: C.white, borderRadius: 16, maxWidth: 560, width: '100%',
                boxShadow: '0 24px 60px -20px rgba(11,27,51,0.45)', overflow: 'hidden',
            }}
        >
            <div style={{
                padding: '18px 22px 14px', display: 'flex', gap: 11, alignItems: 'flex-start',
                background: 'color-mix(in srgb, var(--color-brand-amber) 10%, transparent)',
                borderBottom: `1px solid ${C.border}`,
            }}>
                <AlertTriangle size={19} style={{ color: 'var(--color-brand-amber)', flexShrink: 0, marginTop: 2 }} />
                <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: C.text, marginBottom: 4 }}>
                        This financial year has already been paid
                    </div>
                    <div style={{ fontSize: '0.84rem', color: C.textMid, lineHeight: 1.55 }}>
                        {reason}
                    </div>
                </div>
            </div>

            <div style={{ padding: '18px 22px', fontSize: '0.86rem', color: C.text, lineHeight: 1.6 }}>
                <p style={{ margin: '0 0 10px' }}>Saving {subject} will:</p>
                <ul style={{ margin: '0 0 14px', paddingLeft: 20, color: C.muted }}>
                    <li><strong style={{ color: C.text }}>not</strong> change or recompute the payslips already issued</li>
                    <li>apply to any payroll run computed from now on</li>
                    <li>change what a <strong style={{ color: C.text }}>reissued</strong> payslip, Form 16 or statutory report shows for this year</li>
                </ul>
                <p style={{ margin: 0, color: C.muted }}>
                    The change will be recorded in the change history against your name, marked as
                    a paid-year change. If the new rates only apply going forward, cancel and pick
                    the next financial year instead.
                </p>
            </div>

            <div style={{
                padding: '14px 22px', display: 'flex', justifyContent: 'flex-end', gap: 9,
                borderTop: `1px solid ${C.border}`, background: 'var(--color-surface-page)',
            }}>
                <button onClick={onCancel} style={btn(C, 'ghost')}>Cancel</button>
                <button
                    onClick={onConfirm}
                    style={{ ...btn(C, 'primary'), background: 'var(--color-brand-amber)', color: '#0b1b33' }}
                >
                    I understand — save anyway
                </button>
            </div>
        </div>
    </div>
);

// ── Local presentation helpers ───────────────────────────────────────────────

const Callout = ({ tone, icon: Icon, children }) => {
    const color = tone === 'danger' ? 'var(--color-danger)' : 'var(--color-brand-amber)';
    return (
        <div style={{
            margin: '14px 22px 0', padding: '10px 14px', borderRadius: 10,
            display: 'flex', alignItems: 'flex-start', gap: 9,
            fontSize: '0.82rem', lineHeight: 1.55, color: C.text,
            background: `color-mix(in srgb, ${color} 9%, transparent)`,
            border: `1px solid color-mix(in srgb, ${color} 30%, transparent)`,
        }}>
            <Icon size={14} style={{ color, flexShrink: 0, marginTop: 2 }} />
            <span>{children}</span>
        </div>
    );
};

const btn = (C, variant, disabled = false) => ({
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '6px 12px', borderRadius: 8, cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.02em',
    opacity: disabled ? 0.55 : 1,
    border: variant === 'primary' ? 'none' : `1px solid ${C.border}`,
    background: variant === 'primary' ? C.blue : C.white,
    color: variant === 'primary' ? '#fff' : C.textMid,
});

export default SlabLadderEditor;
