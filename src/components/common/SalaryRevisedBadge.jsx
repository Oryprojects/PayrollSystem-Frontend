import { REVISED_ROW_BG, salaryRevisedDetail, salaryRevisedText } from '../../utils/salaryRevised';

/** The note an employee sees on the payslip of that month: it says plainly that this is the first month on the new pay. */
export function SalaryRevisedNote({ revised }) {
  if (!revised) return null;
  return (
    <div
      role="note" data-testid="salary-revised-note"
      style={{ background: REVISED_ROW_BG, border: '1px solid #F6D58E', color: '#78350F', borderRadius: 12, padding: '12px 16px',
               margin: '0 0 18px', fontSize: '0.88rem', lineHeight: 1.5 }}
    >
      <b>{revised.conversion ? 'You are now a Full-Time employee.' : 'Your salary was revised.'}</b>{' '}
      This is the first payslip on your new pay. {salaryRevisedDetail(revised)}.
    </div>
  );
}

/**
 * Marks the first month calculated on a revised salary: a raise HR approved, or an intern moved to Full-Time. Shown for that month
 * only (the server sends nothing for any other), to Admin in the payroll register and to the employee on their payslip.
 */
export default function SalaryRevisedBadge({ revised, block = false }) {
  if (!revised) return null;
  const text = salaryRevisedText(revised);
  return (
    <span
      data-testid="salary-revised" title={text}
      style={{
        display: block ? 'flex' : 'inline-flex', width: block ? 'fit-content' : undefined, alignItems: 'center', gap: 5,
        marginTop: block ? 4 : 0, padding: '2px 9px', borderRadius: 9999, background: '#FEF3D7', color: '#78350F',
        border: '1px solid #F6D58E', fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap',
      }}
    >
      <span aria-hidden="true">★</span>
      {revised.conversion ? 'Now Full-Time' : 'Salary revised'}
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>. {text}</span>
    </span>
  );
}
