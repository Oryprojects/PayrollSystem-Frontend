import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import DeptAttendanceChart from './DeptAttendanceChart';
import { wrapDeptName } from './deptChartLabels';

// BuG-004: "Department names and corresponding employee counts are missing in the Attendance by Department graph".
// Every department is forced onto the axis, so a long name ran into its neighbour and the count under it was cut off.
const colors = { blue: '#00f', amber: '#fa0', red: '#f00', faint: '#888', mid: '#444', line: '#ddd', border: '#ccc' };

const dept = (name, employeeCount, over = {}) => ({
  name, employeeCount, Present: 20, PaidLeave: 1, Absent: 2, workingDays: 23 * employeeCount, attendanceRate: 90, ...over,
});

describe('wrapDeptName', () => {
  it('leaves a name that fits on one line alone', () => {
    expect(wrapDeptName('Engineering', 14)).toEqual(['Engineering']);
    expect(wrapDeptName('  Sales  ', 14)).toEqual(['Sales']);
  });

  it('wraps a long name at word boundaries', () => {
    expect(wrapDeptName('Human Resources and Administration', 19)).toEqual(['Human Resources and', 'Administration']);
  });

  it('breaks a single word that is longer than the slot', () => {
    expect(wrapDeptName('Telecommunications', 8)).toEqual(['Telecomm', 'unicatio', 'ns']);
  });

  it('cuts a name that needs more than the maximum number of lines, ending it with an ellipsis', () => {
    const lines = wrapDeptName('Research and Development of Emerging Technologies Group', 10, 3);
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith('…')).toBe(true);
    expect(lines.every(l => l.length <= 10)).toBe(true);
  });

  it('never returns an empty label', () => {
    expect(wrapDeptName('', 10)).toEqual(['Other']);
    expect(wrapDeptName('   ', 10)).toEqual(['Other']);
    expect(wrapDeptName(null, 10)).toEqual(['Other']);
  });
});

describe('DeptAttendanceChart', () => {
  it('shows every department name with its employee count', () => {
    render(<DeptAttendanceChart width={720} height={320} colors={colors}
      data={[dept('Engineering', 12), dept('Sales', 1), dept('Finance', 3)]} />);

    expect(screen.getByText('Engineering')).toBeInTheDocument();
    expect(screen.getByText('12 employees')).toBeInTheDocument();
    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.getByText('1 employee')).toBeInTheDocument();      // singular
    expect(screen.getByText('Finance')).toBeInTheDocument();
    expect(screen.getByText('3 employees')).toBeInTheDocument();
  });

  it('wraps a long department name onto lines of its own and keeps its count', () => {
    render(<DeptAttendanceChart width={720} height={320} colors={colors}
      data={[dept('Human Resources and Administration', 4), dept('Engineering', 12), dept('Sales', 2),
             dept('Finance', 3), dept('Operations', 5), dept('Customer Success Management', 6)]} />);

    // no single text node carries the whole long name (it would run into its neighbours) ...
    expect(screen.queryByText('Human Resources and Administration')).not.toBeInTheDocument();
    // ... it is split over lines, and the count is still there under it
    expect(screen.getByText(/^Administration$/)).toBeInTheDocument();
    expect(screen.getByText('4 employees')).toBeInTheDocument();
    expect(screen.getByText('6 employees')).toBeInTheDocument();
  });
});
