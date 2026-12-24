import React, { createContext, useContext, useState, useCallback } from 'react';
import api from '../services/api';

const PayrollRunContext = createContext(null);

const STORAGE_KEY = 'ofps_active_run_id';

// ── Target payroll FSM (REDESIGN.md §2) — exactly these 9 states ──────────────
export const RUN_STATUSES = [
  'DRAFT',
  'ATTENDANCE_REVIEW',
  'ATTENDANCE_LOCKED',
  'PROCESSING',
  'COMPUTED',
  'MANAGER_REVIEW',
  'APPROVED',
  'PAYMENT_INITIATED',
  'PAID',
];

/** Ordinal position of a status in the happy path (-1 if unknown). */
export const statusIndex = (status) => RUN_STATUSES.indexOf(status);

export function PayrollRunProvider({ children }) {
  const [currentRun, setCurrentRun] = useState(null);
  const [runId, setRunId]           = useState(() => localStorage.getItem(STORAGE_KEY));
  const [status, setStatus]         = useState(null);
  const [isLoading, setIsLoading]   = useState(false);
  const [error, setError]           = useState(null);

  // ── "Synced THIS visit" flag ────────────────────────────────────────────────
  // Whether a real HRMS sync or Excel upload has succeeded since Stage 1 (Get
  // Attendance) was last opened. Deliberately NOT derived from whether the run
  // has any attendance rows in the DB — a DRAFT run can carry rows synced days
  // ago in an earlier session, and showing those as "✓ In sync" (or letting
  // Next: Check & Lock proceed on them) claims a verification that never
  // happened this visit. Reset on every fresh visit to Stage 1; set only by an
  // actual successful sync/upload call.
  const [attendanceSyncedThisVisit, setAttendanceSyncedThisVisit] = useState(false);
  const markAttendanceSynced = useCallback(() => setAttendanceSyncedThisVisit(true), []);
  const resetAttendanceSyncedFlag = useCallback(() => setAttendanceSyncedThisVisit(false), []);

  // ── Persist runId to localStorage whenever it changes ──────────────────────
  const persistRunId = useCallback((id) => {
    setRunId(id);
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else     localStorage.removeItem(STORAGE_KEY);
  }, []);

  // ── Clear the active run (e.g. after a PAID run is closed, or the backend
  // says it's gone) — declared before refreshRun so refreshRun's dependency
  // array can reference it without a temporal-dead-zone crash. This ordering
  // bug ("Cannot access 'clearRun' before initialization") previously broke
  // every render of the payroll wizard.
  const clearRun = useCallback(() => {
    setCurrentRun(null);
    setStatus(null);
    persistRunId(null);
    setAttendanceSyncedThisVisit(false);
  }, [persistRunId]);

  // ── Hydrate from server ─────────────────────────────────────────────────────
  const refreshRun = useCallback(async (id) => {
    const targetId = id || runId;
    if (!targetId) return;
    setIsLoading(true);
    setError(null);
    try {
      const { data: resp } = await api.get(`/v1/payroll/runs/${targetId}`);
      if (resp.success && resp.data) {
        setCurrentRun(resp.data);
        setStatus(resp.data.status);
        persistRunId(resp.data.id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load payroll run');
      if (err.response?.status === 404 || (err.response?.data?.message && err.response.data.message.includes('not found'))) {
        try {
          const { data: activeResp } = await api.get('/v1/payroll/runs/active');
          if (activeResp?.success && activeResp.data) {
            setCurrentRun(activeResp.data);
            setStatus(activeResp.data.status);
            persistRunId(activeResp.data.id);
            return;
          }
        } catch { /* ignore fallback error */ }
        clearRun();
      }
    } finally {
      setIsLoading(false);
    }
  }, [runId, persistRunId, clearRun]);

  // ── Create a new run ────────────────────────────────────────────────────────
  const createRun = useCallback(async (periodLabel, cycleStart, cycleEnd, payDate) => {
    setIsLoading(true);
    setError(null);
    try {
      const { data: resp } = await api.post('/v1/payroll/runs', {
        periodLabel,
        cycleStart: cycleStart.toString(),
        cycleEnd:   cycleEnd.toString(),
        payDate:    payDate.toString(),
      });
      if (resp.success && resp.data) {
        setCurrentRun(resp.data);
        setStatus(resp.data.status);
        persistRunId(resp.data.id);
        return resp.data;
      }
      throw new Error(resp.message || 'Failed to create run');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to create payroll run';
      setError(msg);
      throw new Error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [persistRunId]);

  // ── Transition status ───────────────────────────────────────────────────────
  const transitionStatus = useCallback(async (targetStatus) => {
    if (!runId) throw new Error('No active payroll run');
    setIsLoading(true);
    setError(null);
    try {
      const { data: resp } = await api.patch(`/v1/payroll/runs/${runId}/status`, {
        targetStatus,
      });
      if (resp.success && resp.data) {
        setCurrentRun(resp.data);
        setStatus(resp.data.status);
        return resp.data;
      }
      throw new Error(resp.message || 'Transition failed');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Status transition failed';
      setError(msg);
      throw new Error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [runId]);

  // ── Gate check: is the run currently in one of the given FSM states? ────────
  // Accepts a single status string or an array of statuses.
  const canAccess = useCallback((requiredStatus) => {
    if (!currentRun) return false;
    const allowed = Array.isArray(requiredStatus) ? requiredStatus : [requiredStatus];
    return allowed.includes(currentRun.status);
  }, [currentRun]);

  // ── Has the run progressed past (or reached) a given state? ─────────────────
  const hasReached = useCallback((targetStatus) => {
    if (!currentRun) return false;
    return statusIndex(currentRun.status) >= statusIndex(targetStatus);
  }, [currentRun]);

  return (
    <PayrollRunContext.Provider value={{
      currentRun,
      runId,
      status,
      isLoading,
      error,
      createRun,
      refreshRun,
      transitionStatus,
      canAccess,
      hasReached,
      clearRun,
      attendanceSyncedThisVisit,
      markAttendanceSynced,
      resetAttendanceSyncedFlag,
    }}>
      {children}
    </PayrollRunContext.Provider>
  );
}

export function usePayrollRun() {
  const ctx = useContext(PayrollRunContext);
  if (!ctx) throw new Error('usePayrollRun must be used inside PayrollRunProvider');
  return ctx;
}

export default PayrollRunContext;
