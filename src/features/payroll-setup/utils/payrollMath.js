/**
 * Pure, deterministic payroll math — the single source for the What-If simulator,
 * the Computation Breakdown, and the dry-run mock (spec §10.7).
 *
 * NOTE: this is a frontend *preview/mock* engine for UX. The authoritative money
 * engine is the backend (BigDecimal). Numbers here are rounded for display.
 */

import {
  PF_RATE, PF_STATUTORY_BASE_CAP,
  PT_SLABS_AP,
  TDS_SLABS_NEW, TDS_SLABS_OLD, CESS_RATE,
  REBATE_87A_NEW_LIMIT, REBATE_87A_OLD_LIMIT,
  TDS_REGIMES,
} from '../config/constants';

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const roundRupee = (n) => Math.round(Number(n) || 0);

/**
 * LOP divisor for a given pay month: days in the attendance cycle that feeds
 * it — previous month's 21st through this month's 20th, inclusive. month is
 * 1-12. Named `daysInMonth` for historical/import-compat reasons, but this
 * has NOT been the pay month's own calendar length since 2026-09-02 (manager
 * decision — matches backend LopCalculator.divisor(), see CLAUDE.md §6.2).
 * E.g. month=8 (August) → cycle Jul 21–Aug 20 → 31. month=7 (July) → cycle
 * Jun 21–Jul 20 → 30.
 */
export function daysInMonth(year, month) {
  const cycleStart = new Date(year, month - 2, 21);
  const cycleEnd = new Date(year, month - 1, 20);
  return Math.round((cycleEnd - cycleStart) / 86400000) + 1;
}

/**
 * Loss-of-Pay deduction.
 * Calendar: gross / daysInMonth * lopDays
 * Working:  gross / workingDays * lopDays
 */
export function computeLOP({ gross, lopDays, method, daysInMonth: dim, workingDays }) {
  const g = Number(gross) || 0;
  const days = Number(lopDays) || 0;
  if (days <= 0 || g <= 0) return 0;
  const divisor = method === 'WORKING' ? (Number(workingDays) || 26) : Number(dim);
  if (divisor <= 0) return 0;
  return round2((g / divisor) * days);
}

/** Effective gross after LOP. */
export function effectiveGross(gross, lop) {
  return round2(Math.max(0, (Number(gross) || 0) - (Number(lop) || 0)));
}

/**
 * Recompute salary components from effective gross using the template.
 * Special is the balancing figure so components always sum to the gross.
 */
export function recomputeComponents(gross, template) {
  const g = Number(gross) || 0;
  const basic = round2((g * (template.basicPct || 0)) / 100);
  const hra = round2((basic * (template.hraPctOfBasic || 0)) / 100);
  const da = round2((g * (template.daPct || 0)) / 100);
  const conveyance = round2((g * (template.conveyancePct || 0)) / 100);
  const medical = round2((g * (template.medicalPct || 0)) / 100);
  const special = round2(Math.max(0, g - basic - hra - da - conveyance - medical));
  return { basic, hra, da, conveyance, medical, special };
}

/** PF = 12% of (Basic + DA); optionally capped at a ₹15,000 base (→ ₹1,800). */
export function computePF({ basic, da, onFull }) {
  const base = (Number(basic) || 0) + (Number(da) || 0);
  const cappedBase = onFull ? base : Math.min(base, PF_STATUTORY_BASE_CAP);
  return round2(cappedBase * PF_RATE);
}

/** Professional Tax — flat amount by gross slab (Andhra Pradesh). */
export function computePT({ gross, financialYear }) {
  const slabs = PT_SLABS_AP[financialYear] || PT_SLABS_AP['2025-26'];
  const g = Number(gross) || 0;
  const slab = slabs.find((s) => g <= s.upTo) || slabs[slabs.length - 1];
  return slab.amount;
}

function applySlabs(taxable, slabs) {
  let tax = 0;
  let prev = 0;
  for (const s of slabs) {
    if (taxable > prev) {
      const band = Math.min(taxable, s.upTo) - prev;
      tax += band * s.rate;
      prev = s.upTo;
    } else break;
  }
  return tax;
}

/**
 * Monthly TDS estimate. Annualises the taxable gross, applies standard deduction,
 * slabs, 87A rebate, and 4% cess, then divides by 12. Deterministic and simplified.
 */
export function computeTDS({ gross, regime }) {
  const monthly = Number(gross) || 0;
  const annual = monthly * 12;
  const cfg = TDS_REGIMES.find((r) => r.value === regime) || TDS_REGIMES[0];
  const taxable = Math.max(0, annual - cfg.standardDeduction);

  const slabs = regime === 'OLD' ? TDS_SLABS_OLD : TDS_SLABS_NEW;
  const rebateLimit = regime === 'OLD' ? REBATE_87A_OLD_LIMIT : REBATE_87A_NEW_LIMIT;

  let tax = applySlabs(taxable, slabs);
  if (taxable <= rebateLimit) tax = 0; // 87A rebate
  const withCess = tax * (1 + CESS_RATE);
  return round2(withCess / 12);
}

/**
 * Full computation for one employee. Returns an ordered breakdown that maps
 * line-for-line onto Appendix A of the spec.
 *
 * @param {{ employeeId?, name?, gross:number, lopDays:number }} employee
 * @param {object} config - { lopMethod, daysInMonth, workingDays, pfOnFull, ptFinancialYear, tdsRegime, salaryTemplate }
 */
export function computeEmployee(employee, config) {
  const gross = Number(employee.gross) || 0;
  const lop = computeLOP({
    gross,
    lopDays: employee.lopDays,
    method: config.lopMethod,
    daysInMonth: config.daysInMonth,
    workingDays: config.workingDays,
  });
  const effGross = effectiveGross(gross, lop);
  const components = recomputeComponents(effGross, config.salaryTemplate);
  const pf = computePF({ basic: components.basic, da: components.da, onFull: config.pfOnFull });
  const pt = computePT({ gross: effGross, financialYear: config.ptFinancialYear });
  const tds = computeTDS({ gross: effGross, regime: config.tdsRegime });
  const totalDeductions = round2(pf + pt + tds);
  const net = round2(Math.max(0, effGross - totalDeductions));

  const steps = [
    { key: 'gross',     label: 'CTC gross (monthly)', value: gross,    formula: 'From employee master' },
    { key: 'lop',       label: 'LOP deduction',       value: -lop,     formula: config.lopMethod === 'WORKING'
        ? `${inr(gross)} ÷ ${config.workingDays} working days × ${employee.lopDays} LOP`
        : `${inr(gross)} ÷ ${config.daysInMonth} days × ${employee.lopDays} LOP` },
    { key: 'effGross',  label: 'Effective gross',     value: effGross, formula: 'gross − LOP' },
    { key: 'basic',     label: 'Basic',               value: components.basic,      formula: `${config.salaryTemplate.basicPct}% of effective gross` },
    { key: 'hra',       label: 'HRA',                 value: components.hra,        formula: `${config.salaryTemplate.hraPctOfBasic}% of Basic` },
    { key: 'da',        label: 'DA',                  value: components.da,         formula: `${config.salaryTemplate.daPct}% of effective gross` },
    { key: 'conveyance',label: 'Conveyance',          value: components.conveyance, formula: `${config.salaryTemplate.conveyancePct}% of effective gross` },
    { key: 'medical',   label: 'Medical',             value: components.medical,    formula: `${config.salaryTemplate.medicalPct}% of effective gross` },
    { key: 'special',   label: 'Special (balancing)', value: components.special,    formula: 'gross − other components' },
    { key: 'pf',        label: 'PF',                  value: -pf,  formula: config.pfOnFull ? '12% of (Basic+DA)' : '12% of min(Basic+DA, ₹15,000)' },
    { key: 'pt',        label: 'Professional Tax',    value: -pt,  formula: 'AP slab by gross' },
    { key: 'tds',       label: 'TDS',                 value: -tds, formula: `${config.tdsRegime} regime (annualised)` },
    { key: 'net',       label: 'Net pay',             value: net,  formula: 'effective gross − deductions', emphasis: true },
  ];

  return {
    employeeId: employee.employeeId,
    name: employee.name,
    gross, lop, effGross, components, pf, pt, tds, totalDeductions, net,
    steps,
  };
}

function inr(n) {
  return '₹' + new Intl.NumberFormat('en-IN').format(roundRupee(n));
}

/**
 * Build the math config consumed by computeEmployee from the wizard's config form.
 * Pass an explicit { year, month } for a specific payroll cycle (month is 1-12) —
 * every real caller should, since LOP divides by THAT month's calendar days, not
 * today's. Omitting it falls back to today's real date, never a fixed sample
 * month: a hardcoded "June 2026" default here previously made every wizard preview
 * (Dry Run, What-If, Computation Breakdown) divide by 30 regardless of the actual
 * cycle, which was silently wrong for any other month. mockApi.js pins an explicit
 * { year: 2026, month: 6 } itself so its fixture stays deterministic.
 */
export function buildMathConfig(config, { year, month, workingDays = 26 } = {}) {
  const now = new Date();
  return {
    lopMethod: config.lopMethod,
    daysInMonth: daysInMonth(year ?? now.getFullYear(), month ?? now.getMonth() + 1),
    workingDays,
    pfOnFull: config.pfOnFull,
    ptFinancialYear: config.ptFinancialYear,
    tdsRegime: config.tdsRegime,
    salaryTemplate: config.salaryTemplate,
  };
}

/** Whether the salary template components are valid (sum ≤ 100, special ≥ 0). */
export function validateTemplate(template) {
  const used = (template.basicPct || 0) + (template.daPct || 0)
    + (template.conveyancePct || 0) + (template.medicalPct || 0);
  // HRA is derived from Basic, so it is included implicitly via Basic; the direct
  // gross-percentage components (Basic+DA+Conv+Medical) must leave room for Special.
  return { ok: used <= 100, usedPct: used, specialPct: round2(100 - used) };
}
