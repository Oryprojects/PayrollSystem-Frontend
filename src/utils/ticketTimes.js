import { formatDateTimeIST } from './dateTime';

/** Within a minute of a ticket being raised there is nothing more to say. */
export const LAST_ACTIVITY_GAP_MS = 60 * 1000;

/**
 * " · Last activity <time in IST>" when a support ticket has moved since it was raised, '' otherwise.
 *
 * A ticket's own time is when it was RAISED. Every later message, from the employee or from HR/Admin, stamps the ticket's
 * updatedAt (SupportTicketService.addMessage / addStaffMessage), and so does a status change. Without this a fresh reply on an old
 * ticket looks as old as the ticket (BUG-04 on the staff queue, 2026-12-08 on the employee's own list).
 */
export const lastActivityText = (t) => {
  const raised = new Date(t?.createdAt).getTime();
  const updated = new Date(t?.updatedAt).getTime();
  return Number.isFinite(raised) && Number.isFinite(updated) && updated - raised > LAST_ACTIVITY_GAP_MS
    ? ` · Last activity ${formatDateTimeIST(t.updatedAt) || '—'}` : '';
};
