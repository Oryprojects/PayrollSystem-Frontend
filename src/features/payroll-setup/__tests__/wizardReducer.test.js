import { describe, it, expect } from 'vitest';
import {
  wizardReducer, createInitialState, actions, canProceed, TOTAL_STEPS,
} from '../state/wizardReducer';

const init = () => createInitialState();

describe('wizardReducer — navigation', () => {
  it('NEXT advances and tracks furthestStep', () => {
    let s = init();
    s = wizardReducer(s, actions.next());
    expect(s.currentStep).toBe(2);
    expect(s.furthestStep).toBe(2);
  });

  it('PREV does not go below 1', () => {
    let s = init();
    s = wizardReducer(s, actions.prev());
    expect(s.currentStep).toBe(1);
  });

  it('NEXT never exceeds TOTAL_STEPS', () => {
    let s = init();
    for (let i = 0; i < 20; i++) s = wizardReducer(s, actions.next());
    expect(s.currentStep).toBe(TOTAL_STEPS);
  });

  it('GOTO only allows jumping to already-reached steps', () => {
    let s = init();
    s = wizardReducer(s, actions.next()); // furthest = 2
    const blocked = wizardReducer(s, actions.goto(5));
    expect(blocked.currentStep).toBe(2); // unchanged
    const ok = wizardReducer(s, actions.goto(1));
    expect(ok.currentStep).toBe(1);
  });
});

describe('wizardReducer — data, activity, prefs', () => {
  it('SET_DATA merges into the named slice', () => {
    let s = init();
    s = wizardReducer(s, actions.setData('hrms', { apiKey: 'k' }));
    s = wizardReducer(s, actions.setData('hrms', { apiUrl: 'https://x' }));
    expect(s.data.hrms).toEqual({ apiKey: 'k', apiUrl: 'https://x' });
  });

  it('LOG_ACTIVITY appends with actor + message', () => {
    let s = init();
    s = wizardReducer(s, actions.logActivity('did a thing', 'Admin'));
    expect(s.activity).toHaveLength(1);
    expect(s.activity[0]).toMatchObject({ actor: 'Admin', message: 'did a thing' });
  });

  it('SET_PREF updates prefs', () => {
    let s = init();
    s = wizardReducer(s, actions.setPref('expandBreakdown', true));
    expect(s.prefs.expandBreakdown).toBe(true);
  });

  it('RESET returns a clean state with a new draftId', () => {
    let s = init();
    s = wizardReducer(s, actions.next());
    s = wizardReducer(s, actions.reset('draft_x'));
    expect(s.currentStep).toBe(1);
    expect(s.draftId).toBe('draft_x');
    expect(s.activity).toHaveLength(0);
  });
});

describe('wizardReducer — canProceed gating', () => {
  it('step 1 is always passable', () => {
    expect(canProceed(init(), 1).ok).toBe(true);
  });

  it('step 2 requires a tested key matching the current key', () => {
    let s = init();
    s = wizardReducer(s, actions.setData('hrms', { apiKey: 'k', apiUrl: 'u' }));
    expect(canProceed(s, 2).ok).toBe(false);
    s = wizardReducer(s, actions.setData('hrms', { connectionOk: true, testedKey: 'k', testedUrl: 'u' }));
    expect(canProceed(s, 2).ok).toBe(true);
    // editing the key invalidates the prior success
    s = wizardReducer(s, actions.setData('hrms', { apiKey: 'k2' }));
    expect(canProceed(s, 2).ok).toBe(false);
  });

  it('step 7 needs ok dry run and acknowledged warnings', () => {
    let s = init();
    s = wizardReducer(s, actions.setData('dryRun', { ok: true, warnings: ['w'], acknowledged: false }));
    expect(canProceed(s, 7).ok).toBe(false);
    s = wizardReducer(s, actions.setData('dryRun', { acknowledged: true }));
    expect(canProceed(s, 7).ok).toBe(true);
  });

  it('step 7 with errors cannot proceed', () => {
    let s = init();
    s = wizardReducer(s, actions.setData('dryRun', { ok: false, errors: ['e'], warnings: [] }));
    expect(canProceed(s, 7).ok).toBe(false);
  });
});
