import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// "Absent" (HRMS 'A') pairs with "Present" on every HR / manager screen, but it is approved paid leave and never
// reduces pay. So the screens say "Absent" and always carry the sub-note (the shared AbsentNote, or an inline
// "(paid leave)"). Source-level guard, because these screens need a large amount of data/context to render.
const files = [
  'src/pages/manager/ManagerDashboard.jsx',
  'src/pages/manager/ManagerAttendance.jsx',
  'src/pages/manager/EmployeeDetail.jsx',
  'src/pages/manager/Team.jsx',
  'src/pages/hr/HrEmployeeProfile.jsx',
];

describe('absent wording on HR / manager screens', () => {
  for (const f of files) {
    it(`${f} says "Absent" and explains it is paid leave`, () => {
      const src = readFileSync(resolve(process.cwd(), f), 'utf8');
      expect(src).not.toMatch(/label:\s*'(Total )?Paid Leave( Days)?'/);
      expect(src).not.toMatch(/'Paid Leave'|"Paid Leave"/);
      expect(src).toMatch(/<AbsentNote|absent \(paid leave\)/);
    });
  }

  it('the admin dashboard names the pay-affecting series "LOP", not "Absent (LOP)"', () => {
    // the Attendance by Dept bars live in their own component, which the dashboard renders
    const chart = readFileSync(resolve(process.cwd(), 'src/pages/admin/DeptAttendanceChart.jsx'), 'utf8');
    const page = readFileSync(resolve(process.cwd(), 'src/pages/admin/Dashboard.jsx'), 'utf8');
    expect(chart).not.toContain('name="Absent (LOP)"');
    expect(page).not.toContain('name="Absent (LOP)"');
    expect(chart).toContain('name="LOP"');
  });

  it('the shared note says absent is paid leave and not loss of pay', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/components/AbsentNote.jsx'), 'utf8');
    expect(src).toContain('approved paid leave');
    expect(src).toContain('not loss of pay');
  });

  it('the flag popup leaves out the absent clause when it is unknown (no blank "absent days")', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/pages/manager/ManagerAttendance.jsx'), 'utf8');
    expect(src).toContain("emp.absentDays != null ? ` · ${emp.absentDays} absent days` : ''");
  });
});
