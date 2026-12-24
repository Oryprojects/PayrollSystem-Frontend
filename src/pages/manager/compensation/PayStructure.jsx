import { C } from '../../../components/ui-kit';
import { typesOfKind } from '../../../utils/compensation';
import { card, hint } from './styles';

/**
 * What a manager can ask for, from the company's pay structure: each pay type with its least and most and how many times a year one
 * person can have it. Read-only here (Admin keeps it in Settings). Folded away by default; the forms already say the range for the
 * pay type chosen, so this is for looking at the whole picture.
 *
 * @param kinds the kinds of pay this screen is about, in the order they are listed
 */
export default function PayStructure({ structure, kinds }) {
  if (!structure) return null;
  const rows = kinds.flatMap((k) => typesOfKind(structure, k));
  if (!rows.length) return null;
  const cell = { padding: '8px 10px', borderBottom: `1px solid ${C.border}`, verticalAlign: 'top', fontSize: '0.85rem' };
  const head = { ...cell, fontSize: '0.74rem', fontWeight: 700, color: C.muted, textAlign: 'left', whiteSpace: 'nowrap' };
  return (
    <details data-testid="pay-structure" style={{ ...card, padding: '12px 18px' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700, color: C.text, fontSize: '0.92rem' }}>
        Pay structure: what you can ask for, and how often
      </summary>
      <div style={{ overflowX: 'auto', marginTop: 10 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
          <thead>
            <tr><th style={head}>Pay type</th><th style={head}>Amount</th><th style={head}>How often</th></tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.code} data-testid={`structure-${t.code}`}>
                <td style={cell}>
                  <div style={{ fontWeight: 600, color: C.text }}>{t.label}</div>
                  {t.note && <div style={{ ...hint, marginTop: 2 }}>{t.note}</div>}
                </td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>{t.rangeText}</td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>{t.limitText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ ...hint, marginTop: 10 }}>
        A year is April to March, counted by the pay month a request is for. Every request goes to HR for approval, whatever its size.
        {!structure.reviewed && ' These are the starting figures for an IT company; your Admin has not adopted them as the company’s own yet.'}
      </p>
    </details>
  );
}

