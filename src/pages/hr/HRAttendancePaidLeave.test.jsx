import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// "Absent" pairs with "Present", but it is allocated paid leave decided by HRMS and never loses pay, so the HR
// attendance page keeps the word, never presents it as a problem (red), and carries the shared sub-note.
// Source-level guard, like ManagerPaidLeaveLabels.
const src = fs.readFileSync(path.resolve(__dirname, 'HRAttendance.jsx'), 'utf8');
const cardSrc = fs.readFileSync(path.resolve(__dirname, '../user/AttendanceDaysCard.jsx'), 'utf8');

describe('HR attendance page wording', () => {
  it('labels the column Present / Absent and explains it under the table heading', () => {
    expect(src).toContain("'Present / Absent'");
    expect(src).not.toContain("'Present / Paid Leave'");
    expect(src).toContain('<AbsentNote');
  });
  it('does not colour absent (paid leave) red and shows a dash when it is unknown', () => {
    expect(src).toMatch(/r\.absentDays > 0 \? C\.blue/);
    expect(src).toContain("r.absentDays == null ? '—'");
  });
  it('shows the day-by-day view with the shared card (paid leave is styled info, not danger, there)', () => {
    expect(src).toContain("import AttendanceDaysCard from '../user/AttendanceDaysCard'");
    expect(src).toMatch(/<AttendanceDaysCard[\s\S]*audience="staff"/);
    expect(cardSrc).toMatch(/A:\s+\{ bg: '#e0e7ff'/);           // the 'A' (paid leave) chip is indigo, never the LOP orange / red
  });
});
