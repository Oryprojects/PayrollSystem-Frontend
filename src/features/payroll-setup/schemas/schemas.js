/**
 * Zod schemas for the wizard's form steps (RHF resolver). Per CLAUDE.md §11,
 * no hand-rolled validation.
 */
import { z } from 'zod';

// ── Step 2: HRMS Integration Setup ────────────────────────────────────────────
export const hrmsSchema = z.object({
  apiUrl: z
    .string()
    .trim()
    .min(1, 'API URL is required')
    .url('Enter a valid URL (https://…)'),
  apiKey: z
    .string()
    .trim()
    .min(1, 'API Key is required')
    .min(8, 'API Key looks too short'),
  sourceLabel: z.string().trim().optional().or(z.literal('')),
});

// ── Step 5: Configuration Settings ────────────────────────────────────────────
export const salaryTemplateSchema = z
  .object({
    basicPct: z.coerce.number().min(0).max(100),
    hraPctOfBasic: z.coerce.number().min(0).max(100),
    daPct: z.coerce.number().min(0).max(100),
    conveyancePct: z.coerce.number().min(0).max(100),
    medicalPct: z.coerce.number().min(0).max(100),
  })
  .refine(
    (t) => t.basicPct + t.daPct + t.conveyancePct + t.medicalPct <= 100,
    {
      message: 'Basic + DA + Conveyance + Medical must be ≤ 100% (Special is the balance)',
      path: ['basicPct'],
    },
  );

export const configSchema = z.object({
  attendanceSource: z.enum(['HRMS_API', 'EXCEL']),
  lopMethod: z.enum(['CALENDAR']),
  pfOnFull: z.boolean(),
  ptFinancialYear: z.string().min(1),
  tdsRegime: z.enum(['NEW', 'OLD']),
  payDateRule: z.enum(['LAST_WORKING_DAY', 'FIXED_DAY', 'CUSTOM']),
  payDateValue: z.string().optional().or(z.literal('')),
  salaryTemplate: salaryTemplateSchema,
});

/** Sensible defaults for the config form. */
export const defaultConfig = {
  attendanceSource: 'HRMS_API',
  lopMethod: 'CALENDAR',
  pfOnFull: false,
  ptFinancialYear: '2025-26',
  tdsRegime: 'NEW',
  payDateRule: 'LAST_WORKING_DAY',
  payDateValue: '',
  salaryTemplate: {
    basicPct: 50,
    hraPctOfBasic: 40,
    daPct: 10,
    conveyancePct: 3,
    medicalPct: 2,
  },
};
