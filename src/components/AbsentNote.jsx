// "Absent" pairs with "Present", but in this payroll an absent day is approved paid leave (HRMS code A): it is paid,
// it is NOT loss of pay, and only LOP days reduce pay (BUG-008). One note, one wording, on every screen that shows it.
export const ABSENT_NOTE = 'Absent = approved paid leave (HRMS code A). It is paid — not loss of pay. Only LOP days reduce pay.';

export default function AbsentNote({ style }) {
  return (
    <div data-testid="absent-note"
      style={{ fontSize: '0.72rem', lineHeight: 1.4, color: 'var(--color-ink-muted, #6b7280)', marginTop: 6, ...style }}>
      {ABSENT_NOTE}
    </div>
  );
}
