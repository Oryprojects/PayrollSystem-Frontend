import { describe, it, expect } from 'vitest';
import { hrmsSchema, configSchema, defaultConfig } from '../schemas/schemas';

describe('hrmsSchema', () => {
  it('rejects a missing API key', () => {
    const r = hrmsSchema.safeParse({ apiUrl: 'https://x.com', apiKey: '' });
    expect(r.success).toBe(false);
  });

  it('rejects a non-URL endpoint', () => {
    const r = hrmsSchema.safeParse({ apiUrl: 'not-a-url', apiKey: 'longenough' });
    expect(r.success).toBe(false);
  });

  it('accepts a valid url + key', () => {
    const r = hrmsSchema.safeParse({ apiUrl: 'https://hrms.x/api', apiKey: 'secret-key-1' });
    expect(r.success).toBe(true);
  });
});

describe('configSchema', () => {
  it('accepts the defaults', () => {
    expect(configSchema.safeParse(defaultConfig).success).toBe(true);
  });

  it('rejects a salary template summing over 100%', () => {
    const bad = {
      ...defaultConfig,
      salaryTemplate: { basicPct: 80, hraPctOfBasic: 40, daPct: 20, conveyancePct: 5, medicalPct: 5 },
    };
    expect(configSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects an unknown LOP method', () => {
    expect(configSchema.safeParse({ ...defaultConfig, lopMethod: 'NOPE' }).success).toBe(false);
  });
});
