import { describe, it, expect } from 'vitest';
import {
  computeLOP, effectiveGross, recomputeComponents, computePF, computePT,
  computeTDS, computeEmployee, buildMathConfig, validateTemplate, daysInMonth,
} from '../utils/payrollMath';
import { defaultConfig } from '../schemas/schemas';

describe('payrollMath — LOP (Appendix A)', () => {
  it('calendar method: gross / days-in-month × lopDays', () => {
    // 50000 / 30 * 3 = 5000
    expect(computeLOP({ gross: 50000, lopDays: 3, method: 'CALENDAR', daysInMonth: 30 })).toBe(5000);
  });

  it('working method divides by working days (higher per-day cost)', () => {
    // 50000 / 25 * 3 = 6000  > calendar's 5000
    expect(computeLOP({ gross: 50000, lopDays: 3, method: 'WORKING', workingDays: 25 })).toBe(6000);
  });

  it('zero LOP days → zero deduction', () => {
    expect(computeLOP({ gross: 50000, lopDays: 0, method: 'CALENDAR', daysInMonth: 30 })).toBe(0);
  });
});

describe('payrollMath — components & deductions', () => {
  it('effectiveGross subtracts LOP and floors at 0', () => {
    expect(effectiveGross(50000, 5000)).toBe(45000);
    expect(effectiveGross(1000, 5000)).toBe(0);
  });

  it('components sum to the gross (Special balances)', () => {
    const c = recomputeComponents(45000, defaultConfig.salaryTemplate);
    // Special is the balancing figure, so the FULL structure (incl. HRA) sums to gross.
    const fullSum = c.basic + c.hra + c.da + c.conveyance + c.medical + c.special;
    expect(fullSum).toBeCloseTo(45000, 1);
    // Excluding HRA (which is derived from Basic) the partial sum is below gross.
    expect(c.basic + c.da + c.conveyance + c.medical + c.special).toBeLessThan(45000);
  });

  it('PF caps at ₹1,800 unless onFull', () => {
    expect(computePF({ basic: 45000, da: 5000, onFull: false })).toBe(1800); // capped at 15000 base
    expect(computePF({ basic: 45000, da: 5000, onFull: true })).toBe(6000);  // 12% of 50000
  });

  it('PT follows the AP slabs', () => {
    expect(computePT({ gross: 14000, financialYear: '2025-26' })).toBe(0);
    expect(computePT({ gross: 18000, financialYear: '2025-26' })).toBe(150);
    expect(computePT({ gross: 30000, financialYear: '2025-26' })).toBe(200);
  });

  it('TDS is zero under the 87A rebate for low income', () => {
    // 20000/month → 240k annual → below New-regime rebate after std deduction
    expect(computeTDS({ gross: 20000, regime: 'NEW' })).toBe(0);
  });

  it('TDS is positive for high income', () => {
    expect(computeTDS({ gross: 200000, regime: 'NEW' })).toBeGreaterThan(0);
  });
});

describe('payrollMath — computeEmployee end-to-end', () => {
  const config = buildMathConfig(defaultConfig);

  it('net = effective gross − (PF+PT+TDS) and is positive', () => {
    const r = computeEmployee({ employeeId: 'E1', gross: 50000, lopDays: 1 }, config);
    expect(r.net).toBeCloseTo(r.effGross - r.totalDeductions, 1);
    expect(r.net).toBeGreaterThan(0);
  });

  it('produces a full Appendix-A trace ending in net', () => {
    const r = computeEmployee({ employeeId: 'E1', gross: 50000, lopDays: 1 }, config);
    const keys = r.steps.map((s) => s.key);
    expect(keys).toEqual(expect.arrayContaining(['gross', 'lop', 'effGross', 'pf', 'pt', 'tds', 'net']));
    expect(r.steps[r.steps.length - 1].key).toBe('net');
  });

  it('higher LOP days reduces net pay', () => {
    const a = computeEmployee({ gross: 50000, lopDays: 0 }, config);
    const b = computeEmployee({ gross: 50000, lopDays: 4 }, config);
    expect(b.net).toBeLessThan(a.net);
  });
});

describe('payrollMath — helpers', () => {
  // 2026-09-02: daysInMonth is the LOP divisor — the attendance CYCLE span
  // (previous month's 21st through the pay month's 20th), which always equals
  // the PREVIOUS month's own day count. So the leap-year edge case shows up on
  // the MARCH pay month (cycle Feb 21–Mar 20), not February (cycle Jan 21–Feb
  // 20, where January's 31 days apply regardless of whether February is a
  // leap month).
  it('daysInMonth handles February leap/non-leap', () => {
    expect(daysInMonth(2026, 2)).toBe(31); // Feb pay month → cycle Jan21–Feb20 → Jan has 31 days
    expect(daysInMonth(2024, 2)).toBe(31); // leap year doesn't matter for the Feb pay month
    expect(daysInMonth(2026, 3)).toBe(28); // Mar pay month → cycle Feb21–Mar20 → non-leap Feb
    expect(daysInMonth(2024, 3)).toBe(29); // Mar pay month → cycle Feb21–Mar20 → leap Feb
    expect(daysInMonth(2026, 6)).toBe(31); // Jun pay month → cycle May21–Jun20 → May has 31 days
  });

  it('validateTemplate flags over-100% component sums', () => {
    expect(validateTemplate({ basicPct: 50, daPct: 10, conveyancePct: 3, medicalPct: 2 }).ok).toBe(true);
    expect(validateTemplate({ basicPct: 80, daPct: 20, conveyancePct: 5, medicalPct: 5 }).ok).toBe(false);
  });
});

describe('payrollMath — buildMathConfig follows the real cycle month', () => {
  // Regression: buildMathConfig used to default to a hardcoded June 2026 (30 days)
  // whenever a caller omitted { year, month }, so every wizard preview (Dry Run,
  // What-If, Computation Breakdown) divided LOP by 30 even in 31-day months.
  it('an explicit 31-day month is NOT flattened to the old 30-day default', () => {
    const config = buildMathConfig(defaultConfig, { year: 2026, month: 1 }); // January = 31 days
    expect(config.daysInMonth).toBe(31);

    const lop = computeEmployee({ employeeId: 'E1', gross: 71_757, lopDays: 2 }, config).lop;
    expect(lop).toBe(4_629.48); // 71757 / 31 × 2
    expect(lop).not.toBe(4_783.80); // the old wrong-default figure: 71757 / 30 × 2
  });

  it('omitting { year, month } resolves to TODAY, not a fixed sample month', () => {
    const now = new Date();
    const expectedDays = daysInMonth(now.getFullYear(), now.getMonth() + 1);
    expect(buildMathConfig(defaultConfig).daysInMonth).toBe(expectedDays);
  });
});

describe('payrollMath — computeLOP has no silent FIXED_30 fallback', () => {
  it('an explicit daysInMonth of 31 is honoured exactly, not overridden to 30', () => {
    // 90000 / 31 * 1 = 2903.23 — would be 3000.00 under the retired FIXED_30 fallback.
    expect(computeLOP({ gross: 90_000, lopDays: 1, method: 'CALENDAR', daysInMonth: 31 })).toBe(2_903.23);
  });
});
