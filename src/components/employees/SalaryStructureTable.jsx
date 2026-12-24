import React from 'react';
import { computeSalaryStructure, ctcOptions } from '../../utils/salaryStructure';
import { useSalaryPolicy } from '../../utils/salaryPolicy';

const fmt = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;

const cell = { padding: '9px 14px', fontSize: 13, color: 'var(--color-ink)', borderBottom: '1px solid var(--color-hairline)' };
const num = { ...cell, textAlign: 'right', fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontVariantNumeric: 'tabular-nums' };
const head = { ...cell, fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' };
const headNum = { ...head, textAlign: 'right' };

const SectionRow = ({ children }) => (
  <tr>
    <td colSpan={3} style={{ padding: '8px 14px', fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', background: 'var(--color-success-light)', color: 'var(--color-success-text)', borderBottom: '1px solid var(--color-hairline)' }}>
      {children}
    </td>
  </tr>
);

/**
 * Salary Particulars + Company Contribution = CTC, under the company's rule: CTC = Monthly Gross + employer PF + ₹1,000 health
 * insurance. The employee's type and designation say whether PF applies (interns: only if Settings say so).
 */
export default function SalaryStructureTable({ monthlyGross, employmentType, designation }) {
  const policy = useSalaryPolicy();
  if (!monthlyGross) return null;
  const s = computeSalaryStructure(monthlyGross, ctcOptions(employmentType, designation, policy));

  return (
    <div style={{ border: '1px solid var(--color-hairline)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', minWidth: 480, borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: 'var(--color-warning-light)' }}>
            <th style={{ ...head, textAlign: 'left', color: 'var(--color-warning-text)' }}>Salary Particulars</th>
            <th style={{ ...headNum, color: 'var(--color-warning-text)' }}>Monthly</th>
            <th style={{ ...headNum, color: 'var(--color-warning-text)' }}>Yearly</th>
          </tr>
        </thead>
        <tbody>
          {s.particulars.map((p) => (
            <tr key={p.label}>
              <td style={cell}>{p.label}</td>
              <td style={num}>{fmt(p.monthly)}</td>
              <td style={num}>{fmt(p.monthly * 12)}</td>
            </tr>
          ))}
          <tr style={{ background: 'var(--color-success-light)' }}>
            <td style={{ ...cell, fontWeight: 700 }}>Total Salary</td>
            <td style={{ ...num, fontWeight: 700 }}>{fmt(s.totalSalary)}</td>
            <td style={{ ...num, fontWeight: 700 }}>{fmt(s.totalSalary * 12)}</td>
          </tr>

          <SectionRow>Company Contribution</SectionRow>
          {s.contributions.map((c) => (
            <tr key={c.label}>
              <td style={cell}>{c.label}</td>
              <td style={num}>{fmt(c.monthly)}</td>
              <td style={num}>{fmt(c.monthly * 12)}</td>
            </tr>
          ))}
          <tr style={{ background: 'var(--color-warning-light)' }}>
            <td style={{ ...cell, fontWeight: 700 }}>Total Contribution</td>
            <td style={{ ...num, fontWeight: 700 }}>{fmt(s.totalContribution)}</td>
            <td style={{ ...num, fontWeight: 700 }}>{fmt(s.totalContribution * 12)}</td>
          </tr>

          <tr style={{ background: 'var(--color-success-light)' }}>
            <td style={{ ...cell, fontWeight: 800, fontSize: 14, borderBottom: 'none' }}>
              CTC (Total Employer Cost)
              <span style={{ display: 'block', fontWeight: 700, fontSize: 11, color: 'var(--color-success-text)', marginTop: 2 }}>{s.ctcLpaLabel}</span>
            </td>
            <td style={{ ...num, fontWeight: 800, fontSize: 14, borderBottom: 'none' }}>{fmt(s.grossCtc)}</td>
            <td style={{ ...num, fontWeight: 800, fontSize: 14, borderBottom: 'none' }}>{fmt(s.grossCtcAnnual)}</td>
          </tr>
        </tbody>
      </table>
      </div>
      <div style={{ padding: '8px 14px', fontSize: 11, color: 'var(--color-ink-muted)', borderTop: '1px solid var(--color-hairline)' }}>
        CTC = Total Salary (the Monthly Gross) + Company Contribution. Employer PF and health insurance are paid by the company on top of the gross; they are never deducted from the employee's pay.
      </div>
    </div>
  );
}
