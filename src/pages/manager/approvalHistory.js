/**
 * Why an approval that is waiting for its Reporting Manager is waiting again: the newest decision on it (the list is newest first) is a
 * Reset with a reason, which is what the server writes when a figure changed after the sign-off. A department that was never
 * decided, or whose newest decision is a sign-off or a rejection, has nothing to explain. Null when there is nothing to say.
 */
export function reopenedBecause(decisions, runId, department) {
  const latest = (decisions || []).find((d) => String(d.runId) === String(runId) && d.department === department);
  return latest && latest.decision === 'Reset' && latest.reason ? latest.reason : null;
}

/** The register rows an approval covers: the people who report to that Reporting Manager (its `employeeIds`). */
export function rowsOf(approval, register) {
  const ids = new Set(approval?.employeeIds || []);
  return (register || []).filter((r) => ids.has(r.employeeId));
}
