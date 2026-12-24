import React from 'react';
import { Link } from 'react-router-dom';
import { C } from '../../../components/ui-kit';
import { HeartPulse, ExternalLink, PowerOff } from 'lucide-react';
import { cardSx, cellTh, cellTd, moneyTd, LABEL, INR } from './tokens';
import { SectionHeader, TopRule } from './ui';

/**
 * Employees' State Insurance.
 *
 * The distinction this page exists to preserve: ESI is **off by a company policy flag**,
 * not **set to a rate of zero**. Those are different facts and collapsing them loses
 * information. The rates below are real and statutory; the deduction is disabled. If the
 * flag were flipped tomorrow, these are the numbers that would apply — which is why they
 * are shown rather than blanked.
 *
 * A payslip still prints an ESI row at ₹0.00 for the same reason: a missing row reads as
 * an oversight, a zero row reads as a decision.
 */
const EsiDetail = ({ esi }) => {
    const enabled = !!esi?.enabled;
    const employeePct = Number(esi?.employeeRatePct ?? 0.75);
    const employerPct = Number(esi?.employerRatePct ?? 3.25);
    const eligibility = Number(esi?.eligibilityGross ?? 21000);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* The status, stated before any rate — so the rates below are read in context. */}
            <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 11,
                background: enabled
                    ? 'color-mix(in srgb, var(--color-success) 8%, transparent)'
                    : 'var(--color-surface-page)',
                border: `1px solid ${enabled
                    ? 'color-mix(in srgb, var(--color-success) 28%, transparent)'
                    : C.border}`,
                borderRadius: 12, padding: '14px 18px',
            }}>
                {enabled
                    ? <HeartPulse size={17} style={{ color: C.green, flexShrink: 0, marginTop: 1 }} />
                    : <PowerOff size={17} style={{ color: C.faint, flexShrink: 0, marginTop: 1 }} />}
                <div>
                    <div style={{ fontWeight: 800, color: C.text, fontSize: '0.95rem', marginBottom: 3 }}>
                        {enabled ? 'ESI is being deducted' : '₹0 — disabled by company policy'}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: C.muted, lineHeight: 1.55 }}>
                        {esi?.note || (enabled
                            ? 'ESI is deducted per the rates below.'
                            : 'Not deducted — disabled by company policy. Payslips show ESI ₹0.00.')}
                        {!enabled && ' The rates below are the statutory ones and are what would apply if the policy were switched on — they are not zero.'}
                    </p>
                </div>
            </div>

            <div style={cardSx}>
                <TopRule from="var(--color-primary)" />
                <SectionHeader
                    icon={HeartPulse} title="ESI — statutory rates" accent={C.blue}
                    subtitle="A state health-insurance scheme for lower-paid employees, funded by both sides. Charged on gross salary, and only below the eligibility threshold."
                />
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr>
                                <th style={cellTh}>Contribution</th>
                                <th style={cellTh}>Statutory rate</th>
                                <th style={cellTh}>Currently applied</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td style={cellTd}>Employee</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{employeePct}% of gross</td>
                                <td style={{ ...moneyTd, fontWeight: 700, color: enabled ? C.green : C.faint }}>
                                    {enabled ? `${employeePct}%` : '₹0.00 — off'}
                                </td>
                            </tr>
                            <tr style={{ background: 'var(--color-surface-page)' }}>
                                <td style={cellTd}>Employer</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{employerPct}% of gross</td>
                                <td style={{ ...moneyTd, fontWeight: 700, color: enabled ? C.green : C.faint }}>
                                    {enabled ? `${employerPct}%` : '₹0.00 — off'}
                                </td>
                            </tr>
                            <tr>
                                <td style={cellTd}>Eligibility ceiling</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{INR(eligibility)} gross/month</td>
                                <td style={{ ...cellTd, color: C.muted, fontSize: '0.82rem' }}>
                                    Above this, ESI never applies — even when enabled
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <div style={cardSx}>
                <TopRule from="var(--color-brand-amber)" to="var(--color-primary)" />
                <SectionHeader title="Turning ESI on or off" accent={C.amber}
                    subtitle="The rates are statutory and live here; the on/off switch is a company decision and lives in Settings." />
                <div style={{ padding: '16px 22px' }}>
                    <p style={{ margin: '0 0 12px', fontSize: '0.83rem', color: C.muted, lineHeight: 1.55, maxWidth: '70ch' }}>
                        <strong style={{ color: C.text }}>Rates are not the switch.</strong> Setting these
                        percentages to zero would look like the same thing and would not be: it would
                        destroy the statutory figures and leave nothing to switch back on. The engine keeps
                        the real rates and short-circuits the deduction to zero while the policy flag is off.
                    </p>
                    <Link
                        to="/admin/settings"
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            fontSize: '0.79rem', fontWeight: 700, color: C.blue, textDecoration: 'none',
                        }}
                    >
                        ESI policy switch in Settings <ExternalLink size={12} />
                    </Link>
                    <div style={{ ...LABEL, marginTop: 16, marginBottom: 5 }}>Why it is off at Ory Folks</div>
                    <p style={{ margin: 0, fontSize: '0.83rem', color: C.muted, lineHeight: 1.55, maxWidth: '70ch' }}>
                        Every salary is above the {INR(eligibility)} eligibility ceiling, so no employee would
                        qualify even with the scheme enabled. Reconfirm this if entry-level pay is ever set
                        below that figure.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default EsiDetail;
