// The Reporting Manager dropdown, shared by Add Employee and Edit Employee. The list comes from
// GET /employees/reporting-managers and the server checks every value against the same list.

export const managerLabel = (m) => `${m.name} (${m.email})${m.role === 'ADMIN' ? ', Admin' : ''}`;

/** The e-mail on the list that `value` names, by e-mail, employee ID or name, ignoring case; '' when it names nobody. */
export const resolveManager = (value, managers) => {
  const wanted = (value || '').trim().toLowerCase();
  if (!wanted) return '';
  const found = managers.find((m) => m.email.toLowerCase() === wanted)
    || managers.find((m) => [m.name, m.employeeId].some((k) => (k || '').toLowerCase() === wanted));
  return found ? found.email : '';
};
