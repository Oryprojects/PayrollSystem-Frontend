import React from 'react';
import { Link } from 'react-router-dom';
import { C } from '../../../components/ui-kit';
import { PiggyBank, ExternalLink } from 'lucide-react';
import { cardSx, cellTh, cellTd, moneyTd, LABEL, INR, MONO } from './tokens';
import { SectionHeader, TopRule } from './ui';

/**
 * Provident fund.
 *
 * Not editable here, and that is a deliberate distinction rather than an omission: the 12%
 * rate and the ₹15,000 wage ceiling are set by the EPF Act, but OFPS applies them through a
 * fixed rule with no per-employee variation, so there is no ladder to maintain. If the
 * ceiling moves, it moves in one place in the engine — not in a table an admin edits.
 *
 * The salary split that decides Basic (and therefore the PF base) is company policy, not a
 * statutory rate, so it lives in Settings. That boundary is the whole organising rule of
 * this feature: a rate Parliament sets belongs in Taxes, a choice Ory Folks makes belongs
 * in Settings.
 */
const ProvidentFundDetail = ({ pf }) => {
    const ratePct = Number(pf?.employeeRatePct ?? 12);
    const cap = Number(pf?.monthlyCap ?? 1800);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={cardSx}>
                <TopRule from="var(--color-success)" to="var(--color-primary)" />
                <SectionHeader
                    icon={PiggyBank} title="Provident Fund — contribution rates" accent={C.green}
                    subtitle="A retirement saving, not a tax: the money is the employee's, held in their EPF account. It still reduces take-home pay, so it appears on the payslip beside the taxes."
                />
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr>
                                <th style={cellTh}>Contribution</th>
                                <th style={cellTh}>Rate</th>
                                <th style={cellTh}>Monthly cap</th>
                                <th style={cellTh}>Effect on net pay</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td style={cellTd}>Employee</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{ratePct}% of Basic</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{INR(cap)}</td>
                                <td style={{ ...cellTd, color: C.muted, fontSize: '0.82rem' }}>Deducted</td>
                            </tr>
                            <tr style={{ background: 'var(--color-surface-page)' }}>
                                <td style={cellTd}>Employer</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{ratePct}% of Basic</td>
                                <td style={{ ...moneyTd, fontWeight: 700 }}>{INR(cap)}</td>
                                <td style={{ ...cellTd, color: C.muted, fontSize: '0.82rem' }}>
                                    Not deducted — tracked for reporting only
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div style={{ padding: '14px 22px', fontSize: '0.83rem', color: C.muted, lineHeight: 1.55 }}>
                    {pf?.basisNote || `${ratePct}% of Basic, capped at the ₹15,000 statutory wage ceiling`} —
                    so the deduction is <strong style={{ color: C.text, fontFamily: MONO }}>
                        min({ratePct}% × Basic, {INR(cap)})
                    </strong> and never exceeds {INR(cap)} however high the salary.
                </div>
            </div>

            <div style={cardSx}>
                <TopRule from="var(--color-primary)" />
                <SectionHeader title="Why this is not editable here" accent={C.blue}
                    subtitle="The two things that decide a PF deduction live in different places, on purpose." />
                <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px 20px' }}>
                    <div>
                        <div style={{ ...LABEL, marginBottom: 5 }}>The rate — statutory</div>
                        <p style={{ margin: 0, fontSize: '0.83rem', color: C.muted, lineHeight: 1.55 }}>
                            {ratePct}% and the {INR(cap)} ceiling come from the EPF Act. There is no ladder
                            and no per-employee variation, so there is nothing to configure — a change to the
                            Act is a change to the engine.
                        </p>
                    </div>
                    <div>
                        <div style={{ ...LABEL, marginBottom: 5 }}>The base — company policy</div>
                        <p style={{ margin: '0 0 10px', fontSize: '0.83rem', color: C.muted, lineHeight: 1.55 }}>
                            PF is charged on Basic, and Basic is 40% of gross because Ory Folks decided so.
                            That split is a company choice, so it is configured in Settings.
                        </p>
                        <Link
                            to="/admin/settings"
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                fontSize: '0.79rem', fontWeight: 700, color: C.blue, textDecoration: 'none',
                            }}
                        >
                            Salary structure in Settings <ExternalLink size={12} />
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProvidentFundDetail;
