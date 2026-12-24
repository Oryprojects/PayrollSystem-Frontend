/**
 * Durable draft persistence for the wizard (spec §6). localStorage (not session)
 * so the draft survives closing the tab → "Resume Later".
 */
import { DRAFT_STORAGE_KEY } from '../config/constants';

export function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.currentStep !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraft(state) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* quota / serialization errors are non-fatal for a draft */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function hasDraft() {
  return !!loadDraft();
}
