import React, { useState, useEffect, useCallback } from 'react';
import { C } from '../../../components/ui-kit';
import { AlertTriangle, MapPin } from 'lucide-react';

import SlabLadderEditor from './SlabLadderEditor';
import { cardSx, INR } from './tokens';
import { SectionHeader, TopRule, InheritedBanner } from './ui';
import { getProfessionalTax, saveProfessionalTaxSlabs, errorMessage } from './api';

/**
 * Professional tax — a state levy, so the ladder is Andhra Pradesh's and is reviewed
 * yearly rather than changed by a Finance Act.
 *
 * PT is charged as a flat rupee amount per band, not a percentage, which is the one way it
 * differs from the income-tax ladder. The editor is the same component; only the rate
 * column's meaning changes.
 */
const ProfessionalTaxDetail = ({ financialYear, onChanged }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setData(await getProfessionalTax(financialYear));
            setError(null);
        } catch (e) {
            setError(errorMessage(e, 'Could not load professional tax slabs.'));
        } finally {
            setLoading(false);
        }
    }, [financialYear]);

    useEffect(() => { load(); }, [load]);

    if (loading && !data) {
        return <div style={{ ...cardSx, height: 260, background: 'var(--color-surface-page)' }} />;
    }
    if (error && !data) {
        return (
            <div style={{ ...cardSx, padding: 22, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <AlertTriangle size={17} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: 2 }} />
                <div>
                    <div style={{ fontWeight: 700, color: C.text, marginBottom: 4 }}>Could not load</div>
                    <div style={{ fontSize: '0.85rem', color: C.muted }}>{error}</div>
                </div>
            </div>
        );
    }
    if (!data) return null;

    const locked = data.locked === true;
    const slabs = (data.slabs || []).map(s => ({
        min: Number(s.minSalary),
        max: s.maxSalary === null || s.maxSalary === undefined ? null : Number(s.maxSalary),
        rate: Number(s.monthlyPt),
    }));

    const save = async (rows, ack) => {
        await saveProfessionalTaxSlabs(financialYear, rows.map(r => ({
            minSalary: r.min,
            maxSalary: r.max,
            monthlyPt: r.rate,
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

            <div style={{ ...cardSx, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <MapPin size={15} style={{ color: C.blue, flexShrink: 0 }} />
                <span style={{ fontSize: '0.85rem', color: C.text }}>
                    <strong>{data.state}</strong> — professional tax is levied by the state, not the
                    Union, so this ladder changes with AP's own notifications. Ory Folks operates in
                    AP only, so there is one ladder to maintain.
                </span>
            </div>

            <SlabLadderEditor
                title={`Professional Tax Slabs — FY ${data.effectiveYear}`}
                subtitle="Charged as a flat monthly amount per salary band, not a percentage. The band a salary falls into decides the whole deduction."
                accent="var(--color-primary)"
                slabs={slabs}
                rateLabel="Monthly PT"
                rateSuffix="₹"
                rateMax={null}
                locked={locked}
                lockReason={data.lockReason}
                onSave={save}
                /* Editing already shows the monthly figure in the input, so only the derived
                   annual total is worth repeating beside it. */
                renderRate={(s, editing) => (
                    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
                        {!editing && <strong style={{ color: C.blue }}>{INR(s.rate)}</strong>}
                        <span style={{ fontSize: '0.75rem', color: C.faint }}>
                            {INR(Number(s.rate) * 12)}/year
                        </span>
                    </span>
                )}
            />

            <div style={cardSx}>
                <TopRule from="var(--color-success)" to="var(--color-primary)" />
                <SectionHeader title="How PT is applied" accent={C.green}
                    subtitle="Points worth knowing before changing the ladder above." />
                <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px 20px' }}>
                    {[
                        ['Charged on', 'Monthly gross salary — not basic, and not the annual figure.'],
                        ['Flat, not proportional', 'Everyone in a band pays the same rupee amount, so crossing a band boundary is a step change rather than a gradual one.'],
                        ['Deducted by the employer', 'Ory Folks withholds it and remits it to the state; the employee does not file it separately.'],
                        ['Reviewed yearly', 'AP has not revised these slabs recently, but the rates are notified by the state and should be reconfirmed each financial year.'],
                    ].map(([term, meaning]) => (
                        <div key={term} style={{ fontSize: '0.82rem', lineHeight: 1.55, color: C.muted }}>
                            <strong style={{ color: C.text }}>{term}</strong> — {meaning}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default ProfessionalTaxDetail;
