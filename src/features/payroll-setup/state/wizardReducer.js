/**
 * Pure reducer for the payroll-setup wizard (spec §3.3). Step numbers are 1-based
 * and map onto the 9 steps in §5. The reducer is the single owner of navigation,
 * per-step data, gating inputs, the activity log, and UI prefs.
 */

export const TOTAL_STEPS = 9;

export const STEP_KEYS = {
  1: 'welcome',
  2: 'hrms',
  3: 'sync',
  4: 'mapping',
  5: 'config',
  6: 'review',
  7: 'dryRun',
  8: 'confirm',
  9: 'complete',
};

export function createInitialState() {
  return {
    draftId: null,
    currentStep: 1,
    furthestStep: 1,
    data: {
      hrms: null,      // { apiUrl, apiKey, sourceLabel, connectionOk, testedKey, testedUrl }
      sync: null,      // { jobId, status, summary }
      mapping: null,   // { rows:[{target,source,confidence,reason}], valid, missingRequired }
      config: null,    // { ...configForm, valid }
      review: null,    // { hasBlockingErrors }
      dryRun: null,    // { ok, errors, warnings, sampleResults, acknowledged }
      execution: null, // { ok, runRef, report }
    },
    status: {},        // { [step]: 'idle'|'in-progress'|'complete'|'error' }
    activity: [],      // append-only decision log
    prefs: { reducedMotion: null, expandBreakdown: false },
    updatedAt: null,
  };
}

export const ACTIONS = {
  GOTO: 'GOTO',
  NEXT: 'NEXT',
  PREV: 'PREV',
  SET_DATA: 'SET_DATA',
  SET_STATUS: 'SET_STATUS',
  LOG_ACTIVITY: 'LOG_ACTIVITY',
  SET_PREF: 'SET_PREF',
  RESTORE: 'RESTORE',
  RESET: 'RESET',
};

function stamp(state) {
  return { ...state, updatedAt: new Date().toISOString() };
}

export function wizardReducer(state, action) {
  switch (action.type) {
    case ACTIONS.GOTO: {
      const target = Math.min(Math.max(1, action.step), TOTAL_STEPS);
      // Only allow forward jumps to already-reached steps; back is always allowed.
      if (target > state.furthestStep) return state;
      return stamp({ ...state, currentStep: target });
    }

    case ACTIONS.NEXT: {
      const next = Math.min(state.currentStep + 1, TOTAL_STEPS);
      return stamp({
        ...state,
        currentStep: next,
        furthestStep: Math.max(state.furthestStep, next),
      });
    }

    case ACTIONS.PREV: {
      const prev = Math.max(state.currentStep - 1, 1);
      return stamp({ ...state, currentStep: prev });
    }

    case ACTIONS.SET_DATA: {
      const key = action.key;
      const merged = { ...(state.data[key] || {}), ...action.value };
      return stamp({ ...state, data: { ...state.data, [key]: merged } });
    }

    case ACTIONS.SET_STATUS:
      return stamp({
        ...state,
        status: { ...state.status, [action.step]: action.value },
      });

    case ACTIONS.LOG_ACTIVITY:
      return stamp({
        ...state,
        activity: [
          ...state.activity,
          { at: new Date().toISOString(), actor: action.actor || 'Admin', message: action.message },
        ],
      });

    case ACTIONS.SET_PREF:
      return stamp({ ...state, prefs: { ...state.prefs, [action.key]: action.value } });

    case ACTIONS.RESTORE:
      return { ...action.state };

    case ACTIONS.RESET:
      return stamp({ ...createInitialState(), draftId: action.draftId ?? null });

    default:
      return state;
  }
}

// ── Action creators ───────────────────────────────────────────────────────────
export const actions = {
  goto: (step) => ({ type: ACTIONS.GOTO, step }),
  next: () => ({ type: ACTIONS.NEXT }),
  prev: () => ({ type: ACTIONS.PREV }),
  setData: (key, value) => ({ type: ACTIONS.SET_DATA, key, value }),
  setStatus: (step, value) => ({ type: ACTIONS.SET_STATUS, step, value }),
  logActivity: (message, actor) => ({ type: ACTIONS.LOG_ACTIVITY, message, actor }),
  setPref: (key, value) => ({ type: ACTIONS.SET_PREF, key, value }),
  restore: (s) => ({ type: ACTIONS.RESTORE, state: s }),
  reset: (draftId) => ({ type: ACTIONS.RESET, draftId }),
};

/**
 * Gating selector — can the user advance from the given step?
 * Returns { ok, reason }. `reason` is shown in the disabled-Next tooltip.
 */
export function canProceed(state, step = state.currentStep) {
  const d = state.data;
  switch (step) {
    case 1:
      return { ok: true };
    case 2: {
      const h = d.hrms;
      // Fallback path: no HRMS key — proceed with an Excel upload instead.
      if (h?.useExcelFallback) return { ok: true };
      if (!h?.apiKey) return { ok: false, reason: 'Enter an API Key or switch to Excel upload' };
      if (!(h.connectionOk && h.testedKey === h.apiKey && h.testedUrl === h.apiUrl)) {
        return { ok: false, reason: 'Run a successful Connection Test' };
      }
      return { ok: true };
    }
    case 3:
      return d.sync?.status === 'complete'
        ? { ok: true }
        : { ok: false, reason: 'Complete the attendance sync' };
    case 4:
      return d.mapping?.valid
        ? { ok: true }
        : { ok: false, reason: 'Map all required fields' };
    case 5:
      return d.config?.valid
        ? { ok: true }
        : { ok: false, reason: 'Resolve configuration errors' };
    case 6:
      return d.review?.hasBlockingErrors
        ? { ok: false, reason: 'Fix the highlighted issues' }
        : { ok: true };
    case 7: {
      const r = d.dryRun;
      if (!r?.ok) return { ok: false, reason: 'Dry run must pass with no errors' };
      if (r.warnings?.length && !r.acknowledged) {
        return { ok: false, reason: 'Acknowledge the warnings to continue' };
      }
      return { ok: true };
    }
    case 8:
      return d.execution?.ok
        ? { ok: true }
        : { ok: false, reason: 'Execute to finish' };
    default:
      return { ok: true };
  }
}
