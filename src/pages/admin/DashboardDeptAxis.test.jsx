import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// BuG-004: the "Attendance by Dept" x-axis used Recharts' default tick interval, which hides ticks it thinks overlap -
// the first department (Engineering) lost its name and employee count. Source-level guard on the chart component
// (DeptAttendanceChart.test.jsx renders it); the chart lives in its own file so the page stays readable.
describe('admin dashboard - Attendance by Dept axis', () => {
  const src = readFileSync(resolve(process.cwd(), 'src/pages/admin/DeptAttendanceChart.jsx'), 'utf8');
  const axis = src.slice(src.indexOf('<XAxis'));

  it('forces every department tick to render', () => {
    expect(axis.slice(0, 400)).toContain('interval={0}');
  });

  it('labels each department with its employee count', () => {
    expect(src).toMatch(/employeeCount/);
    expect(src).toMatch(/'employee' : 'employees'/);
  });

  it('is the chart the admin dashboard actually renders', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/pages/admin/Dashboard.jsx'), 'utf8');
    expect(page).toContain("import DeptAttendanceChart from './DeptAttendanceChart'");
    expect(page).toContain('<DeptAttendanceChart');
  });
});
