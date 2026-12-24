import { wrapText } from '../../utils/textLimits';
import { formatDateTimeIST } from '../../utils/dateTime';
import { regimeWord, SOURCE_LABEL } from './regimeHelpers';

/**
 * The timestamped trail of an employee's tax regime switches, newest first. The regime is a standing choice, not a
 * per-financial-year one, so this list is not grouped or filtered by year: every switch shows when it took effect
 * (in IST, with the zone written out), what it changed, who made it, and why.
 */

export default function RegimeHistory({ history }) {
  const rows = Array.isArray(history) ? history : [];

  if (rows.length === 0) {
    return (
      <p data-testid="regime-history-empty" style={{ margin: 0, fontSize: 12.5, color: 'var(--color-ink-muted, #64748b)' }}>
        No regime switch on record yet — the regime is as it was set up with the profile.
      </p>
    );
  }

  return (
    <ul data-testid="regime-history" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
      {rows.map((h) => (
        <li key={h.id} style={{
          border: '1px solid var(--color-hairline, #e2e8f0)', borderRadius: 10, padding: '9px 12px',
          fontSize: 12.5, lineHeight: 1.55, color: 'var(--color-ink, #1f2937)',
        }}>
          <div style={{ fontWeight: 700 }}>{formatDateTimeIST(h.changedAt) || '—'}</div>
          <div>
            {regimeWord(h.fromRegime)} → {regimeWord(h.toRegime)}
            <span style={{ color: 'var(--color-ink-muted, #64748b)' }}>
              {' · '}{SOURCE_LABEL[h.source] || h.source}{h.changedBy ? ` · by ${h.changedBy}` : ''}
            </span>
          </div>
          {h.reason ? <div style={{ color: 'var(--color-ink-muted, #64748b)', ...wrapText }}>Reason: {h.reason}</div> : null}
          {h.note ? <div style={{ color: 'var(--color-ink-muted, #64748b)', ...wrapText }}>HR note: {h.note}</div> : null}
        </li>
      ))}
    </ul>
  );
}
