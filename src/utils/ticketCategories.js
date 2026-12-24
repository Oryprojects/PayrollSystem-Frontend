// The kinds of support ticket an employee can raise, in the words the employee sees. The values are the ones the server accepts
// (SupportTicketService.VALID_CATEGORIES) and `team` is where the server routes them: HR works ATTENDANCE tickets and nothing
// else, the Admin team works the rest. The staff queues keep their own short labels; this list is for the employee screens.

export const TICKET_CATEGORIES = [
  {
    value: 'PAYROLL', label: 'Payroll & salary', team: 'Admin', icon: '💰',
    tone: { bg: '#dcfce7', text: '#15803d', border: '#bbf7d0' },
    about: 'A payslip amount, a deduction, TDS, arrears or bonus, or a salary that did not arrive.',
    example: 'Which month? What does the payslip show, and what did you expect?',
    subjectExample: 'e.g. August payslip shows 2 LOP days',
  },
  {
    value: 'ATTENDANCE', label: 'Attendance & leave', team: 'HR', icon: '📋',
    tone: { bg: '#e0f2fe', text: '#0369a1', border: '#bae6fd' },
    about: 'Wrong present or LOP days, a missed punch, or a leave or holiday that is not counted.',
    example: 'Which dates? What does My Attendance show, and what is correct?',
    subjectExample: 'e.g. Present on 12 Aug but shown absent',
  },
  {
    value: 'PROFILE', label: 'My profile & documents', team: 'Admin', icon: '👤',
    tone: { bg: '#f3e8ff', text: '#7e22ce', border: '#e9d5ff' },
    about: 'Your name, bank or PAN details, documents, or anything on My Profile that is wrong.',
    example: 'Which detail is wrong, and what should it say?',
    subjectExample: 'e.g. Bank account number is incorrect',
  },
  {
    value: 'TECHNICAL', label: 'Technical problem', team: 'Admin', icon: '⚡',
    tone: { bg: '#fef3c7', text: '#b45309', border: '#fde68a' },
    about: 'You cannot sign in, a page shows an error, or a download does not work.',
    example: 'Which page were you on, what did you click, and what happened?',
    subjectExample: 'e.g. Payslip PDF does not download',
  },
  {
    value: 'GENERAL', label: 'Something else', team: 'Admin', icon: '👥',
    tone: { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
    about: 'Anything that does not fit above. The Admin team reads it and passes it on if it belongs elsewhere.',
    example: 'Tell us what you need.',
    subjectExample: 'e.g. Question about my appraisal date',
  },
];

/** The category entry for a value from the server (any case), or undefined. */
export const categoryOf = (value) => TICKET_CATEGORIES.find((c) => c.value === String(value || '').toUpperCase());

/** A category in words for the employee; an unknown value is shown as it came rather than hidden. */
export const categoryLabel = (value) => categoryOf(value)?.label || (value ? String(value) : 'General');
