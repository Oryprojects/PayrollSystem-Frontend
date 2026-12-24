/**
 * Whose pay a manager may change in a run (remove a payment from) or propose a raise for: their direct reports, never themselves.
 *
 * The server is the authority (AuthorizationService.canAdjustPayOf refuses the caller's own record for every role); this only
 * keeps the screen from offering a button that would be refused. A manager's own employee row reports to their own email (the
 * seeder points every employee, the manager included, at manager@oryfolks.com), so /manager/team lists them among their reports.
 *
 * @param {Array<{employeeId: string}>} team          the rows /manager/team returned
 * @param {string|null|undefined}        selfEmployeeId the signed-in user's own employee id (localStorage `ofps_employee_id`)
 * @returns {Set<string>} employee ids that can be adjusted
 */
export function adjustableReportIds(team, selfEmployeeId) {
  const self = (selfEmployeeId || '').toLowerCase();
  return new Set(
    (Array.isArray(team) ? team : [])
      .map((e) => e?.employeeId)
      .filter((id) => id && id.toLowerCase() !== self),
  );
}

/** Why a row offers no Payments button, for the tooltip. */
export const NOT_ADJUSTABLE_HINT = 'Payments can only be changed for the people whose pay you approve.';
