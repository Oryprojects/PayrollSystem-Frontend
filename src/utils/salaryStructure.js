import { isIntern } from './employmentPeriods';

// Fixed % split of monthly gross (REDESIGN.md §3.1 / CLAUDE.md §6.1): Basic 40%,
// HRA 20%, Conveyance 11.25%, Medical 6.25%, Special Allowance balances the rest.
// Mirrors the backend single source of truth (PayrollService.computeCore) so this
// display-only breakdown can never show different numbers than payroll pays out.
export const SALARY_COMPONENT_PCT = {
  basic: 0.40,
  hra: 0.20,
  conveyance: 0.1125,
  medical: 0.0625,
};

// The company's CTC rule (owner, 2026-12-10), the same as the server's common/SalaryStructure.java step for step:
//   CTC (a month) = Monthly Gross + employer PF + health insurance (₹1,000)      Annual CTC = 12 × that
// Employer PF is 12% of Basic, on at most ₹15,000 of it while the statutory ceiling is on in Settings (so at most ₹1,800),
// and nothing for someone PF does not apply to (an intern, unless Settings give interns PF). Both are paid by the company on
// top of the gross and are never deducted from the employee's pay. The CTC is the figure that is kept: a CTC gives its gross.
export const HEALTH_INSURANCE_MONTHLY = 1000;
export const EMPLOYER_PF_RATE = 0.12;
export const PF_WAGE_CEILING = 15000;
/** Settings as they stand when the server cannot be asked (see salaryPolicy.js): ceiling on, no PF for interns. */
export const DEFAULT_POLICY = { pfCeiling: true, pfForInterns: false };

/** Whether PF applies to someone of this type and designation under the policy. */
export function pfAppliesTo(employmentType, designation, policy = DEFAULT_POLICY) {
  return !isIntern(employmentType, designation) || !!policy?.pfForInterns;
}

/** The options the functions below take, for someone of this type and designation. */
export function ctcOptions(employmentType, designation, policy = DEFAULT_POLICY) {
  return { pfApplies: pfAppliesTo(employmentType, designation, policy), pfCeiling: policy?.pfCeiling !== false };
}

/** The company's PF for a month on this gross, whole rupees. */
export function employerPf(monthlyGross, { pfApplies = true, pfCeiling = true } = {}) {
  const gross = Math.round(Number(monthlyGross) || 0);
  if (!pfApplies || gross <= 0) return 0;
  const basic = Math.round(gross * SALARY_COMPONENT_PCT.basic);
  const wage = pfCeiling ? Math.min(basic, PF_WAGE_CEILING) : basic;
  return Math.round(wage * EMPLOYER_PF_RATE);
}

/** Annual CTC for a Monthly Gross: 12 × (gross + employer PF + ₹1,000). '' for no gross. */
/** Health insurance the company pays a month: none for an intern (no employer PF applies). */
export function healthInsuranceFor({ pfApplies = true } = {}) {
  return pfApplies ? HEALTH_INSURANCE_MONTHLY : 0;
}

export function annualCtcFor(monthlyGross, opts = {}) {
  const gross = Math.round(Number(monthlyGross) || 0);
  if (gross <= 0) return '';
  return 12 * (gross + employerPf(gross, opts) + healthInsuranceFor(opts));
}

/**
 * The whole-rupee Monthly Gross an Annual CTC gives: the largest gross whose gross + employer PF + ₹1,000, twelve times over,
 * is not more than the CTC. '' for no CTC, 0 for a CTC below the health insurance alone.
 */
export function monthlyGrossForCtc(annualCtc, opts = {}) {
  const ctc = Number(annualCtc);
  if (!Number.isFinite(ctc) || ctc <= 0) return '';
  let lo = 0;
  let hi = Math.max(0, Math.floor(ctc / 12 - healthInsuranceFor(opts)));
  const fits = (g) => 12 * (g + employerPf(g, opts) + healthInsuranceFor(opts)) <= ctc + 1e-6;
  if (!fits(0)) return 0;
  while (lo < hi) {
    const mid = lo + Math.ceil((hi - lo) / 2);
    if (fits(mid)) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** Salary particulars, the company's contributions and the CTC they make, for a Monthly Gross. */
export function computeSalaryStructure(monthlyGross, opts = {}) {
  const gross = Math.round(Number(monthlyGross) || 0);
  const basic = Math.round(gross * SALARY_COMPONENT_PCT.basic);
  const hra = Math.round(gross * SALARY_COMPONENT_PCT.hra);
  const conveyance = Math.round(gross * SALARY_COMPONENT_PCT.conveyance);
  const medical = Math.round(gross * SALARY_COMPONENT_PCT.medical);
  const special = gross - (basic + hra + conveyance + medical);

  const pf = employerPf(gross, opts);
  const healthInsurance = gross > 0 ? healthInsuranceFor(opts) : 0;
  const totalContribution = pf + healthInsurance;
  const grossCtc = gross + totalContribution;
  const grossCtcAnnual = grossCtc * 12;
  const pfApplies = opts.pfApplies !== false;

  return {
    particulars: [
      { label: 'Basic', monthly: basic },
      { label: 'HRA', monthly: hra },
      { label: 'Medical Allowance', monthly: medical },
      { label: 'Conveyance Allowance', monthly: conveyance },
      { label: 'Special Allowance', monthly: special },
    ],
    totalSalary: gross,
    contributions: [
      { label: pfApplies ? 'Employer PF (12% of Basic)' : 'Employer PF (does not apply)', monthly: pf },
      { label: 'Health Insurance', monthly: healthInsurance },
    ],
    totalContribution,
    grossCtc,
    grossCtcAnnual,
    ctcLpaLabel: (grossCtcAnnual / 100000).toFixed(2).replace(/0$/, '') + ' LPA',
  };
}

/** Whether a Monthly Gross and an Annual CTC go together under the rule; mirrors SalaryStructure.agrees. */
export function grossAgreesWithCtc(monthlyGross, annualCtc, opts = {}) {
  const gross = Math.round(Number(monthlyGross) || 0);
  const ctc = Math.round(Number(annualCtc) || 0);
  if (gross <= 0 || ctc <= 0) return false;
  return monthlyGrossForCtc(ctc, opts) === gross || annualCtcFor(gross, opts) === ctc;
}
