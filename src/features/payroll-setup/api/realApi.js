/**
 * Real backend API for the payroll-setup wizard (spec §3.4, §12).
 *
 * Active when VITE_PAYROLL_SETUP_USE_MOCK !== 'true' (the default). Every method
 * talks to a real OFPS endpoint over the shared axios instance (JWT-attached,
 * VITE_API_URL base) — there is NO dependency on mockApi here. The only methods
 * that are pure client-side are the what-if PREVIEW calculators (previewComputation
 * / getComputationBreakdown): there is no backend endpoint that computes a
 * *hypothetical* config without persisting, so they run the documented payroll
 * formulas locally — but always seeded from REAL employee data (review-summary),
 * never from a fake sample set.
 *
 * Design (REDESIGN.md realignment): the setup wizard is the configuration /
 * onboarding flow. The authoritative monthly run (compute → manager approval →
 * lock → pay) lives in Run Payroll (/admin/payroll/run); the wizard hands off to
 * it. The backend payroll processor also hard-requires HR-approved attendance, so
 * executing it from here would be both duplicative and impossible.
 */
import api from '../../../services/api';
import { TARGET_FIELDS } from '../config/constants';
import { buildMathConfig, computeEmployee } from '../utils/payrollMath';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Pay month/year from an ISO cycle-end date (the 20th of the pay month). */
function payPeriodFromIso(isoDate) {
  const [y, m] = (isoDate || '').split('-').map(Number);
  if (!y || !m) {
    const now = new Date();
    return { payMonth: MONTHS[now.getMonth()], payYear: now.getFullYear() };
  }
  return { payMonth: MONTHS[m - 1], payYear: y };
}

function currentPayPeriod() {
  const now = new Date();
  return { payMonth: MONTHS[now.getMonth()], payYear: now.getFullYear() };
}

/** buildMathConfig pinned to the real current pay cycle (never the June-2026 sample). */
function currentMathConfig(config) {
  const { payMonth, payYear } = currentPayPeriod();
  return buildMathConfig(config, { year: payYear, month: MONTHS.indexOf(payMonth) + 1 });
}

const ANOMALY_LABELS = {
  critical: 'error', error: 'error', high: 'error',
  warning: 'warning', medium: 'warning',
  low: 'info', info: 'info',
};

// In-memory bookkeeping so the polling hooks (useSync) work against a synchronous
// backend: startSync runs the sync, then status/summary read it back.
const syncJobs = new Map();
let jobSeq = 0;

// Anomaly details captured during getSyncSummary, keyed by id, for explainAnomaly.
const anomalyDetails = new Map();

/** Real synced employees for the current cycle: [{ employeeId, name, gross, lopDays, department }]. */
async function fetchEmployees() {
  const { payMonth, payYear } = currentPayPeriod();
  const { data } = await api.get(
    `/attendance/review-summary?payMonth=${encodeURIComponent(payMonth)}&payYear=${payYear}`,
  );
  const rows = Array.isArray(data) ? data : [];
  return rows.map((r) => ({
    employeeId: r.employeeId,
    name: r.employeeName,
    gross: r.salary || 0,
    lopDays: r.lopDays || 0,
    department: r.department,
    dailyRecords: r.dailyRecords || [],
  }));
}

// ── Field-mapping helpers (Step 4) ─────────────────────────────────────────────
// There is no backend field-mapping endpoint (the sync/import map HRMS columns to
// the fixed schema internally), so the SOURCE fields are derived from REAL synced
// attendance rather than a hard-coded sample, and matching is real name logic.
const TARGET_SOURCE_HINTS = {
  employeeId:  ['employeeid', 'empcode', 'emp', 'id'],
  date:        ['date', 'attdate', 'attendancedate', 'day'],
  status:      ['status', 'attstatus', 'attendance'],
  shift:       ['shift', 'shiftcode'],
  hoursWorked: ['hours', 'hoursworked', 'workhours'],
  location:    ['location', 'site', 'worklocation', 'branch'],
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const realApi = {
  // ── Step 2: HRMS connection test ─────────────────────────────────────────────
  async testConnection({ apiUrl, apiKey }) {
    const startedAt = Date.now();
    const { data } = await api.post('/attendance/test-connection', { apiBaseUrl: apiUrl, apiKey });
    const latencyMs = Date.now() - startedAt;
    if (!data?.success) {
      const e = new Error(data?.message || 'Connection failed.');
      e.code = data?.status || 'ERROR';
      throw e;
    }
    return { ok: true, latencyMs, serverVersion: data.status || 'HRMS' };
  },

  // ── Step 3: attendance sync ──────────────────────────────────────────────────
  async startSync({ to, source } = {}) {
    const { payMonth, payYear } = payPeriodFromIso(to);
    const jobId = `job_${++jobSeq}`;

    // Excel upload is not offered here any more: the legacy /attendance/import-excel treated 'A' as loss of pay
    // and was removed. Day-wise upload happens on the payroll run page (P/A/LOP/HL/HP codes).
    if (source === 'EXCEL') {
      const e = new Error('Excel upload is available on the payroll run page.');
      e.code = 'EXCEL_MOVED';
      throw e;
    }

    const { data } = await api.post('/attendance/sync-period', { payMonth, payYear });
    syncJobs.set(jobId, {
      payMonth, payYear, ok: data?.success !== false,
      synced: data?.synced ?? 0, message: data?.message,
    });
    return { jobId };
  },

  async getSyncStatus(jobId) {
    const job = syncJobs.get(jobId);
    if (!job) return { progress: 0, fetched: 0, total: 0, status: 'error' };
    if (!job.ok) return { progress: 100, fetched: 0, total: 0, status: 'error' };
    const total = job.synced || 0;
    return { progress: 100, fetched: total, total, status: 'complete' };
  },

  async getSyncSummary(jobId) {
    const job = syncJobs.get(jobId) || currentPayPeriod();
    const { payMonth, payYear } = job;
    const reviewParams = `?payMonth=${encodeURIComponent(payMonth)}&payYear=${payYear}`;
    const anomalyParams = `?month=${encodeURIComponent(payMonth)}&year=${payYear}`;

    const [reviewRes, anomalyRes] = await Promise.all([
      api.get(`/attendance/review-summary${reviewParams}`),
      api.get(`/admin/payroll/anomalies${anomalyParams}`).catch(() => ({ data: { anomalies: [] } })),
    ]);

    const rows = Array.isArray(reviewRes.data) ? reviewRes.data : [];
    const counts = { P: 0, A: 0, HD: 0, WO: 0, H: 0, LWP: 0 };
    let records = 0;
    rows.forEach((r) => {
      counts.P += (r.presentDays || 0) + (r.lateDays || 0);
      counts.A += r.absentDays || 0;
      counts.HD += r.halfDays || 0;
      counts.WO += r.weekOffDays || 0;
      records += r.totalRecords || 0;
    });

    anomalyDetails.clear();
    const rawAnomalies = Array.isArray(anomalyRes.data?.anomalies) ? anomalyRes.data.anomalies : [];
    const anomalies = rawAnomalies.map((a, i) => {
      const id = a.id || `an-${i + 1}`;
      const severity = ANOMALY_LABELS[String(a.severity || '').toLowerCase()] || 'warning';
      const label = a.message || a.label || `${a.type || 'Anomaly'}${a.employeeId ? ` — ${a.employeeId}` : ''}`;
      anomalyDetails.set(id, {
        severity, summary: a.message || label,
        suggestedFix: a.suggestedFix || a.action || 'Review this record before processing payroll.',
        records: a.employeeId ? [{ employeeId: a.employeeId, status: a.type || '' }] : [],
      });
      return { id, type: a.type || 'anomaly', severity, label };
    });

    const idx = MONTHS.indexOf(payMonth);
    const prevMonth = idx === 0 ? 12 : idx;
    const prevYear = idx === 0 ? payYear - 1 : payYear;
    const pad = (n) => String(n).padStart(2, '0');

    return {
      jobId,
      dateRange: { from: `${prevYear}-${pad(prevMonth)}-21`, to: `${payYear}-${pad(idx + 1)}-20` },
      employees: rows.length,
      records,
      counts,
      anomalies,
    };
  },

  async explainAnomaly(anomalyId) {
    return anomalyDetails.get(anomalyId)
      || { severity: 'info', summary: 'No detail available.', suggestedFix: '', records: [] };
  },

  // ── Step 4: field mapping (source fields derived from REAL synced attendance) ──
  async getTargetFields() {
    return TARGET_FIELDS;
  },

  async getSourceFields() {
    const employees = await fetchEmployees().catch(() => []);
    const first = employees[0];
    const day = first?.dailyRecords?.[0] || {};
    // Real attendance dimensions present in the synced data.
    const fields = [
      { key: 'employeeId', sample: first?.employeeId || '' },
      { key: 'date',       sample: day.date || '' },
      { key: 'status',     sample: day.status || '' },
      { key: 'source',     sample: day.source || '' },
      { key: 'department', sample: first?.department || '' },
    ];
    return fields.filter((f) => f.key);
  },

  async autoSuggestMapping(sourceFields = [], targetFields = TARGET_FIELDS) {
    const sources = (sourceFields || []).map((s) => ({ ...s, n: norm(s.key) }));
    return (targetFields || TARGET_FIELDS).map((t) => {
      const hints = TARGET_SOURCE_HINTS[t.key] || [norm(t.key)];
      let best = null;
      for (const src of sources) {
        const exact = hints.some((h) => src.n === h);
        const partial = hints.some((h) => src.n.includes(h) || h.includes(src.n));
        if (exact) { best = { source: src.key, confidence: 0.95, reason: `Exact name match (${src.key}).` }; break; }
        if (partial && !best) best = { source: src.key, confidence: 0.75, reason: `Name match (${src.key}).` };
      }
      return best
        ? { target: t.key, ...best }
        : { target: t.key, source: '', confidence: 0, reason: 'No matching field in the synced data — map manually if needed.' };
    });
  },

  async validateMapping(mapping = []) {
    const required = TARGET_FIELDS.filter((t) => t.required).map((t) => t.key);
    const mapped = new Set(mapping.filter((m) => m.source).map((m) => m.target));
    const missingRequired = required.filter((k) => !mapped.has(k));
    return { ok: missingRequired.length === 0, missingRequired };
  },

  // ── Step 5: real employees for the what-if simulator ──────────────────────────
  async getEmployees() {
    return fetchEmployees();
  },

  // ── Step 5/7: what-if PREVIEW (client calculator over REAL employee data) ─────
  async previewComputation({ employee, config }) {
    return { breakdown: computeEmployee(employee, currentMathConfig(config)) };
  },

  async getComputationBreakdown(employeeId, _dryRunRef, config) {
    const employees = await fetchEmployees().catch(() => []);
    const emp = employees.find((e) => e.employeeId === employeeId) || employees[0];
    if (!emp) return { steps: [] };
    return { steps: computeEmployee(emp, currentMathConfig(config)).steps };
  },

  // ── Step 6: config drift vs the CURRENT persisted settings (real) ─────────────
  async diffAgainstLastCycle(config) {
    const { data } = await api.get('/settings').catch(() => ({ data: {} }));
    const baseline = {
      lopMethod: 'CALENDAR', // fixed — LOP is calendar-days-only, not configurable
      tdsRegime: data?.taxRegime || 'NEW',
    };
    const fields = [
      ['lopMethod', 'LOP method'],
      ['tdsRegime', 'TDS regime'],
    ];
    const changes = [];
    fields.forEach(([key, label]) => {
      if (config[key] != null && String(config[key]) !== String(baseline[key])) {
        changes.push({ field: label, from: String(baseline[key]), to: String(config[key]) });
      }
    });
    return { changes };
  },

  // ── Step 7: dry run — REAL synced employees + the documented preview engine ────
  async runDryRun({ config } = {}) {
    const { payMonth, payYear } = currentPayPeriod();
    const monthNum = MONTHS.indexOf(payMonth) + 1;
    const mc = buildMathConfig(config, { year: payYear, month: monthNum });
    const { data } = await api.get(
      `/attendance/review-summary?payMonth=${encodeURIComponent(payMonth)}&payYear=${payYear}`,
    );
    const rows = Array.isArray(data) ? data : [];
    const results = rows.map((r) => {
      const emp = { employeeId: r.employeeId, name: r.employeeName, gross: r.salary || 0, lopDays: r.lopDays || 0, department: r.department };
      return { ...computeEmployee(emp, mc), department: r.department, lopDays: r.lopDays || 0 };
    });

    const errors = [];
    const warnings = [];
    results.forEach((r) => {
      if (r.gross > 0 && r.net <= 0) errors.push(`Net pay for ${r.employeeId} is not positive (${r.net}).`);
      if (r.net > 0 && r.net < 15000) warnings.push(`${r.name} (${r.employeeId}) net is below ₹15,000.`);
    });
    if (results.length === 0) warnings.push('No synced employees found for the current cycle — sync attendance first.');

    return {
      ok: errors.length === 0,
      runRef: `dry_${Date.now()}`,
      year: payYear,
      month: monthNum,
      errors, warnings,
      sampleResults: results.slice(0, 6).map((r) => ({
        employeeId: r.employeeId, name: r.name, gross: r.gross, department: r.department,
        lop: r.lop, lopDays: r.lopDays, deductions: r.totalDeductions, net: r.net,
      })),
    };
  },

  // ── Step 8: finish setup — PERSIST configuration (real settings writes) ───────
  async execute({ config } = {}) {
    const cfg = config || {};
    const tasks = [];
    // LOP is fixed to calendar-days (not admin-configurable) — nothing to persist here.
    const settingsPatch = {};
    if (cfg.tdsRegime) settingsPatch.taxRegime = cfg.tdsRegime;
    if (cfg.payDateRule) {
      settingsPatch.payDay = cfg.payDateRule === 'LAST_WORKING_DAY'
        ? 'Last working day of month'
        : cfg.payDateRule === 'FIXED_DAY'
          ? `Fixed day ${cfg.payDateValue || ''}`.trim()
          : `Custom ${cfg.payDateValue || ''}`.trim();
    }
    if (Object.keys(settingsPatch).length) tasks.push(api.put('/settings', settingsPatch));
    await Promise.all(tasks);

    return {
      ok: true,
      runRef: `setup_${Date.now()}`,
      report: {
        generatedAt: new Date().toISOString(),
        configSaved: true,
        savedItems: [
          cfg.tdsRegime ? `TDS regime → ${cfg.tdsRegime}` : null,
          settingsPatch.payDay ? `Pay date → ${settingsPatch.payDay}` : null,
        ].filter(Boolean),
      },
    };
  },

  // ── Step 9: report = the persisted configuration snapshot ────────────────────
  async getReport(runRef) {
    const { data } = await api.get('/settings');
    return {
      runRef,
      generatedAt: new Date().toISOString(),
      companyName: data?.companyName,
      lopMethod: data?.lopFormula || data?.lopCalculationMethod,
      taxRegime: data?.taxRegime,
      payDay: data?.payDay,
      summary: 'Payroll configuration saved to company settings. Process the run in Run Payroll.',
    };
  },

  // ── Optional AI assist (hidden unless VITE_PAYROLL_SETUP_AI_ASSIST=true) ──────
  // No general-purpose AI endpoint exists; return an honest notice rather than a
  // fabricated answer. (AssistPanel does not render unless the flag is on.)
  async explainAssist() {
    return {
      answer: 'AI assist is not configured on this deployment. Use the Computation '
        + 'Breakdown and dry-run preview to understand any figure.',
    };
  },
};

export default realApi;
