import { describe, it, expect } from 'vitest';
import {
  STAGES,
  runStageFor,
  maxOpenableStageFor,
  canOpenStage,
  lockReasonFor,
  viewedStageFromPath,
  BASE,
} from './wizardStages';

// QA bug RUN-UI-002: the stepper navigated anywhere on click, so an admin on a
// DRAFT run could open "Calculate Salaries" (Step 3) or type /paid and land on
// Step 7. These pin the one gate that the stepper, the footer Next button and
// the layout's route guard all share.

describe('maxOpenableStageFor', () => {
  it('lets a DRAFT run reach Check & Lock but no further', () => {
    // Stage 1's action is the attendance sync, which deliberately leaves the run
    // in DRAFT — so Stage 2 must stay reachable or you could never lock.
    expect(maxOpenableStageFor('DRAFT')).toBe(2);
  });

  it.each([
    ['ATTENDANCE_REVIEW', 2],
    ['ATTENDANCE_LOCKED', 3],
    ['PROCESSING', 3],
    ['COMPUTED', 4],
    ['MANAGER_REVIEW', 5],
    ['APPROVED', 6],
    ['PAYMENT_INITIATED', 7],
    ['PAID', 7],
  ])('%s opens up to stage %i', (status, ceiling) => {
    expect(maxOpenableStageFor(status)).toBe(ceiling);
  });

  it('falls back to the DRAFT ceiling for an unknown status', () => {
    expect(maxOpenableStageFor(undefined)).toBe(2);
    expect(maxOpenableStageFor('SOMETHING_NEW')).toBe(2);
  });

  it('never drops below the stage the run has actually reached', () => {
    for (const status of Object.keys({
      DRAFT: 1, ATTENDANCE_REVIEW: 1, ATTENDANCE_LOCKED: 1, PROCESSING: 1,
      COMPUTED: 1, MANAGER_REVIEW: 1, APPROVED: 1, PAYMENT_INITIATED: 1, PAID: 1,
    })) {
      expect(maxOpenableStageFor(status)).toBeGreaterThanOrEqual(runStageFor(status));
    }
  });
});

describe('canOpenStage — the exact QA repro', () => {
  it('blocks Step 3 from a DRAFT run even after attendance is synced', () => {
    expect(canOpenStage(3, 'DRAFT')).toBe(false);
  });

  it('blocks Step 5 (Manager Approval) from a DRAFT run', () => {
    expect(canOpenStage(5, 'DRAFT')).toBe(false);
  });

  it('blocks a direct jump to Step 7 (Paid) from a DRAFT run', () => {
    expect(canOpenStage(7, 'DRAFT')).toBe(false);
  });

  it('allows Step 3 once attendance is locked', () => {
    expect(canOpenStage(3, 'ATTENDANCE_LOCKED')).toBe(true);
  });

  it('still blocks Step 3 while the run only sits at ATTENDANCE_REVIEW', () => {
    expect(canOpenStage(3, 'ATTENDANCE_REVIEW')).toBe(false);
  });

  it('always allows going BACK to an already-reached stage', () => {
    expect(canOpenStage(1, 'APPROVED')).toBe(true);
    expect(canOpenStage(3, 'PAID')).toBe(true);
  });
});

describe('canOpenStage — Stage 2 requires a sync this visit while DRAFT', () => {
  it('blocks Step 2 on a DRAFT run that has not synced this visit', () => {
    expect(canOpenStage(2, 'DRAFT', false)).toBe(false);
  });

  it('allows Step 2 on a DRAFT run once this visit has synced', () => {
    expect(canOpenStage(2, 'DRAFT', true)).toBe(true);
  });

  it('defaults to the old FSM-only behaviour when the flag is omitted (back-compat)', () => {
    expect(canOpenStage(2, 'DRAFT')).toBe(true);
  });

  it('never gates Step 2 once the run has moved past DRAFT, synced or not', () => {
    expect(canOpenStage(2, 'ATTENDANCE_REVIEW', false)).toBe(true);
    expect(canOpenStage(2, 'ATTENDANCE_LOCKED', false)).toBe(true);
  });

  it('still blocks Step 1 from being treated as locked by the new check', () => {
    expect(canOpenStage(1, 'DRAFT', false)).toBe(true);
  });
});

describe('lockReasonFor', () => {
  it('tells the user what to do, naming the blocking step', () => {
    expect(lockReasonFor(3)).toBe('Lock attendance in Step 2 before calculating salaries.');
  });

  it('has a reason for every gateable stage', () => {
    for (const n of [3, 4, 5, 6, 7]) {
      expect(lockReasonFor(n)).toMatch(/\S/);
    }
  });

  it('falls back to a generic reason rather than undefined', () => {
    expect(lockReasonFor(99)).toBe('Complete the earlier steps first.');
  });
});

describe('route ↔ stage mapping stays consistent', () => {
  it('every stage path resolves back to its own number', () => {
    for (const stage of STAGES) {
      expect(viewedStageFromPath(stage.path)).toBe(stage.number);
    }
  });

  it('the index route resolves to stage 1', () => {
    expect(viewedStageFromPath(BASE)).toBe(1);
    expect(viewedStageFromPath(`${BASE}/`)).toBe(1);
  });
});
