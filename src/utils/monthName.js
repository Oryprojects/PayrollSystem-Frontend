const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// Month names reach the UI as stored ("January"), but historical imports could store
// "JANUARY" / "Jan" / "1". Match them all to the canonical name so a payslip is never shown
// as N/A (or filed under the wrong FY) just because of spelling (BUG-004).
export function canonMonth(m) {
  if (m == null) return null;
  const s = String(m).trim();
  if (/^\d+$/.test(s)) return MONTHS[Number(s) - 1] || null;
  const u = s.toUpperCase();
  if (u.length < 3) return null;
  return MONTHS.find(n => n.toUpperCase() === u || n.toUpperCase().startsWith(u)) || null;
}
