import React, { useState, useEffect, useCallback } from 'react';
import { C } from '../../../components/ui-kit';
import { History, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { cardSx, cellTh, cellTd, LABEL, MONO } from './tokens';
import { SectionHeader, TopRule } from './ui';
import { getHistory, errorMessage } from './api';
import { formatDateTime } from '../../../utils/dateTime';

/**
 * Who changed which rate, and when.
 *
 * The audit row carries a before→after diff rather than "slabs updated", because the only
 * question anyone asks after the fact is what actually changed — a bare event name sends
 * them to the database to find out.
 */

const ACTION_LABELS = {
    INCOME_TAX_SLABS_UPDATED: 'Income tax slabs',
    INCOME_TAX_RULES_UPDATED: 'Income tax rules',
    PT_SLABS_UPDATED: 'Professional tax slabs',
    DEFAULT_REGIME_CHANGED: 'Default regime',
};

const ACTION_TONES = {
    INCOME_TAX_SLABS_UPDATED: 'var(--color-primary)',
    INCOME_TAX_RULES_UPDATED: 'var(--color-primary)',
    PT_SLABS_UPDATED: 'var(--color-brand-amber)',
    DEFAULT_REGIME_CHANGED: 'var(--color-success)',
};

const ChangeHistory = ({ refreshKey }) => {
    const [rows, setRows] = useState([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setRows(await getHistory() || []);
            setError(null);
        } catch (e) {
            setError(errorMessage(e, 'Could not load the change history.'));
        } finally {
            setLoading(false);
        }
    }, []);

    // Load when first opened, and again whenever a save elsewhere on the page bumps the key.
    useEffect(() => {
        if (open) load();
    }, [open, refreshKey, load]);

    return (
        <div style={cardSx}>
            <TopRule from="var(--color-primary)" to="var(--color-success)" />
            <button
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0 }}
            >
                <SectionHeader
                    icon={History} title="Change History" accent={C.blue}
                    subtitle="Every edit to a statutory rate, most recent first."
                    right={open ? <ChevronUp size={16} color={C.faint} /> : <ChevronDown size={16} color={C.faint} />}
                />
            </button>

            {open && (
                <>
                    {loading && !rows.length && (
                        <div style={{ padding: '18px 22px', fontSize: '0.85rem', color: C.muted }}>
                            Loading history…
                        </div>
                    )}

                    {error && (
                        <div style={{
                            margin: '14px 22px', padding: '10px 14px', borderRadius: 10, fontSize: '0.83rem',
                            background: 'color-mix(in srgb, var(--color-danger) 8%, transparent)',
                            border: '1px solid color-mix(in srgb, var(--color-danger) 25%, transparent)',
                            color: C.text,
                        }}>
                            {error}
                        </div>
                    )}

                    {!loading && !error && !rows.length && (
                        <div style={{ padding: '26px 22px', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: C.text, marginBottom: 5 }}>
                                No rate changes recorded yet
                            </div>
                            <p style={{ margin: 0, fontSize: '0.82rem', color: C.muted, lineHeight: 1.55 }}>
                                Edits made from this page are logged here with the before and after figures.
                                Rates seeded by a migration do not appear — they were never edited.
                            </p>
                        </div>
                    )}

                    {!!rows.length && (
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', minWidth: 620, borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr>
                                        <th style={cellTh}>When</th>
                                        <th style={cellTh}>Who</th>
                                        <th style={cellTh}>What</th>
                                        <th style={cellTh}>Change</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r, i) => (
                                        <tr key={r.id ?? i} style={{ background: i % 2 === 0 ? 'transparent' : 'var(--color-surface-page)' }}>
                                            <td style={{ ...cellTd, whiteSpace: 'nowrap', fontFamily: MONO, fontSize: '0.79rem', color: C.muted }}>
                                                {r.timestamp ? formatDateTime(r.timestamp, {
                                                    day: '2-digit', month: 'short', year: 'numeric',
                                                    hour: '2-digit', minute: '2-digit',
                                                }) : '—'}
                                            </td>
                                            <td style={{ ...cellTd, whiteSpace: 'nowrap', fontWeight: 600 }}>{r.username}</td>
                                            <td style={{ ...cellTd, whiteSpace: 'nowrap' }}>
                                                <span style={{
                                                    display: 'inline-block', padding: '2px 9px', borderRadius: 99,
                                                    fontSize: '0.71rem', fontWeight: 700,
                                                    color: ACTION_TONES[r.action] || C.blue,
                                                    background: `color-mix(in srgb, ${ACTION_TONES[r.action] || C.blue} 12%, transparent)`,
                                                }}>
                                                    {ACTION_LABELS[r.action] || r.action}
                                                </span>
                                            </td>
                                            <td style={{ ...cellTd, fontSize: '0.8rem', color: C.muted, lineHeight: 1.5, minWidth: 260 }}>
                                                {r.details}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div style={{ padding: '12px 22px', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <button
                            onClick={load} disabled={loading}
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                padding: '6px 12px', borderRadius: 8, cursor: loading ? 'wait' : 'pointer',
                                border: `1px solid ${C.border}`, background: C.white,
                                color: C.textMid, fontSize: '0.76rem', fontWeight: 700,
                            }}
                        >
                            <RefreshCw size={12} /> Refresh
                        </button>
                        <span style={{ ...LABEL, color: C.faint, textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>
                            Showing the 50 most recent changes.
                        </span>
                    </div>
                </>
            )}
        </div>
    );
};

export default ChangeHistory;
