/** Interns and people in probation have no paid leave. The server keeps a note starting like this on a row it applied that to. */
export const isNoPaidLeaveNote = (note) => typeof note === 'string' && note.startsWith('No paid leave');

/** "Asha (E1): No paid leave (…): 26 May marked as leave, counted as LOP." */
export const leaveLine = (name, employeeId, note) => `${name || employeeId} (${employeeId}): ${note}`;
