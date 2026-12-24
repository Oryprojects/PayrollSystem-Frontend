/**
 * The rule approvers work by (owner, 2026-12-22): interns and people in probation have no paid leave. `lines` names whose
 * leave was counted as LOP under it; `children` says what the reader should do about that.
 */
export default function PaidLeaveNotice({ lines = [], children, style }) {
  const flagged = lines.length > 0;
  return (
    <div role="note" style={{
      background: flagged ? 'var(--color-warning-light)' : 'var(--color-surface-page)',
      border: `1px solid ${flagged ? 'var(--color-brand-amber)' : 'var(--color-hairline)'}`,
      borderRadius: 8, padding: '12px 16px', marginBottom: 12, fontSize: 12.5,
      color: flagged ? 'var(--color-warning-text)' : 'var(--color-ink-muted)', lineHeight: 1.6, ...style,
    }}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>
        {flagged ? '⚠ ' : 'ℹ️ '}Probation and intern staff have no paid leave: any leave they take is LOP
      </div>
      {children && <div>{children}</div>}
      {flagged && (
        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
          {lines.map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}
    </div>
  );
}
