// Pure helpers for the payslip template designer. No React, no DOM state —
// except doPrint, which intentionally drives a print window.

/**
 * Demo TDS for the preview payslip — FY 2025-26 (AY 2026-27), matching the
 * backend TaxCalculationService:
 *   NEW: 0–4L nil · 4–8L 5% · 8–12L 10% · 12–16L 15% · 16–20L 20% ·
 *        20–24L 25% · >24L 30%; std deduction ₹75,000; §87A wipes tax up to
 *        ₹12L taxable, with marginal relief just above.
 *   OLD: 2.5L/5L/10L slabs; std deduction ₹50,000; §87A up to ₹5L taxable.
 * Cess 4%. Returns monthly TDS in whole rupees.
 */
export function calcTDS(monthlyGross, regime) {
  const annual  = monthlyGross * 12;
  const stdDed  = regime === 'OLD_REGIME' ? 50_000 : 75_000;
  const taxable = Math.max(0, annual - stdDed);
  let tax = 0;

  if (regime === 'OLD_REGIME') {
    let r = taxable;
    if (r > 10_00_000) { tax += (r - 10_00_000) * 0.30; r = 10_00_000; }
    if (r >  5_00_000) { tax += (r -  5_00_000) * 0.20; r =  5_00_000; }
    if (r >  2_50_000) { tax += (r -  2_50_000) * 0.05; }
    if (taxable <= 5_00_000) tax = 0;
  } else {
    const SLABS = [
      [24_00_000, 0.30], [20_00_000, 0.25], [16_00_000, 0.20],
      [12_00_000, 0.15], [ 8_00_000, 0.10], [ 4_00_000, 0.05],
    ];
    let r = taxable;
    for (const [limit, rate] of SLABS) {
      if (r > limit) { tax += (r - limit) * rate; r = limit; }
    }
    if (taxable <= 12_00_000) tax = 0;                     // §87A rebate
    else tax = Math.min(tax, taxable - 12_00_000);          // marginal relief
  }

  return Math.round(Math.round(tax * 1.04) / 12);
}

/**
 * Calendar days of the pay cycle that feeds a pay month, weekends and holidays included: the 21st of the month before
 * to the 20th (the default cycle). Only the fallback until the server has told us the real span for the cycle in force
 * (GET /settings/pay-cycle/month), which also follows a changed cycle.
 */
export function defaultCycleDays(monthIdx, year) {
  const start = new Date(year, monthIdx - 1, 21);
  const end   = new Date(year, monthIdx, 20);
  return Math.round((end - start) / 86400000) + 1;
}

/**
 * Paid Days as the payslip prints it: all calendar days of the cycle, weekends and public holidays included, minus the
 * LOP days, so Paid Days + LOP Days is the cycle's length. (A joiner's days before the joining date are not counted; the
 * sample employee here joined long ago.)
 */
export function paidDaysOf(cycleDays, lopDays) {
  const lop = Math.max(0, parseFloat(lopDays) || 0);
  const paid = Math.max(0, (Number(cycleDays) || 0) - lop);
  return String(paid);
}

/** "30-Jun-2026"-style label for the month's last day (demo pay date). */
export function getLastDayLabel(monthIdx, year) {
  return new Date(year, monthIdx + 1, 0)
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace(/ /g, '-');
}

export function sumAmounts(rows) {
  return rows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
}

/** Print the live preview in a popup, carrying the page's styles along. */
export function doPrint(ref) {
  if (!ref.current) return;
  const clone = ref.current.cloneNode(true);
  clone.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('src') || '';
    if (src && !src.startsWith('data:') && !src.startsWith('blob:') && !src.startsWith('http')) {
      img.setAttribute('src', window.location.origin + (src.startsWith('/') ? src : '/' + src));
    }
  });
  const html = clone.innerHTML;
  const existingStyles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map(el => {
      if (el.tagName === 'LINK') {
        const href = el.getAttribute('href') || '';
        if (href && !href.startsWith('http') && !href.startsWith('data:')) {
          const abs = el.cloneNode(false);
          abs.setAttribute('href', window.location.origin + (href.startsWith('/') ? href : '/' + href));
          return abs.outerHTML;
        }
      }
      return el.outerHTML;
    })
    .join('\n');

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) { alert('Pop-up blocked. Please allow pop-ups for this site and try again.'); return; }

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  ${existingStyles}
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0; padding: 0; background: #ffffff; }
    @media print { body > * { display: revert !important; } }
    /* Guaranteed A4 margins on the paper root, independent of stylesheet load
       timing/order — without this the payslip could print flush to the paper
       edges (logo touching the left edge, ISO badge clipped on the right). */
    body > div {
      width: 210mm !important;
      box-sizing: border-box !important;
      padding: 12mm 16mm !important; /* matches .payslipPaper's @media print padding */
      margin: 0 auto !important;
    }
  </style>
</head>
<body>${html}</body>
</html>`);
  win.document.close();

  let printed = false;
  const doPrintNow = () => {
    if (printed) return;
    printed = true;
    win.focus();
    win.print();
    setTimeout(() => { try { win.close(); } catch { /* popup already closed */ } }, 1000);
  };
  win.addEventListener('load', () => setTimeout(doPrintNow, 300));
  setTimeout(doPrintNow, 1200);
}
