// Free-text notes and reasons (a rejection reason, a regime-change reason, an HR note). One limit and one wrapping rule for
// all of them, so a screen cannot accept 10,000 characters or print them as one endless line.
export const NOTE_MAX_LENGTH = 500;
// A support-ticket description or reply may be longer (matches NoteText.LONG_MAX on the server).
export const TICKET_MAX_LENGTH = 2000;
// A support-ticket subject: a short line (matches SupportTicketController.SUBJECT_MAX on the server).
export const TICKET_SUBJECT_MAX_LENGTH = 120;

// For showing someone else's free text: honour line breaks, and break a long unbroken string (no spaces) at the box edge
// instead of letting it run out of the dialog.
export const wrapText = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word', minWidth: 0 };
