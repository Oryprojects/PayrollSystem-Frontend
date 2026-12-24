/**
 * Wizard context — owns the reducer, mirrors every change to localStorage for
 * durable resume, and exposes a small `useWizard()` API (spec §3.3, §6).
 */
import React, { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import {
  wizardReducer, createInitialState, actions, canProceed, STEP_KEYS, TOTAL_STEPS,
} from './wizardReducer';
import { loadDraft, saveDraft, clearDraft } from './persistence';

const WizardContext = createContext(null);

function init() {
  const draft = loadDraft();
  if (draft) return { ...createInitialState(), ...draft, _hadDraft: true };
  const fresh = createInitialState();
  fresh.draftId = `draft_${Date.now()}`;
  return fresh;
}

export function WizardProvider({ children }) {
  const [state, dispatch] = useReducer(wizardReducer, undefined, init);

  // Whether a draft existed at mount (drives the ResumeBanner). Captured once,
  // via state so it is not read from a ref during render.
  const [hadDraftAtMount] = useState(() => state._hadDraft === true);

  // Mirror to localStorage on every change (except the transient _hadDraft flag).
  useEffect(() => {
    const { _hadDraft, ...persistable } = state;
    saveDraft(persistable);
  }, [state]);

  const api = useMemo(() => ({
    state,
    dispatch,
    // navigation
    goto: (step) => dispatch(actions.goto(step)),
    next: () => dispatch(actions.next()),
    prev: () => dispatch(actions.prev()),
    // data + status
    setData: (key, value) => dispatch(actions.setData(key, value)),
    setStatus: (step, value) => dispatch(actions.setStatus(step, value)),
    logActivity: (message, actor) => dispatch(actions.logActivity(message, actor)),
    setPref: (key, value) => dispatch(actions.setPref(key, value)),
    // draft lifecycle
    restart: () => {
      clearDraft();
      dispatch(actions.reset(`draft_${Date.now()}`));
    },
    restore: (s) => dispatch(actions.restore(s)),
    // selectors
    canProceed: (step) => canProceed(state, step),
    stepKey: STEP_KEYS[state.currentStep],
    totalSteps: TOTAL_STEPS,
    hadDraftAtMount,
  }), [state, hadDraftAtMount]);

  return <WizardContext.Provider value={api}>{children}</WizardContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- co-locating the hook with its provider is intentional
export function useWizard() {
  const ctx = useContext(WizardContext);
  if (!ctx) throw new Error('useWizard must be used within a WizardProvider');
  return ctx;
}
