import React from 'react';
import { C } from '../../../components/ui-kit';
import { Lock, Info } from 'lucide-react';
import { LABEL, inputSx, MONO } from './tokens';

/** Card header: icon, title, optional subtitle, optional right-hand controls. */
export const SectionHeader = ({ icon: Icon, title, subtitle, accent = C.blue, right }) => (
    <div style={{
        padding: '16px 22px 14px',
        borderBottom: `1px solid ${C.border}`,
        background: 'var(--color-surface-page)',
    }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {Icon && (
                    <span style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                        background: `color-mix(in srgb, ${accent} 12%, transparent)`,
                    }}>
                        <Icon size={14} color={accent} />
                    </span>
                )}
                <span style={{ ...LABEL, color: C.text, fontSize: '0.78rem', letterSpacing: '0.06em' }}>
                    {title}
                </span>
            </div>
            {right}
        </div>
        {subtitle && (
            <p style={{ margin: '8px 0 0 36px', fontSize: '0.8rem', color: C.muted, lineHeight: 1.55, maxWidth: '68ch' }}>
                {subtitle}
            </p>
        )}
    </div>
);

/** Coloured top rule that gives each card its identity. */
export const TopRule = ({ from, to = 'var(--color-brand-amber)' }) => (
    <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 3,
        background: `linear-gradient(90deg, ${from} 0%, ${to} 100%)`,
    }} />
);

/**
 * Shown when a financial year can no longer be edited.
 *
 * Carries the server's own reason rather than a generic "locked" — it names the payroll
 * runs already paid under these rates, which is what makes the refusal understandable
 * instead of arbitrary.
 */
export const LockedBanner = ({ reason }) => (
    <div style={{
        display: 'flex', alignItems: 'flex-start', gap: 10,
        background: 'color-mix(in srgb, var(--color-brand-amber) 10%, transparent)',
        border: '1px solid color-mix(in srgb, var(--color-brand-amber) 32%, transparent)',
        borderRadius: 10, padding: '11px 16px',
        fontSize: '0.83rem', color: C.text, lineHeight: 1.55,
    }}>
        <Lock size={15} style={{ color: C.amberDeep, flexShrink: 0, marginTop: 2 }} />
        <span>{reason}</span>
    </div>
);

/**
 * Shown when the selected year has no rates of its own and is running on an earlier
 * year's. Saying so matters: the figures are real and are what payroll applies, but they
 * are not this year's decisions, and an admin who edits them is creating this year's
 * ladder rather than changing the one on screen.
 */
export const InheritedBanner = ({ selectedYear, effectiveYear }) => (
    <div style={{
        display: 'flex', alignItems: 'flex-start', gap: 10,
        background: `color-mix(in srgb, ${C.blue} 6%, transparent)`,
        border: `1px solid color-mix(in srgb, ${C.blue} 25%, transparent)`,
        borderRadius: 10, padding: '11px 16px',
        fontSize: '0.83rem', color: C.text, lineHeight: 1.55,
    }}>
        <Info size={15} style={{ color: C.blue, flexShrink: 0, marginTop: 2 }} />
        <span>
            <strong>FY {selectedYear} has no rates of its own yet.</strong>{' '}
            These are FY {effectiveYear}'s figures, carried forward — and they are what payroll
            applies right now. Saving any change here creates FY {selectedYear}'s own rates and
            leaves FY {effectiveYear} untouched.
        </span>
    </div>
);

/**
 * An amount field that reads as money without saying the number twice.
 *
 * ₹4,00,000 and ₹40,00,000 differ by one character, and this is the table that sets
 * everyone's tax, so the digits have to be grouped. An earlier version echoed the formatted
 * value on a second line under the input — which showed the same number twice, doubled every
 * row's height, and read as clutter rather than help.
 *
 * Instead the field itself formats, but only while it is NOT focused. Reformatting under a
 * live cursor is what makes grouped inputs jump around mid-word; leaving the digits bare
 * while typing and grouping them on blur gives a readable value at rest with no cursor
 * games. `type="text"` rather than `number` — number spinners are noise on a rupee amount,
 * and they cannot render a grouped value anyway.
 */
export const MoneyInput = ({ value, onChange, placeholder, ariaLabel, maxWidth = 170 }) => {
    const [focused, setFocused] = React.useState(false);

    const raw = value === null || value === undefined ? '' : String(value);
    const n = raw === '' ? null : Number(raw.replace(/,/g, ''));
    const grouped = n !== null && Number.isFinite(n)
        ? n.toLocaleString('en-IN')
        : raw;

    return (
        <div style={{ position: 'relative', maxWidth }}>
            <span style={{
                position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                fontSize: '0.8rem', color: C.faint, pointerEvents: 'none',
            }}>
                ₹
            </span>
            <input
                type="text"
                inputMode="numeric"
                value={focused ? raw : grouped}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                // Strip grouping before it reaches state, so what is stored is always a plain
                // number — "4,00,000" through parseFloat would otherwise become 4.
                onChange={e => onChange({ target: { value: e.target.value.replace(/[^\d.]/g, '') } })}
                placeholder={placeholder}
                aria-label={ariaLabel}
                style={{ ...inputSx, paddingLeft: 21, textAlign: 'right', paddingRight: 11 }}
            />
        </div>
    );
};

export const Hint = ({ children }) => (
    <p style={{ fontSize: '0.75rem', color: C.faint, margin: '6px 0 0', lineHeight: 1.5 }}>
        {children}
    </p>
);
