import { NOTE_MAX_LENGTH } from '../../utils/textLimits';

/**
 * A textarea for a note / reason with a hard length limit and a live "n / 500" counter. `onChange` receives the text.
 * The browser stops typing at the limit and trims anything pasted past it; the server enforces the same limit.
 */
export default function NoteField({
  value, onChange, maxLength = NOTE_MAX_LENGTH, rows = 3, placeholder, style, id, autoFocus, disabled, 'aria-label': ariaLabel,
}) {
  const len = value.length;
  const nearLimit = len >= maxLength * 0.9;
  return (
    <div>
      <textarea
        id={id}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        rows={rows}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{ ...style, marginBottom: 4, overflowWrap: 'anywhere' }}
      />
      <div
        data-testid="note-counter"
        aria-live="polite"
        style={{ textAlign: 'right', fontSize: 11.5, marginBottom: 12, color: nearLimit ? 'var(--color-brand-amber-deep, #b45309)' : 'var(--color-ink-muted, #64748b)' }}
      >
        {len} / {maxLength}{len >= maxLength ? ' - limit reached' : ''}
      </div>
    </div>
  );
}
