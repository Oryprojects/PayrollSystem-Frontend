/** What the screens that change an employee's status share (the Edit form and the list's "Change Status"). */

export const EMPLOYEE_STATUSES = ['Active', 'Probation', 'Notice Period', 'On Leave', 'Terminated', 'Absconded', 'Deceased'];

/** Statuses that mean the person has left (the server's EmployeeStatuses.EXITED). */
export const hasLeft = (status) => ['Terminated', 'Absconded', 'Deceased'].includes(status);

/** Statuses that carry a last working day. */
export const carriesLastWorkingDay = (status) => status === 'Notice Period' || hasLeft(status);

/** What the termination e-mail pop-up hands back, as fields of the employee update. Untyped wording is left to the server. */
export const terminationChanges = ({ lastWorkingDay, assetHandover, fnfTimeline, personalEmail }) => ({
  lastWorkingDay,
  ...(assetHandover !== null && { terminationAssetHandover: assetHandover }),
  ...(fnfTimeline !== null && { terminationFnfTimeline: fnfTimeline }),
  ...(personalEmail !== null && { personalEmail }),
});
