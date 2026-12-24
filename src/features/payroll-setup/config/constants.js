/**
 * Static, deterministic domain constants for the payroll-setup wizard.
 *
 * Everything here is pure data — no network, no AI. The ExplainPopover content,
 * statutory tables, and default templates all live here so they are trivially
 * testable and auditable (spec §10.5).
 */

// ── Step 2: HRMS attendance source ────────────────────────────────────────────
export const ATTENDANCE_SOURCES = [
  { value: 'HRMS_API', label: 'HRMS API', hint: 'Fetch attendance automatically for the cycle window.' },
  { value: 'EXCEL',    label: 'Excel Upload', hint: 'Upload Attendance_Records.xlsx as a fallback.' },
];

// ── Step 5: LOP method — fixed to calendar days (management decision
// 2026-07-22; the earlier "Working days" option is retired project-wide) ──────
export const LOP_METHODS = [
  {
    value: 'CALENDAR',
    label: 'Calendar days',
    formula: 'LOP = gross ÷ days-in-month × LOP days',
    hint: 'Divisor is the total calendar days in the payroll month (Flyway V14 standard).',
  },
];

// ── Step 5: Professional Tax — Andhra Pradesh (verify yearly) ──────────────────
export const PT_FINANCIAL_YEARS = ['2024-25', '2025-26', '2026-27'];
export const PT_SLABS_AP = {
  '2025-26': [
    { upTo: 15000, amount: 0,   label: '≤ ₹15,000' },
    { upTo: 20000, amount: 150, label: '₹15,001 – ₹20,000' },
    { upTo: Infinity, amount: 200, label: '≥ ₹20,001' },
  ],
};
// FY24-25 and FY26-27 reuse the same brackets unless changed by statute.
PT_SLABS_AP['2024-25'] = PT_SLABS_AP['2025-26'];
PT_SLABS_AP['2026-27'] = PT_SLABS_AP['2025-26'];

// ── Step 5: TDS regime ────────────────────────────────────────────────────────
export const TDS_REGIMES = [
  { value: 'NEW', label: 'New Regime', standardDeduction: 75000, hint: 'Lower slabs, no exemptions. Standard deduction ₹75,000.' },
  { value: 'OLD', label: 'Old Regime', standardDeduction: 50000, hint: 'HRA/80C/80D etc. allowed. Standard deduction ₹50,000.' },
];
// Simplified annual slabs used by the deterministic mock (New regime, FY25-26).
export const TDS_SLABS_NEW = [
  { upTo: 300000,  rate: 0 },
  { upTo: 700000,  rate: 0.05 },
  { upTo: 1000000, rate: 0.10 },
  { upTo: 1200000, rate: 0.15 },
  { upTo: 1500000, rate: 0.20 },
  { upTo: Infinity, rate: 0.30 },
];
export const TDS_SLABS_OLD = [
  { upTo: 250000,  rate: 0 },
  { upTo: 500000,  rate: 0.05 },
  { upTo: 1000000, rate: 0.20 },
  { upTo: Infinity, rate: 0.30 },
];
export const CESS_RATE = 0.04;          // Health & Education cess
export const REBATE_87A_NEW_LIMIT = 700000;
export const REBATE_87A_OLD_LIMIT = 500000;

// ── Step 5: PF ────────────────────────────────────────────────────────────────
export const PF_RATE = 0.12;
export const PF_STATUTORY_BASE_CAP = 15000;   // → ₹1,800/month when capped
export const ESI_GROSS_CEILING = 21000;

// ── Step 5: pay-date rule ─────────────────────────────────────────────────────
export const PAY_DATE_RULES = [
  { value: 'LAST_WORKING_DAY', label: 'Last working day of month', hint: 'SalaryDayCalculator — skips weekly-offs/holidays.' },
  { value: 'FIXED_DAY',        label: 'Fixed day of month',        hint: 'Same calendar date every month (e.g. 1st).' },
  { value: 'CUSTOM',           label: 'Custom date',               hint: 'Pick an explicit pay date for this cycle.' },
];

// ── Step 5: default salary structure template (% of monthly gross) ────────────
// Components must sum to 100. Special is the balancing figure in the UI.
export const DEFAULT_SALARY_TEMPLATE = {
  basicPct: 50,        // % of gross
  hraPctOfBasic: 40,   // HRA = 40% of Basic (non-metro)
  daPct: 10,           // % of gross
  conveyancePct: 3,
  medicalPct: 2,
  // special = balancing (computed)
};

// ── Step 4: target (application) fields attendance maps onto ──────────────────
export const TARGET_FIELDS = [
  { key: 'employeeId',   label: 'Employee ID',   required: true },
  { key: 'date',         label: 'Attendance Date', required: true },
  { key: 'status',       label: 'Status (P/A/HD…)', required: true },
  { key: 'shift',        label: 'Shift',          required: false },
  { key: 'hoursWorked',  label: 'Hours Worked',   required: false },
  { key: 'location',     label: 'Work Location',  required: false },
];

// ── ExplainPopover content (deterministic) ────────────────────────────────────
export const EXPLANATIONS = {
  lopMethod: {
    title: 'Loss of Pay (LOP)',
    body:
      'LOP reduces pay for unpaid absence. Calendar method divides monthly gross by ' +
      'the total days in the month; Working method divides by working days only, which ' +
      'makes each LOP day cost more.',
  },
  pfCap: {
    title: 'Provident Fund (PF)',
    body:
      'PF is 12% of (Basic + DA). With the statutory cap, the base is limited to ' +
      '₹15,000 → a maximum ₹1,800/month. Without the cap, PF is 12% of the full Basic + DA.',
  },
  ptSlabs: {
    title: 'Professional Tax (Andhra Pradesh)',
    body:
      'PT is a flat monthly amount by gross slab: ≤₹15,000 → ₹0; ₹15,001–₹20,000 → ₹150; ' +
      '≥₹20,001 → ₹200. Verify the slab table each financial year.',
  },
  tdsRegime: {
    title: 'TDS Regime',
    body:
      'New regime has lower slabs but almost no exemptions (standard deduction ₹75,000). ' +
      'Old regime keeps HRA/80C/80D etc. (standard deduction ₹50,000). 4% cess and the ' +
      '87A rebate apply to both.',
  },
  payDate: {
    title: 'Pay Date',
    body:
      'Determines the salary credit date. "Last working day" uses the SalaryDayCalculator ' +
      'to skip weekly-offs and holidays.',
  },
};

// ── Confidence thresholds for auto-mapping (spec §5 Step 4) ───────────────────
export const CONFIDENCE = {
  HIGH: 0.85,
  MEDIUM: 0.6,
};

// ── Feature flags (env) ───────────────────────────────────────────────────────
// Defaults to the REAL backend (realApi). Set VITE_PAYROLL_SETUP_USE_MOCK=true to
// force the deterministic offline mock (used by demos/tests with no backend).
export const USE_MOCK = import.meta.env.VITE_PAYROLL_SETUP_USE_MOCK === 'true';
export const AI_ASSIST_ENABLED = import.meta.env.VITE_PAYROLL_SETUP_AI_ASSIST === 'true';

export const DRAFT_STORAGE_KEY = 'ofps_payroll_setup_draft';
