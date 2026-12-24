import { describe, it, expect } from 'vitest';
import { buildNetPayChart } from './payChart';

const slip = (month, year, net = '63000.00', gross = '65000.00') => ({ month, year, netSalary: net, grossSalary: gross });

describe('buildNetPayChart', () => {
  it('six consecutive months are six bars, oldest first, whatever order the payslips came in', () => {
    const chart = buildNetPayChart([slip('September', 2026), slip('April', 2026), slip('July', 2026), slip('May', 2026), slip('August', 2026), slip('June', 2026)]);

    expect(chart.map((d) => d.name)).toEqual(["Apr '26", "May '26", "Jun '26", "Jul '26", "Aug '26", "Sep '26"]);
    expect(chart.every((d) => d.kind === 'normal')).toBe(true);
    expect(chart[0].Net).toBe(63000);
  });

  it('a month with no payslip stays on the axis as an empty slot, and nothing older than six months is drawn', () => {
    // payslips for Sep, Aug and Apr, and Dec and Feb of the year before: January never had one
    const chart = buildNetPayChart([slip('September', 2026), slip('August', 2026), slip('April', 2026), slip('February', 2026), slip('December', 2025)]);

    expect(chart.map((d) => d.name)).toEqual(["Apr '26", "May '26", "Jun '26", "Jul '26", "Aug '26", "Sep '26"]);
    expect(chart.map((d) => d.kind)).toEqual(['normal', 'missing', 'missing', 'missing', 'normal', 'normal']);
    expect(chart[1].Net).toBe(0);
  });

  it('a gap inside a short history is shown, but months before the first payslip are not invented', () => {
    const chart = buildNetPayChart([slip('October', 2026), slip('August', 2026)]);

    expect(chart.map((d) => d.name)).toEqual(["Aug '26", "Sep '26", "Oct '26"]);
    expect(chart.map((d) => d.kind)).toEqual(['normal', 'missing', 'normal']);
  });

  it('crosses a year end', () => {
    const chart = buildNetPayChart([slip('February', 2027), slip('December', 2026)]);

    expect(chart.map((d) => d.name)).toEqual(["Dec '26", "Jan '27", "Feb '27"]);
    expect(chart.map((d) => d.kind)).toEqual(['normal', 'missing', 'normal']);
  });

  it('a month that paid well under the gross reads as deductions, using the employee gross when the payslip has none', () => {
    expect(buildNetPayChart([slip('May', 2026, '50000.00', '65000.00')])[0].kind).toBe('deductions');
    expect(buildNetPayChart([{ month: 'May', year: 2026, netSalary: '50000.00' }], 65000)[0].kind).toBe('deductions');
    expect(buildNetPayChart([{ month: 'May', year: 2026, netSalary: '63000.00' }], 65000)[0].kind).toBe('normal');
  });

  it('no payslips, or rows that are not payslips, make no chart', () => {
    expect(buildNetPayChart([])).toEqual([]);
    expect(buildNetPayChart(undefined)).toEqual([]);
    expect(buildNetPayChart([{ month: 'Smarch', year: 2026 }, null, { year: 2026 }])).toEqual([]);
  });
});
