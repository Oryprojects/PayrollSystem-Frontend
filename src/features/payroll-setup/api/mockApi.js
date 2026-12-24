/**
 * Deterministic mock API for the payroll-setup wizard (spec §3.4, §10).
 *
 * Everything is reproducible: progress advances by call-count (not wall clock),
 * the smart methods derive from a fixed sample, and failures are explicit (magic
 * key `FAIL`, or `simulateError`). This is the test seam — no MSW needed.
 */
import { computeEmployee, buildMathConfig } from '../utils/payrollMath';
import { TARGET_FIELDS } from '../config/constants';

const delay = (ms = 600) => new Promise((r) => setTimeout(r, ms));

// ── Fixed sample dataset (mirrors the app's seed employees) ───────────────────
const SAMPLE_EMPLOYEES = [
  { employeeId: 'EMP001', name: 'Venkata Ramana',  gross: 50000, lopDays: 1, department: 'Engineering' },
  { employeeId: 'EMP002', name: 'Lakshmi Prasad',  gross: 35000, lopDays: 0, department: 'HR' },
  { employeeId: 'EMP003', name: 'Suresh Kumar',    gross: 80000, lopDays: 2, department: 'Management' },
  { employeeId: 'EMP004', name: 'Priya Dharshini', gross: 42000, lopDays: 0, department: 'Engineering' },
  { employeeId: 'EMP005', name: 'Anil Reddy',      gross: 28000, lopDays: 3, department: 'Operations' },
  { employeeId: 'EMP006', name: 'Meena Kumari',    gross: 19000, lopDays: 0, department: 'Support' },
];

export const sampleEmployees = SAMPLE_EMPLOYEES;

const SOURCE_FIELDS = [
  { key: 'emp_code',   sample: 'EMP001' },
  { key: 'att_date',   sample: '2026-05-22' },
  { key: 'att_status', sample: 'P' },
  { key: 'shift_code', sample: 'GEN' },
  { key: 'hours',      sample: '8.0' },
  { key: 'site',       sample: 'Nellore HQ' },
];

const AUTO_MAP = {
  employeeId:  { source: 'emp_code',   confidence: 0.94, reason: 'Name + sample type match (ID code).' },
  date:        { source: 'att_date',   confidence: 0.96, reason: 'Date-formatted samples, name match.' },
  status:      { source: 'att_status', confidence: 0.9,  reason: 'Enum-like P/A/HD values match status.' },
  shift:       { source: 'shift_code', confidence: 0.72, reason: 'Partial name match (shift).' },
  hoursWorked: { source: 'hours',      confidence: 0.81, reason: 'Numeric samples, name overlap.' },
  location:    { source: 'site',       confidence: 0.55, reason: 'Weak name match; please confirm.' },
};

const ANOMALIES = [
  { id: 'an-1', type: 'duplicate', severity: 'warning', label: 'Duplicate record for EMP003 on 2026-05-12',
    summary: 'Two attendance rows exist for EMP003 on the same date.',
    suggestedFix: 'Keep the later entry; delete the duplicate before computing LOP.',
    records: [{ employeeId: 'EMP003', date: '2026-05-12', status: 'P' }, { employeeId: 'EMP003', date: '2026-05-12', status: 'HD' }] },
  { id: 'an-2', type: 'out-of-range', severity: 'error', label: 'Date outside cycle for EMP005 (2026-04-30)',
    summary: 'A record falls before the locked cycle start (21 May).',
    suggestedFix: 'Exclude or re-date the record to the current cycle window.',
    records: [{ employeeId: 'EMP005', date: '2026-04-30', status: 'A' }] },
  { id: 'an-3', type: 'unmatched', severity: 'warning', label: 'Unmatched employee code EMP999',
    summary: 'HRMS returned a code with no matching employee master record.',
    suggestedFix: 'Add the employee to the master or drop the row.',
    records: [{ employeeId: 'EMP999', date: '2026-05-18', status: 'P' }] },
];

// Baseline "previous cycle" config for drift detection (§10.2). pfOnFull
// differs from defaultConfig so the demo still has something to diff — lopMethod
// can't be the differentiator anymore since CALENDAR is now the only valid value.
const LAST_CYCLE_CONFIG = {
  lopMethod: 'CALENDAR',
  pfOnFull: true,
  tdsRegime: 'NEW',
  ptFinancialYear: '2025-26',
};

// ── In-memory job/approval simulation (call-count driven → deterministic) ──────
const syncJobs = new Map();
const approvals = new Map();
let jobSeq = 0;
let approvalSeq = 0;

// Pinned to a fixed sample month (not "today") so the mock stays deterministic —
// see buildMathConfig's docstring in payrollMath.js.
const configToMathConfig = (config) => buildMathConfig(config, { year: 2026, month: 6 });

const mockApi = {
  // ── Step 2 ──────────────────────────────────────────────────────────────────
  async testConnection({ apiUrl, apiKey }) {
    await delay(700);
    if (!apiKey || apiKey === 'FAIL') {
      const e = new Error('Authentication failed (401) — check the API Key.');
      e.code = 'AUTH';
      throw e;
    }
    if (!/^https?:\/\//.test(apiUrl || '')) {
      const e = new Error('Endpoint unreachable — verify the API URL.');
      e.code = 'URL';
      throw e;
    }
    return { ok: true, latencyMs: 142, serverVersion: 'hrms-1.4.0' };
  },

  // ── Step 3 ──────────────────────────────────────────────────────────────────
  async startSync({ from, to, source, simulateError = false }) {
    await delay(400);
    const jobId = `job_${++jobSeq}`;
    if (source === 'EXCEL') {
      const { getPendingExcelFile } = await import('./excelFileStore');
      const file = getPendingExcelFile();
      if (!file) {
        const e = new Error('No attendance file in memory. Re-select the Excel file in this step, then process.');
        e.code = 'NO_FILE';
        throw e;
      }
    }
    syncJobs.set(jobId, { polls: 0, willFail: simulateError, from, to, source });
    return { jobId };
  },

  async getSyncStatus(jobId) {
    await delay(450);
    const job = syncJobs.get(jobId);
    if (!job) return { progress: 0, fetched: 0, total: 0, status: 'error' };
    job.polls += 1;
    const total = SAMPLE_EMPLOYEES.length;
    const progress = Math.min(100, job.polls * 25);
    const fetched = Math.round((progress / 100) * total);
    if (job.willFail && progress >= 50) {
      return { progress, fetched, total, status: 'error' };
    }
    return { progress, fetched, total, status: progress >= 100 ? 'complete' : 'syncing' };
  },

  async getSyncSummary(jobId) {
    await delay(500);
    const total = SAMPLE_EMPLOYEES.length;
    return {
      jobId,
      dateRange: { from: '2026-05-21', to: '2026-06-20' },
      employees: total,
      records: total * 31,
      counts: { P: 142, A: 11, HD: 6, WO: 48, H: 4, LWP: 5 },
      anomalies: ANOMALIES.map(({ id, type, severity, label }) => ({ id, type, severity, label })),
    };
  },

  // ── Step 4 ──────────────────────────────────────────────────────────────────
  async getSourceFields() {
    await delay(300);
    return SOURCE_FIELDS;
  },
  async getTargetFields() {
    await delay(200);
    return TARGET_FIELDS;
  },
  async autoSuggestMapping(/* sourceFields, targetFields */) {
    await delay(500);
    return TARGET_FIELDS.map((t) => {
      const m = AUTO_MAP[t.key];
      return m
        ? { target: t.key, source: m.source, confidence: m.confidence, reason: m.reason }
        : { target: t.key, source: '', confidence: 0, reason: 'No confident match found.' };
    });
  },
  async validateMapping(mapping) {
    await delay(200);
    const required = TARGET_FIELDS.filter((t) => t.required).map((t) => t.key);
    const mappedTargets = new Set(mapping.filter((m) => m.source).map((m) => m.target));
    const missingRequired = required.filter((k) => !mappedTargets.has(k));
    return { ok: missingRequired.length === 0, missingRequired };
  },

  // ── Step 5 ──────────────────────────────────────────────────────────────────
  async getEmployees() {
    await delay(200);
    return SAMPLE_EMPLOYEES;
  },
  async saveConfiguration() {
    await delay(400);
    return { ok: true };
  },

  // ── Step 7 ──────────────────────────────────────────────────────────────────
  async runDryRun({ config }) {
    await delay(1100);
    const mc = configToMathConfig(config);
    const results = SAMPLE_EMPLOYEES.map((e) => computeEmployee(e, mc));
    const errors = [];
    const warnings = [];
    results.forEach((r) => {
      if (r.net <= 0) errors.push(`Net pay for ${r.employeeId} is not positive (${r.net}).`);
      if (r.net > 0 && r.net < 15000) warnings.push(`${r.name} (${r.employeeId}) net is below ₹15,000.`);
    });
    return {
      ok: errors.length === 0,
      runRef: `dry_${Date.now()}`,
      year: 2026,
      month: 6,
      errors,
      warnings,
      sampleResults: results.slice(0, 4).map((r) => ({
        employeeId: r.employeeId, name: r.name, gross: r.gross,
        lop: r.lop, deductions: r.totalDeductions, net: r.net,
      })),
    };
  },

  // ── Step 8 / 9 ────────────────────────────────────────────────────────────────
  async execute({ draftId }) {
    await delay(1400);
    return {
      ok: true,
      runRef: `run_${Date.now()}`,
      report: {
        draftId,
        generatedAt: new Date().toISOString(),
        outputs: ['Payslip PDF', 'Bank File (NEFT)', 'Statutory report (PF/PT/TDS)'],
        employees: SAMPLE_EMPLOYEES.length,
      },
    };
  },
  async getReport(runRef) {
    await delay(300);
    return {
      runRef,
      generatedAt: new Date().toISOString(),
      summary: 'Payroll setup executed against the synced sample (mock).',
      employees: SAMPLE_EMPLOYEES.length,
    };
  },

  // ── Smart layer (§10) ─────────────────────────────────────────────────────────
  async previewComputation({ employee, config }) {
    await delay(120);
    return { breakdown: computeEmployee(employee, configToMathConfig(config)) };
  },
  async getComputationBreakdown(employeeId, _dryRunRef, config) {
    await delay(150);
    const emp = SAMPLE_EMPLOYEES.find((e) => e.employeeId === employeeId) || SAMPLE_EMPLOYEES[0];
    return { steps: computeEmployee(emp, configToMathConfig(config)).steps };
  },
  async explainAnomaly(anomalyId) {
    await delay(250);
    const a = ANOMALIES.find((x) => x.id === anomalyId);
    if (!a) return { severity: 'info', summary: 'No detail available.', suggestedFix: '', records: [] };
    return { severity: a.severity, summary: a.summary, suggestedFix: a.suggestedFix, records: a.records };
  },
  async diffAgainstLastCycle(config) {
    await delay(300);
    const changes = [];
    const fields = [
      ['lopMethod', 'LOP method'],
      ['pfOnFull', 'PF on full Basic+DA'],
      ['tdsRegime', 'TDS regime'],
      ['ptFinancialYear', 'PT financial year'],
    ];
    fields.forEach(([key, label]) => {
      if (config[key] !== LAST_CYCLE_CONFIG[key]) {
        changes.push({ field: label, from: String(LAST_CYCLE_CONFIG[key]), to: String(config[key]) });
      }
    });
    return { changes };
  },
  async requestApproval({ draftId, approverRole = 'manager' }) {
    await delay(500);
    const approvalId = `appr_${++approvalSeq}`;
    approvals.set(approvalId, { polls: 0, draftId, approverRole });
    return { ok: true, approvalId, status: 'pending' };
  },
  async getApprovalStatus(approvalId) {
    await delay(600);
    const a = approvals.get(approvalId);
    if (!a) return { status: 'unknown', comments: [] };
    a.polls += 1;
    if (a.polls >= 2) {
      return { status: 'approved', comments: [{ by: 'Manager', text: 'Looks good — approved.' }] };
    }
    return { status: 'pending', comments: [] };
  },
  async explainAssist({ question }) {
    await delay(400);
    return {
      answer:
        `Deterministic assist (mock): "${question}". This payroll uses the configured ` +
        'LOP method, PF/PT/TDS rules and salary template; all figures are previewable in ' +
        'the Computation Breakdown before you execute.',
    };
  },
};

export default mockApi;
