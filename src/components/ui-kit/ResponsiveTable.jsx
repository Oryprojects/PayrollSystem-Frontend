import React from 'react';
import { useBreakpoint } from '../../hooks/useBreakpoint';

/**
 * ResponsiveTable — a horizontal-scroll container that keeps wide content
 * (tables, register grids) from breaking the mobile viewport. Opt-in: wrap any
 * wide block in it. `mode='scroll'` (default) enables horizontal scrolling;
 * `mode='none'` is a passthrough.
 */
export function ResponsiveTable({ children, mode = 'scroll' }) {
  return (
    <div
      style={{
        width: '100%',
        overflowX: mode === 'scroll' ? 'auto' : 'visible',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {children}
    </div>
  );
}

/**
 * DataTable — one component, two layouts:
 *   • Desktop / tablet: a real <table> (wrapped in ResponsiveTable for safety).
 *   • Mobile (< 640): each row becomes a stacked label → value card.
 *
 * Props:
 *   columns  : [{ key, label, render? }]  — render(row) overrides row[key].
 *   rows     : object[]
 *   keyField : unique row key (default 'id'); falls back to index.
 *   rowStyle : style object OR (row) => style object, applied per <tr>/card.
 *   emptyText: shown when rows is empty.
 *
 * Colors use var(--color-*) tokens only, so it inherits the active role world.
 */
export function DataTable({
  columns,
  rows,
  keyField = 'id',
  rowStyle,
  emptyText = 'No data.',
}) {
  const { isMobile } = useBreakpoint();

  const resolveRowStyle = (row) =>
    typeof rowStyle === 'function' ? rowStyle(row) : rowStyle;
  const cellValue = (col, row) => (col.render ? col.render(row) : row[col.key]);

  if (!rows || rows.length === 0) {
    return (
      <div
        style={{
          padding: '24px',
          textAlign: 'center',
          color: 'var(--color-ink-muted)',
          fontSize: '0.9rem',
        }}
      >
        {emptyText}
      </div>
    );
  }

  // ── Mobile: stacked label → value cards ──────────────────────────────────
  if (isMobile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.map((row, i) => (
          <div
            key={row[keyField] ?? i}
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 12,
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              ...resolveRowStyle(row),
            }}
          >
            {columns.map((col) => (
              <div
                key={col.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  gap: 12,
                }}
              >
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: 'var(--color-ink-muted)',
                    flexShrink: 0,
                  }}
                >
                  {col.label}
                </span>
                <span
                  style={{
                    fontSize: '0.88rem',
                    color: 'var(--color-ink)',
                    textAlign: 'right',
                    minWidth: 0,
                    wordBreak: 'break-word',
                  }}
                >
                  {cellValue(col, row)}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  // ── Desktop / tablet: a real table, kept scroll-safe ─────────────────────
  return (
    <ResponsiveTable mode="scroll">
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{
                  textAlign: 'left',
                  padding: '10px 14px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--color-ink-muted)',
                  background: 'var(--color-surface-page)',
                  borderBottom: '1px solid var(--color-hairline)',
                  whiteSpace: 'nowrap',
                }}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row[keyField] ?? i} style={resolveRowStyle(row)}>
              {columns.map((col) => (
                <td
                  key={col.key}
                  style={{
                    padding: '10px 14px',
                    fontSize: '0.88rem',
                    color: 'var(--color-ink)',
                    borderBottom: '1px solid var(--color-hairline)',
                  }}
                >
                  {cellValue(col, row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ResponsiveTable>
  );
}

export default ResponsiveTable;
