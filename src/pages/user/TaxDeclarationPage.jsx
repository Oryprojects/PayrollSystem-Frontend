import NoteField from '../../components/common/NoteField';
import { wrapText } from '../../utils/textLimits';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import api from '../../services/api';
import { getEmployeeId } from '../../services/signIn';
import { formatIN } from '../../utils/formatINR';
import styles from './TaxDeclarationPage.module.css';
import { formatDateTime, formatDateTimeIST } from '../../utils/dateTime';
import RegimeHistory from '../../components/employees/RegimeHistory';
import { regimeSinceLine } from '../../components/employees/regimeHelpers';
import { amountErrors, maxText, rupees } from './declarationLimits';

// ── Financial year helper ─────────────────────────────────────────────────────
function currentFY() {
    const now = new Date();
    const m = now.getMonth() + 1; // 1-12
    const y = now.getFullYear();
    if (m >= 4) return `${y}-${String(y + 1).slice(2)}`;
    return `${y - 1}-${String(y).slice(2)}`;
}

// The cities whose HRA limit is 50% of basic rather than 40%. Mumbai, Delhi, Kolkata and Chennai are the long-standing
// four; Bengaluru, Hyderabad, Pune and Ahmedabad joined them for FY 2026-27 (Income-tax Rules 2026). The setting itself
// is a yes/no on the declaration, so only this wording needs to follow the rule.
const METRO_CITIES = ['Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Bengaluru', 'Hyderabad', 'Pune', 'Ahmedabad'];

// ── Indian number formatter (CLAUDE.md §11 — the shared formatINR helper) ─────
const fmt = formatIN;

// ── Regime card ───────────────────────────────────────────────────────────────
// The regime is never picked on a card: the one the employee is on is shown as fixed, and clicking the other one
// opens the request to HR for it (at any time of the year) - a dead card gave no hint where the switch is.
// While a request is waiting for HR the other card is off, so a second one cannot be started.
function RegimeCard({ regime, selected, onRequest, requestPending }) {
    const isNew = regime === 'NEW_REGIME';
    const off = selected || requestPending;
    return (
        <button
            className={[
                styles.regimeCard,
                selected ? styles.regimeCardActive : '',
                isNew ? styles.regimeCardNew : styles.regimeCardOld,
                selected ? styles.regimeCardLocked : (requestPending ? styles.regimeCardLocked : styles.regimeCardRequestable),
            ].join(' ')}
            onClick={() => { if (!off) onRequest(regime); }}
            disabled={off}
            aria-disabled={off}
            title={!off ? `Ask HR to switch you to the ${isNew ? 'New' : 'Old'} Regime` : undefined}
            type="button"
        >
            <div className={styles.regimeBadge}>{isNew ? 'Recommended' : 'Classic'}</div>
            <div className={styles.regimeIcon}>{isNew ? '⚡' : '📋'}</div>
            <div className={styles.regimeTitle}>{isNew ? 'New Regime' : 'Old Regime'}</div>
            <div className={styles.regimeSubtitle}>
                {isNew
                    ? '₹75,000 std. deduction · Lower slabs · Zero tax ≤ ₹7L'
                    : '₹50,000 std. deduction · Invest & save · 80C/80D/HRA'}
            </div>
            {selected && <div className={styles.regimeCheck}>✓ Selected</div>}
            {!selected && <div className={styles.regimeLockedTag}>{requestPending ? 'Request waiting for HR' : 'Switch via request'}</div>}
        </button>
    );
}

// ── Request-a-regime-change modal ───────────────────────────────────────────────
// The only way an employee can move off their current regime now — files a
// request instead of changing it directly; HR approves or rejects it.
function RequestRegimeChangeModal({ currentRegime, onClose, onSubmitted }) {
    const [target, setTarget] = useState(currentRegime === 'OLD_REGIME' ? 'NEW_REGIME' : 'OLD_REGIME');
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const submit = async () => {
        if (!reason.trim()) { toast.error('A reason is required to request a change.'); return; }
        setSubmitting(true);
        try {
            await api.post('/employee/regime-change-requests', { requestedRegime: target, reason: reason.trim() });
            toast.success('Request submitted — HR will review it.');
            onSubmitted?.();
            onClose();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not submit the request.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000, padding: 20,
        }}>
            <div style={{
                background: 'var(--color-surface, #fff)', borderRadius: 16, padding: 28,
                width: '100%', maxWidth: 460, boxShadow: '0 25px 60px rgba(0,0,0,0.18)',
            }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 700, color: 'var(--color-ink, #1f2937)' }}>
                    Request a Regime Change
                </h3>
                <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--color-ink-muted, #64748b)', lineHeight: 1.6 }}>
                    You can ask at any time of the year. HR reviews every request; once approved, the switch applies
                    from your next payroll run — months already paid are not changed. You'll be notified when it's decided.
                </p>

                <p data-testid="regime-request-current" style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: 'var(--color-ink, #1f2937)' }}>
                    You are on the {currentRegime === 'OLD_REGIME' ? 'Old' : 'New'} Regime now.
                </p>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink, #1f2937)', marginBottom: 6 }}>
                    Switch to
                </label>
                <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                    {[
                        { value: 'NEW_REGIME', label: 'New Regime' },
                        { value: 'OLD_REGIME', label: 'Old Regime' },
                    ].filter(opt => opt.value !== currentRegime).map(opt => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => setTarget(opt.value)}
                            style={{
                                flex: 1, padding: '10px 14px', borderRadius: 8, fontSize: 13, fontWeight: 700,
                                cursor: 'pointer',
                                border: target === opt.value ? '2px solid var(--color-primary-hover, #1d4ed8)' : '1px solid var(--color-hairline, #e2e8f0)',
                                background: target === opt.value ? 'var(--color-primary-light, #eff6ff)' : 'var(--color-surface, #fff)',
                                color: target === opt.value ? 'var(--color-primary-hover, #1d4ed8)' : 'var(--color-ink-muted, #64748b)',
                            }}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink, #1f2937)', marginBottom: 6 }}>
                    Reason (required)
                </label>
                <NoteField
                    value={reason}
                    onChange={setReason}
                    aria-label="Reason for the regime change"
                    placeholder="e.g. My eligible 80C/80D/HRA deductions this year make the Old Regime cheaper for me."
                    style={{
                        width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-hairline, #e2e8f0)',
                        borderRadius: 10, padding: '10px 14px', fontSize: 13, color: 'var(--color-ink, #1f2937)',
                        resize: 'vertical', outline: 'none', fontFamily: 'inherit', lineHeight: 1.6,
                    }}
                />

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
                    <button
                        onClick={onClose}
                        disabled={submitting}
                        style={{
                            background: 'var(--color-surface-sunken, #f1f5f9)', border: 'none', borderRadius: 8,
                            padding: '9px 20px', cursor: 'pointer', fontWeight: 600, fontSize: 13,
                        }}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={submit}
                        disabled={!reason.trim() || submitting}
                        style={{
                            background: !reason.trim() ? 'var(--color-hairline, #e2e8f0)' : 'var(--color-primary-hover, #1d4ed8)',
                            color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px',
                            cursor: reason.trim() ? 'pointer' : 'not-allowed', fontWeight: 700, fontSize: 13,
                        }}
                    >
                        {submitting ? 'Submitting…' : 'Submit Request'}
                    </button>
                </div>
            </div>
        </div>
    );
}

const INVALID_NUMBER_MSG = 'Please enter a valid number.';

// ── Field input ───────────────────────────────────────────────────────────────
// `max` is the most this box accepts (null = no limit). `error` is what is wrong with the amount in it: the box turns red and
// says so, and the declaration will not save until it is put right.
function Field({ label, name, value, onChange, max, hint, error, type = 'number', onBadInput }) {
    const hasLimit = max != null;
    // BUG-003: a number box also takes "e", "E" and "+" (exponent / sign), and Firefox lets letters be typed into it. Digits, "." and
    // a leading "-" (flagged as an error: amountErrors) are the only characters wanted; anything else is refused, and text the browser
    // cannot read as a number (value '' with badInput set) is flagged and blocks Save.
    const [bad, setBad] = useState(false);
    const handleKeyDown = (e) => { if (/^[eE+]$/.test(e.key)) e.preventDefault(); };
    const handleChange = (e) => {
        const isBad = Boolean(e.target.validity?.badInput);
        setBad(isBad);
        onBadInput?.(name, isBad);
        if (/[eE+]/.test(e.target.value)) return;   // pasted "1e5" / "+5": keep the previous valid value
        onChange(e);
    };
    const shown = bad ? INVALID_NUMBER_MSG : error;
    return (
        <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor={`decl-${name}`}>
                {label}
                {hasLimit && <span className={styles.fieldCap}>Max ₹{fmt(max)}</span>}
            </label>
            <input
                id={`decl-${name}`}
                className={`${styles.fieldInput} ${shown ? styles.fieldInputError : ''}`}
                type={type}
                name={name}
                value={value}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                min={0}
                max={hasLimit ? max : undefined}
                placeholder="0"
                aria-invalid={shown ? 'true' : undefined}
                aria-describedby={shown ? `decl-${name}-error` : undefined}
            />
            {hint && <div className={styles.fieldHint}>{hint}</div>}
            {shown && <div id={`decl-${name}-error`} className={styles.fieldError} role="alert" data-testid={bad ? 'field-invalid' : 'field-error'}>{shown}</div>}
        </div>
    );
}

// ── HRA working (BUG-007) ─────────────────────────────────────────────────────
// The exemption is the lowest of three yearly amounts, and the Metro switch only moves the third. Showing the three,
// and which one applies, is what lets the user (or a tester) see why flipping the switch did or did not change the
// Monthly TDS - instead of a number that silently stays put.
const sameAmount = (a, b) => Math.round(Number(a)) === Math.round(Number(b));

function hraMetroVerdict(w) {
    if (!w) return null;
    const threshold = w.metroMattersAboveMonthlyRent != null
        ? ` It starts to matter once the monthly rent is above ₹${fmt(w.metroMattersAboveMonthlyRent)}.`
        : ' With your salary structure it never changes the exemption.';
    // The real Monthly TDS under each setting (the server works both out). Missing on an old response: say nothing about TDS.
    const hasTds = w.monthlyTdsIfMetro != null && w.monthlyTdsIfNonMetro != null;
    const tdsSame = hasTds && sameAmount(w.monthlyTdsIfMetro, w.monthlyTdsIfNonMetro);
    const tdsLine = hasTds ? ` Monthly TDS: ₹${fmt(w.monthlyTdsIfMetro)} if metro, ₹${fmt(w.monthlyTdsIfNonMetro)} if not.` : '';

    if (sameAmount(w.exemptionIfMetro, w.exemptionIfNonMetro)) {
        const lowest = w.limitingFactor === 'HRA_RECEIVED' ? 'the HRA you receive' : 'rent paid minus 10% of basic';
        return `At this rent the lowest of the three limits is ${lowest} (₹${fmt(w.exemption)} a year), so the metro setting makes no difference to your exemption or your Monthly TDS.${threshold}${tdsLine}`;
    }
    const exemptions = `your HRA exemption is ₹${fmt(w.exemptionIfMetro)} a year if you live in a metro city (50% of basic) and ₹${fmt(w.exemptionIfNonMetro)} if you do not (40% of basic)`;
    if (tdsSame) {
        // A bigger exemption does not always lower the tax: e.g. a rebate already makes it zero, or it stays in the same slab.
        return `The metro setting changes ${exemptions}, but your tax comes out the same either way, so Monthly TDS stays at ₹${fmt(w.monthlyTdsIfMetro)}.`;
    }
    return `The metro setting matters at this rent: ${exemptions}.${tdsLine}`;
}

function HraWorkingPanel({ w }) {
    const limits = [
        { key: 'HRA_RECEIVED', label: 'HRA you receive', value: w.hraReceived },
        { key: 'RENT_MINUS_10_PCT_BASIC', label: 'Rent paid − 10% of basic', value: w.rentMinus10PctBasic },
        { key: 'PCT_OF_BASIC', label: `${w.pctOfBasic}% of basic (${w.metro ? 'metro' : 'non-metro'})`, value: w.pctOfBasicLimit },
    ];
    return (
        <div className={styles.hraWorking} data-testid="hra-working">
            <div className={styles.hraWorkingTitle}>How your HRA exemption is worked out</div>
            <div className={styles.hraWorkingSub}>Per year — the lowest of the three applies</div>
            {limits.map(l => {
                const applies = l.key === w.limitingFactor;
                return (
                    <div key={l.key} data-testid={`hra-limit-${l.key}`} data-applies={applies}
                         className={`${styles.previewRow} ${applies ? styles.hraLimiting : ''}`}>
                        <span>{l.label}{applies && <>{' '}<span className={styles.hraAppliesTag}>applies</span></>}</span>
                        <span>₹{fmt(l.value)}</span>
                    </div>
                );
            })}
        </div>
    );
}

// ── Live preview bar ──────────────────────────────────────────────────────────
function TaxPreview({ preview, loading }) {
    // Only the very first calculation replaces the panel. After that the last result stays on screen (dimmed) while
    // the next one is fetched, so flipping a switch does not blank the panel and the numbers never "jump" via a spinner.
    if (!preview) return loading ? <div className={styles.previewLoading}>Calculating…</div> : null;

    const rows = [
        { label: 'Annual Gross', value: preview.annualGrossUsed, accent: false },
        { label: 'Standard Deduction', value: -preview.standardDeduction, accent: false },
        // The API sends amounts as strings, so "0.00" is truthy: test the number, or an empty row shows as "₹-0".
        { label: 'HRA Exemption', value: -preview.hraExemption, accent: false, hide: !(Number(preview.hraExemption) > 0) },
        { label: 'Chapter VI-A / 80CCD(2)', value: -preview.totalChapter6Deductions, accent: false, hide: !(Number(preview.totalChapter6Deductions) > 0) },
        { label: 'Net Taxable Income', value: preview.annualTaxableIncome, accent: true, bold: true },
        { label: 'Income Tax + Cess (4%)', value: preview.annualTax, accent: false },
        { label: 'Monthly TDS', value: preview.monthlyTds, accent: true, bold: true, green: true },
    ];

    return (
        <div className={`${styles.preview} ${loading ? styles.previewStale : ''}`} aria-busy={loading} data-testid="tax-preview">
            <div className={styles.previewTitle}>Live Tax Preview — FY {currentFY()}{loading && <span className={styles.previewUpdating}> · updating…</span>}</div>
            <div className={styles.previewRegimeTag}>{preview.regime === 'NEW_REGIME' ? 'New Regime' : 'Old Regime'}</div>
            {rows.filter(r => !r.hide).map((r) => (
                <div key={r.label} className={`${styles.previewRow} ${r.bold ? styles.previewRowBold : ''}`}>
                    <span>{r.label}</span>
                    <span className={r.green ? styles.previewGreen : r.accent ? styles.previewAccent : ''}>
                        {r.value < 0
                            ? `− ₹${fmt(-r.value)}`
                            : `₹${fmt(r.value)}`}
                    </span>
                </div>
            ))}
            <div className={styles.previewRate}>
                Effective rate: <strong>{preview.effectiveRatePct?.toFixed(1)}%</strong>
            </div>
            {preview.hraWorking && <HraWorkingPanel w={preview.hraWorking} />}
        </div>
    );
}

// ── Investment proof upload ─────────────────────────────────────────────────
// QA gap found 2026-08-21: the backend (InvestmentProofController) has a complete
// upload/list/download/submit/delete API with correct ownership scoping and file
// validation, but no employee-facing page ever called it — this section's own
// copy ("Actual proof of investments must be submitted to HR by March") pointed
// at a control that didn't exist anywhere in the self-service panel.
const PROOF_SECTIONS = [
    { value: '80C', label: 'Section 80C' },
    { value: '80D', label: 'Section 80D — Health Insurance' },
    { value: 'HRA', label: 'HRA — Rent Receipts' },
    { value: 'NPS_80CCD', label: 'NPS — 80CCD' },
    { value: 'HOME_LOAN_24B', label: 'Home Loan Interest — 24(b)' },
    { value: '80E', label: 'Education Loan — 80E' },
    { value: 'OTHER', label: 'Other' },
];

function proofStatusStyle(status) {
    switch (status) {
        case 'APPROVED': return { bg: 'var(--color-success-light, #dcfce7)', txt: 'var(--color-success, #16a34a)' };
        case 'REJECTED': return { bg: 'var(--color-danger-light, #fee2e2)', txt: 'var(--color-danger, #dc2626)' };
        case 'SUBMITTED': return { bg: 'var(--color-warning-light, #fef3c7)', txt: 'var(--color-brand-amber-deep, #b45309)' };
        default: return { bg: 'var(--color-canvas, #f1f5f9)', txt: 'var(--color-ink-muted, #64748b)' }; // DRAFT
    }
}

function InvestmentProofsSection({ fy }) {
    const [proofs, setProofs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [section, setSection] = useState('80C');
    const [notes, setNotes] = useState('');
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const fileInputRef = useRef(null);

    const load = useCallback(() => {
        setLoading(true);
        api.get('/employee/investment-proofs', { params: { fy } })
            .then(r => setProofs(Array.isArray(r.data?.data) ? r.data.data : []))
            .catch(() => setProofs([]))
            .finally(() => setLoading(false));
    }, [fy]);

    useEffect(() => { load(); }, [load]);

    const handleUpload = async () => {
        if (!file) return toast.error('Choose a file first.');
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('financialYear', fy);
            formData.append('section', section);
            if (notes.trim()) formData.append('notes', notes.trim());
            await api.post('/employee/investment-proofs', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('Proof uploaded.');
            setNotes('');
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            load();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Upload failed.');
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (id) => {
        try {
            await api.delete(`/employee/investment-proofs/${id}`);
            toast.success('Proof removed.');
            load();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not remove this proof.');
        }
    };

    const handleSubmitForReview = async () => {
        setSubmitting(true);
        try {
            await api.post('/employee/investment-proofs/submit', null, { params: { fy } });
            toast.success('Proofs submitted to HR for review.');
            load();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Nothing to submit.');
        } finally {
            setSubmitting(false);
        }
    };

    const hasDrafts = proofs.some(p => p.status === 'DRAFT');

    return (
        <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Investment Proofs</h2>
            <p className={styles.sectionNote}>
                Upload proof for the investments you declared above (receipts, statements,
                certificates), then submit them to HR for review before the financial year closes.
            </p>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
                <div className={styles.field} style={{ minWidth: 200 }}>
                    <label className={styles.fieldLabel}>Section</label>
                    <select
                        className={styles.fieldInput}
                        value={section}
                        onChange={(e) => setSection(e.target.value)}
                    >
                        {PROOF_SECTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                </div>
                <div className={styles.field} style={{ minWidth: 200, flex: 1 }}>
                    <label className={styles.fieldLabel}>Notes (optional)</label>
                    <input
                        className={styles.fieldInput}
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. LIC premium receipt, Apr–Mar"
                    />
                </div>
                <div className={styles.field}>
                    <label className={styles.fieldLabel}>File (PDF/JPEG/PNG, max 5MB)</label>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                </div>
                <button
                    type="button"
                    onClick={handleUpload}
                    disabled={uploading || !file}
                    style={{
                        padding: '9px 18px', borderRadius: 8, border: 'none',
                        background: (uploading || !file) ? 'var(--color-hairline, #e2e8f0)' : 'var(--color-primary-hover, #1d4ed8)',
                        color: '#fff', fontWeight: 700, fontSize: 13,
                        cursor: (uploading || !file) ? 'not-allowed' : 'pointer',
                    }}
                >
                    {uploading ? 'Uploading…' : 'Upload'}
                </button>
            </div>

            {loading ? (
                <div className={styles.previewLoading}>Loading your proofs…</div>
            ) : proofs.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--color-ink-muted, #64748b)' }}>
                    No proofs uploaded yet for FY {fy}.
                </p>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {proofs.map(p => {
                        const st = proofStatusStyle(p.status);
                        return (
                            <div key={p.id} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                                border: '1px solid var(--color-hairline, #e2e8f0)', borderRadius: 10,
                                padding: '10px 14px', fontSize: 13,
                            }}>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 700, color: 'var(--color-ink, #1f2937)' }}>
                                        {PROOF_SECTIONS.find(s => s.value === p.section)?.label || p.section}
                                    </div>
                                    <div style={{ color: 'var(--color-ink-muted, #64748b)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.originalFilename}
                                    </div>
                                    {p.status === 'REJECTED' && p.reviewNote && (
                                        <div style={{ color: 'var(--color-danger, #dc2626)', marginTop: 2, ...wrapText }}>
                                            HR: "{p.reviewNote}"
                                        </div>
                                    )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                                    <span style={{
                                        background: st.bg, color: st.txt, borderRadius: 20,
                                        padding: '3px 12px', fontWeight: 700, fontSize: 11.5,
                                    }}>
                                        {p.status}
                                    </span>
                                    {(p.status === 'DRAFT' || p.status === 'REJECTED') && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(p.id)}
                                            style={{ background: 'none', border: 'none', color: 'var(--color-danger, #dc2626)', cursor: 'pointer', fontWeight: 700, fontSize: 12.5 }}
                                        >
                                            Remove
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {proofs.length > 0 && (
                <button
                    type="button"
                    onClick={handleSubmitForReview}
                    disabled={submitting || !hasDrafts}
                    style={{
                        marginTop: 14, padding: '9px 18px', borderRadius: 8,
                        border: '1px solid var(--color-primary-hover, #1d4ed8)',
                        background: (!hasDrafts) ? 'var(--color-hairline, #e2e8f0)' : 'var(--color-primary-light, #eff6ff)',
                        color: (!hasDrafts) ? 'var(--color-ink-muted, #64748b)' : 'var(--color-primary-hover, #1d4ed8)',
                        fontWeight: 700, fontSize: 13, cursor: (!hasDrafts) ? 'not-allowed' : 'pointer',
                    }}
                >
                    {submitting ? 'Submitting…' : 'Submit proofs to HR for review'}
                </button>
            )}
        </section>
    );
}

const EMPTY_FORM = {
    regime: 'NEW_REGIME',
    section80c: '',
    section80d: '',
    hraRentPaid: '',
    isMetroCity: false,
    nps80ccd: '',
    homeLoanInterest24b: '',
    section80e: '',
    otherDeductions: '',
    employerNps80ccd2: '',
};

// ── Main page ─────────────────────────────────────────────────────────────────
export default function TaxDeclarationPage() {
    const { user } = useAuth();
    const employeeId = user?.employeeId || getEmployeeId();
    const fy = currentFY();

    const [form, setForm]       = useState(EMPTY_FORM);
    const [saved, setSaved]     = useState(null);
    const [preview, setPreview] = useState(null);
    // Regime status — read-only display; only HR can change the regime now.
    const [regimeStatus, setRegimeStatus] = useState(null);
    // My latest regime change request (if any) — drives the pending banner / past-decision note.
    const [myRequest, setMyRequest] = useState(null);
    const [requestModalOpen, setRequestModalOpen] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    // The most each box accepts, as the server enforces it ({ box: limit | null }); null until fetched. And what the server
    // refused on the last save ({ box: sentence }), kept next to its box until that box is edited.
    const [limits, setLimits] = useState(null);
    // Which of those ceilings are the employee's own salary rather than a tax limit ({ box: 'MONTHLY' | 'YEARLY' }).
    const [limitBasis, setLimitBasis] = useState({});
    const [serverErrors, setServerErrors] = useState({});
    // The regime the employee is on, as the server says. The declaration carries the regime it was saved under, which can be
    // an older one (HR may have switched the employee since), so the cards, the preview, the save and the request dialog all
    // follow this instead; the declaration's own value is only the fallback until the status arrives.
    const serverRegime = regimeStatus && (regimeStatus.regime === 'OLD_REGIME' || regimeStatus.regime === 'NEW_REGIME')
        ? regimeStatus.regime : null;
    const currentRegime = serverRegime || form.regime;
    // Start loading immediately if we have an employeeId so preview area shows spinner
    const [previewLoading, setPreviewLoading] = useState(!!employeeId);
    const [saving, setSaving]   = useState(false);
    const [badInputs, setBadInputs] = useState({});          // field name -> the box holds text that is not a number
    const onBadInput = useCallback((name, isBad) => setBadInputs(prev => (Boolean(prev[name]) === isBad ? prev : { ...prev, [name]: isBad })), []);
    const hasBadInput = Object.values(badInputs).some(Boolean);

    // Stable debounced fetch — useRef so it never re-creates on re-renders.
    // Uses the shared `api` axios instance (base URL, auth header, 401 handling
    // all centralized there) rather than hand-rolled fetch() — previously this
    // page read import.meta.env.VITE_API_BASE_URL, an env var that doesn't
    // exist anywhere in the repo (the real one is VITE_API_URL), so it always
    // silently fell back to the hardcoded http://localhost:8080 default and
    // would have pointed at the wrong host in any non-default deployment.
    const previewSeq = useRef(0);           // only the newest request may write the preview (answers can arrive out of order)
    const switchedRef = useRef(false);      // the last change was a switch/checkbox, not typing
    const fetchPreviewRef = useRef(null);
    const debouncedFetchRef = useRef(null);
    if (!fetchPreviewRef.current) {
        fetchPreviewRef.current = (f, empId) => {
            const seq = ++previewSeq.current;
            setPreviewLoading(true);
            api.post('/tax-declaration/calculate', {
                employeeId: empId,
                regime:              f.regime,
                section80c:          amt(f.section80c),
                section80d:          amt(f.section80d),
                hraRentPaid:         amt(f.hraRentPaid),
                isMetroCity:         f.isMetroCity,
                nps80ccd:            amt(f.nps80ccd),
                homeLoanInterest24b: amt(f.homeLoanInterest24b),
                section80e:          amt(f.section80e),
                otherDeductions:     amt(f.otherDeductions),
                employerNps80ccd2:   amt(f.employerNps80ccd2),
            })
                .then(r => { if (seq === previewSeq.current && r.data) setPreview(r.data); })
                .catch(() => {})
                .finally(() => { if (seq === previewSeq.current) setPreviewLoading(false); });
        };
    }
    if (!debouncedFetchRef.current) debouncedFetchRef.current = debounce(fetchPreviewRef.current, 600);

    // ── Load existing declaration ──────────────────────────────────────────────
    useEffect(() => {
        if (!employeeId) return;
        api.get(`/tax-declaration/${employeeId}`, { params: { fy } })
            .then(r => {
                const data = r.data;
                if (data) {
                    setSaved(data);
                    // Fix: use `!= null` check to preserve 0 values (not falsy coercion)
                    setForm({
                        regime:              data.regime              != null ? data.regime             : 'NEW_REGIME',
                        section80c:          data.section80c          != null ? data.section80c          : '',
                        section80d:          data.section80d          != null ? data.section80d          : '',
                        hraRentPaid:         data.hraRentPaid         != null ? data.hraRentPaid         : '',
                        isMetroCity:         data.isMetroCity         != null ? data.isMetroCity         : false,
                        nps80ccd:            data.nps80ccd            != null ? data.nps80ccd            : '',
                        homeLoanInterest24b: data.homeLoanInterest24b != null ? data.homeLoanInterest24b : '',
                        section80e:          data.section80e          != null ? data.section80e          : '',
                        otherDeductions:     data.otherDeductions     != null ? data.otherDeductions     : '',
                        employerNps80ccd2:   data.employerNps80ccd2   != null ? data.employerNps80ccd2   : '',
                    });
                }
            })
            .catch(() => {
                // A failed load used to silently leave the blank EMPTY_FORM in place,
                // which the employee could then save over their real saved declaration
                // without ever knowing the load failed — surface it instead.
                toast.error('Could not load your saved tax declaration. Your existing declaration may not be reflected below — please refresh before saving.', { duration: 8000 });
            });
    }, [employeeId, fy]);

    // ── The limit of each box (what the save enforces and the tax counts) ───────
    useEffect(() => {
        if (!employeeId) return;
        api.get(`/tax-declaration/${employeeId}/limits`)
            .then(r => {
                if (r.data?.limits) { setLimits(r.data.limits); setLimitBasis(r.data.salaryBased || {}); }
            })
            .catch(() => {});   // without them the page cannot show a limit; the save still refuses an amount above it
    }, [employeeId]);

    // Leaving the page must not leave a preview request waiting to fire (it would go out for a page that is gone).
    useEffect(() => () => { debouncedFetchRef.current?.cancel(); }, []);

    // ── Refresh the preview whenever the form changes ─────────────────────────
    // Typing waits for a pause (600 ms); a switch such as Metro City is a single deliberate click, so its preview is
    // requested at once - "Live Tax Preview updates immediately on toggle change".
    useEffect(() => {
        if (!employeeId) return;
        const shown = { ...form, regime: currentRegime };
        if (switchedRef.current) {
            switchedRef.current = false;
            debouncedFetchRef.current.cancel();
            fetchPreviewRef.current(shown, employeeId);
        } else {
            debouncedFetchRef.current(shown, employeeId);
        }
    }, [form, currentRegime, employeeId]);

    // ── Current regime, since when, and the timestamped history of every switch ─
    // The regime is not tied to a financial year, so this does not depend on `fy`.
    const fetchRegimeStatus = () => {
        if (!employeeId) return;
        api.get(`/tax-declaration/${employeeId}/regime-status`)
            .then(r => { if (r.data) setRegimeStatus(r.data); })
            .catch(() => {
                toast.error('Could not load your regime status.');
            });
    };
    useEffect(fetchRegimeStatus, [employeeId]);

    // ── My regime change requests — most recent one drives the banner ─────────
    const fetchMyRequest = () => {
        if (!employeeId) return;
        api.get('/employee/regime-change-requests')
            .then(r => {
                const list = r.data?.data;
                setMyRequest(Array.isArray(list) && list.length > 0 ? list[0] : null);
            })
            .catch(() => {});
    };
    useEffect(fetchMyRequest, [employeeId]);

    const handleCancelRequest = async () => {
        if (!myRequest) return;
        try {
            await api.delete(`/employee/regime-change-requests/${myRequest.id}`);
            toast.success('Request cancelled.');
            fetchMyRequest();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not cancel the request.');
        }
    };

    // ── Handlers ──────────────────────────────────────────────────────────────
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        if (type === 'checkbox') switchedRef.current = true;
        setForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
        setServerErrors(prev => {
            if (!(name in prev)) return prev;
            const { [name]: _edited, ...rest } = prev;
            return rest;
        });
    };

    const handleSave = async () => {
        if (!employeeId) return toast.error('Employee ID not found. Please log in again.');
        if (hasBadInput) { toast.error(INVALID_NUMBER_MSG); return; }
        // An amount above its limit (or negative) is not saved - and not quietly counted only up to the limit either. Say what is
        // wrong, take the employee to the first such box, and send nothing.
        const problems = amountErrors(form, currentRegime, limits, limitBasis);
        if (Object.keys(problems).length > 0) {
            toast.error(`${Object.values(problems).join(' ')} Nothing was saved.`, { duration: 9000 });
            const first = document.querySelector('[aria-invalid="true"]');
            first?.scrollIntoView?.({ block: 'center' });
            first?.focus?.();
            return;
        }
        setSaving(true);
        try {
            const payload = {
                financialYear:       fy,
                regime:              currentRegime,
                section80c:          amt(form.section80c),
                section80d:          amt(form.section80d),
                hraRentPaid:         amt(form.hraRentPaid),
                isMetroCity:         form.isMetroCity,
                nps80ccd:            amt(form.nps80ccd),
                homeLoanInterest24b: amt(form.homeLoanInterest24b),
                section80e:          amt(form.section80e),
                otherDeductions:     amt(form.otherDeductions),
                employerNps80ccd2:   amt(form.employerNps80ccd2),
            };
            const res = await api.put(`/tax-declaration/${employeeId}`, payload);
            setSaved(res.data);
            setServerErrors({});
            toast.success('Tax declaration saved successfully!');
        } catch (e) {
            // Surface the server's plain-language reason (e.g. the mid-year
            // regime lock, HTTP 409) instead of a generic failure. No response at all means
            // the request never reached the server (offline / dropped connection), so say so
            // instead of a vague "failed" (BUG-006). "Last saved" is only ever set on success
            // above, so a failure here can't advance it.
            const msg = e.response?.data?.message
                || (e.response ? 'Failed to save. Please try again.'
                               : 'Unable to save. Please check your connection and try again.');
            toast.error(msg, { duration: 9000 });
            // The server refused particular amounts (it knows a limit the page did not): show each next to its box.
            const refused = e.response?.status === 400 ? e.response.data?.errors : null;
            if (refused && typeof refused === 'object') setServerErrors(refused);
            // HR may have changed the regime while this page was open: re-read it (the typed amounts are left alone), so the
            // next save goes out under the regime the employee is on now.
            if (e.response?.status === 409) fetchRegimeStatus();
        } finally {
            setSaving(false);
        }
    };

    const isOld = currentRegime === 'OLD_REGIME';

    // What is wrong with the amounts now: the page's own check of what is in the boxes, else what the server refused earlier.
    const errors = useMemo(
        () => ({ ...serverErrors, ...amountErrors(form, currentRegime, limits, limitBasis) }),
        [serverErrors, form, currentRegime, limits, limitBasis]);
    const hasErrors = Object.keys(errors).length > 0;

    return (
        <div className={styles.page}>
            <div className={styles.pageHeader}>
                <h1 className={styles.pageTitle}>Tax Declaration</h1>
                <div className={styles.fyTag}>FY {fy}</div>
            </div>
            <p className={styles.pageSubtitle}>
                Declare your investments below. Your TDS will be calculated automatically during payroll using the
                regime HR has set for you.
            </p>

            <div className={styles.layout}>
                {/* ── Left: form ─────────────────────────────────────────────── */}
                <div className={styles.formCol}>

                    {/* Regime — HR-controlled; changes go through a request/approval flow */}
                    <section className={styles.section}>
                        <h2 className={styles.sectionTitle}>Your Tax Regime</h2>
                        <p className={styles.sectionNote}>
                            Your tax regime is set by HR, not chosen here. The New Regime has lower tax rates but no
                            HRA / 80C / 80D deductions; the Old Regime lets you claim those if your declared
                            investments make it cheaper. Want to switch? Send HR a request below, whenever you like —
                            once approved it applies from your next payroll run.
                        </p>
                        <div style={{
                            background: 'var(--color-canvas, #f8fafc)', border: '1px solid var(--color-hairline, #e2e8f0)',
                            borderRadius: 10, padding: '12px 16px', marginBottom: 14,
                            fontSize: 13, lineHeight: 1.6, color: 'var(--color-ink, #1f2937)',
                        }}>
                            {regimeStatus?.message || 'Loading your regime status…'}
                            {regimeStatus && (
                                <div data-testid="regime-since" style={{ marginTop: 4, fontWeight: 700 }}>
                                    {regimeSinceLine(regimeStatus.history, regimeStatus.regime,
                                        'No switch on record — the regime is as set up with your profile.')}
                                </div>
                            )}
                        </div>
                        <div className={styles.regimeRow}>
                            <RegimeCard regime="NEW_REGIME" selected={currentRegime === 'NEW_REGIME'} requestPending={myRequest?.status === 'PENDING'}
                                        onRequest={() => setRequestModalOpen(true)} />
                            <RegimeCard regime="OLD_REGIME" selected={currentRegime === 'OLD_REGIME'} requestPending={myRequest?.status === 'PENDING'}
                                        onRequest={() => setRequestModalOpen(true)} />
                        </div>

                        {myRequest?.status === 'PENDING' ? (
                            <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
                                marginTop: 14, background: 'var(--color-warning-light, #fef3c7)', border: '1px solid #f0c36d',
                                borderRadius: 10, padding: '12px 16px', fontSize: 13, lineHeight: 1.6, color: 'var(--color-ink, #1f2937)',
                            }}>
                                <span data-testid="regime-pending">
                                    ⏳ Your request to switch to the <strong>{myRequest.requestedRegime === 'OLD_REGIME' ? 'Old' : 'New'} Regime</strong>
                                    {myRequest.createdAt ? `, sent ${formatDateTimeIST(myRequest.createdAt)},` : ''} is waiting for HR's decision.
                                </span>
                                <button onClick={handleCancelRequest}
                                    style={{ background: 'none', border: '1px solid var(--color-hairline, #e2e8f0)', borderRadius: 8,
                                             padding: '6px 14px', cursor: 'pointer', fontWeight: 700, fontSize: 12.5, color: 'var(--color-ink, #1f2937)' }}>
                                    Cancel request
                                </button>
                            </div>
                        ) : (
                            <div style={{ marginTop: 14 }}>
                                {myRequest && (myRequest.status === 'REJECTED' || myRequest.status === 'APPROVED') && (
                                    <p data-testid="regime-last-request" style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--color-ink-muted, #64748b)', ...wrapText }}>
                                        Last request (to the {myRequest.requestedRegime === 'OLD_REGIME' ? 'Old' : 'New'} Regime
                                        {myRequest.createdAt ? `, sent ${formatDateTimeIST(myRequest.createdAt)}` : ''}):{' '}
                                        <strong>{myRequest.status === 'APPROVED' ? 'Approved' : 'Rejected'}</strong>
                                        {myRequest.reviewedAt ? ` on ${formatDateTimeIST(myRequest.reviewedAt)}` : ''}
                                        {myRequest.reviewedBy ? ` by ${myRequest.reviewedBy}` : ''}
                                        {myRequest.reviewNote ? ` — "${myRequest.reviewNote}"` : ''}
                                    </p>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setRequestModalOpen(true)}
                                    style={{
                                        padding: '9px 18px', borderRadius: 8, border: '1px solid var(--color-primary-hover, #1d4ed8)',
                                        background: 'var(--color-primary-light, #eff6ff)', color: 'var(--color-primary-hover, #1d4ed8)',
                                        fontWeight: 700, fontSize: 13, cursor: 'pointer',
                                    }}
                                >
                                    Request a regime change
                                </button>
                            </div>
                        )}

                        {/* Every switch, newest first, each with the moment it took effect (IST) */}
                        <div style={{ marginTop: 14 }}>
                            <button
                                type="button"
                                data-testid="regime-history-toggle"
                                onClick={() => setShowHistory(s => !s)}
                                aria-expanded={showHistory}
                                style={{
                                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                    fontSize: 12.5, fontWeight: 700, color: 'var(--color-primary-hover, #1d4ed8)',
                                }}
                            >
                                {showHistory ? '▾ Hide regime history' : '▸ Regime history'}
                            </button>
                            {showHistory && (
                                <div style={{ marginTop: 10 }}>
                                    <RegimeHistory history={regimeStatus?.history} />
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Old-regime investments */}
                    {isOld && (
                        <section className={styles.section}>
                            <h2 className={styles.sectionTitle}>Investment Declarations</h2>
                            <p className={styles.sectionNote}>
                                Declare your annual investments. Actual proofs required at year-end.
                            </p>

                            <div className={styles.fieldGroup}>
                                <h3 className={styles.groupLabel}>Section 80C (Annual{maxText(limits?.section80c)})</h3>
                                <div className={styles.fieldGrid}>
                                    <Field
                                        label="PPF / PF / ELSS / LIC / NSC / ULIP"
                                        name="section80c"
                                        value={form.section80c}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.section80c}
                                        error={errors.section80c}
                                        hint="Total of all 80C eligible investments"
                                    />
                                </div>
                            </div>

                            <div className={styles.fieldGroup}>
                                <h3 className={styles.groupLabel}>Section 80D — Health Insurance</h3>
                                <div className={styles.fieldGrid}>
                                    <Field
                                        label="Premium paid (self + family)"
                                        name="section80d"
                                        value={form.section80d}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.section80d}
                                        error={errors.section80d}
                                        hint={`Annual premium paid${maxText(limits?.section80d)}`}
                                    />
                                </div>
                            </div>

                            <div className={styles.fieldGroup}>
                                <h3 className={styles.groupLabel}>HRA Exemption</h3>
                                <div className={styles.fieldGrid}>
                                    <Field
                                        label="Monthly rent paid (₹)"
                                        name="hraRentPaid"
                                        value={form.hraRentPaid}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.hraRentPaid}
                                        error={errors.hraRentPaid}
                                        hint={`Actual monthly house rent you pay${limits?.hraRentPaid != null ? `, up to your monthly salary (${rupees(limits.hraRentPaid)})` : ''}`}
                                    />
                                </div>
                                <label className={styles.checkRow}>
                                    <input
                                        type="checkbox"
                                        name="isMetroCity"
                                        checked={form.isMetroCity}
                                        onChange={handleChange}
                                        className={styles.checkBox}
                                    />
                                    <span>I live in a metro city ({METRO_CITIES.join(', ')})</span>
                                </label>
                                <div className={styles.fieldHint} data-testid="hra-metro-hint">
                                    Your HRA exemption is the smallest of: the HRA you receive, rent paid minus 10% of
                                    basic, and 50% of basic (metro) or 40% of basic (non-metro). The metro setting only
                                    changes the result when that last limit is the smallest — at a lower rent your
                                    exemption is limited by the rent itself, so Monthly TDS stays the same.
                                </div>
                                {preview?.hraWorking && (
                                    <div className={styles.hraVerdict} data-testid="hra-metro-verdict">
                                        {hraMetroVerdict(preview.hraWorking)}
                                    </div>
                                )}
                            </div>

                            <div className={styles.fieldGroup}>
                                <h3 className={styles.groupLabel}>Other Deductions</h3>
                                <div className={styles.fieldGrid}>
                                    <Field
                                        label="NPS — Section 80CCD(1B)"
                                        name="nps80ccd"
                                        value={form.nps80ccd}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.nps80ccd}
                                        error={errors.nps80ccd}
                                        hint={`Additional NPS contribution${maxText(limits?.nps80ccd)}`}
                                    />
                                    <Field
                                        label="Home Loan Interest — 24(b)"
                                        name="homeLoanInterest24b"
                                        value={form.homeLoanInterest24b}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.homeLoanInterest24b}
                                        error={errors.homeLoanInterest24b}
                                        hint={`Annual interest paid on home loan${maxText(limits?.homeLoanInterest24b)}`}
                                    />
                                    <Field
                                        label="Education Loan Interest — 80E"
                                        name="section80e"
                                        value={form.section80e}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.section80e}
                                        error={errors.section80e}
                                        hint={limits
                                            ? (limits.section80e == null
                                                ? 'No upper limit'
                                                : limitBasis.section80e
                                                    ? `No legal limit - up to your yearly salary (${rupees(limits.section80e)})`
                                                    : `Annual interest paid on the education loan${maxText(limits.section80e)}`)
                                            : undefined}
                                    />
                                    <Field
                                        label="Other deductions"
                                        name="otherDeductions"
                                        value={form.otherDeductions}
                                        onChange={handleChange}
                                        onBadInput={onBadInput}
                                        max={limits?.otherDeductions}
                                        error={errors.otherDeductions}
                                        hint={limits?.otherDeductions != null ? `Up to your yearly salary (${rupees(limits.otherDeductions)})` : undefined}
                                    />
                                </div>
                            </div>
                        </section>
                    )}

                    {/* New-regime specific */}
                    {!isOld && (
                        <section className={styles.section}>
                            <h2 className={styles.sectionTitle}>Employer NPS Contribution</h2>
                            <p className={styles.sectionNote}>
                                Only 80CCD(2) (employer NPS contribution) is claimable under the new regime.
                            </p>
                            <div className={styles.fieldGrid}>
                                <Field
                                    label="Employer NPS contribution — 80CCD(2)"
                                    name="employerNps80ccd2"
                                    value={form.employerNps80ccd2}
                                    onChange={handleChange}
                                    onBadInput={onBadInput}
                                    max={limits?.employerNps80ccd2}
                                    error={errors.employerNps80ccd2}
                                    hint={limits?.employerNps80ccd2 != null
                                        ? `Up to 10% of your basic salary - for you, ₹${fmt(limits.employerNps80ccd2)} a year`
                                        : 'Up to 10% of your basic salary'}
                                />
                            </div>
                        </section>
                    )}

                    {hasErrors && (
                        <p className={styles.blockedNote} role="alert" data-testid="declaration-blocked">
                            Not saved yet - put right the amount{Object.keys(errors).length > 1 ? 's' : ''} marked in red above.
                        </p>
                    )}
                    <button
                        className={styles.saveBtn}
                        onClick={handleSave}
                        disabled={saving}
                    >
                        {saving ? 'Saving…' : 'Save Declaration'}
                    </button>

                    {saved && (
                        <p className={styles.savedNote}>
                            Last saved: {saved.updatedAt
                                ? formatDateTime(saved.updatedAt)
                                : '—'}
                        </p>
                    )}

                    {employeeId && <InvestmentProofsSection fy={fy} />}
                </div>

                {/* ── Right: live preview ────────────────────────────────────── */}
                <div className={styles.previewCol}>
                    <TaxPreview preview={preview} loading={previewLoading} />

                    <div className={styles.noteBox}>
                        <div className={styles.noteTitle}>How this works</div>
                        <ul className={styles.noteList}>
                            <li>Your declarations are saved here; your regime is set by HR.</li>
                            <li>To switch regimes, submit a request above at any time — HR approves or rejects it, and an approved switch applies from your next payroll run.</li>
                            <li>During payroll generation, TDS is auto-calculated using your regime and investments.</li>
                            <li>You can update deduction declarations any time during the financial year.</li>
                            <li>Actual proof of investments must be submitted to HR by March.</li>
                        </ul>
                    </div>
                </div>
            </div>

            {requestModalOpen && (
                <RequestRegimeChangeModal
                    currentRegime={currentRegime}
                    onClose={() => setRequestModalOpen(false)}
                    onSubmitted={fetchMyRequest}
                />
            )}
        </div>
    );
}

// ── Utilities ─────────────────────────────────────────────────────────────────
function num(v) { return parseFloat(v) || 0; }
// A negative figure is never sent to the live preview (BUG-002); the box shows an error and the save refuses it (amountErrors).
function amt(v) { return Math.max(0, num(v)); }

function debounce(fn, ms) {
    let timer;
    const debounced = (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
    debounced.cancel = () => clearTimeout(timer);
    return debounced;
}
