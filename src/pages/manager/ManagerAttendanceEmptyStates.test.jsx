import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerAttendance from './ManagerAttendance';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const renderPage = () => render(<MemoryRouter><ManagerAttendance /></MemoryRouter>);
const member = (id, name, hasData) => ({
  employeeId: id, name, department: 'Eng', presentDays: hasData ? 20 : 0, absentDays: 0, lopDays: 0,
  attendanceRate: hasData ? 95 : 0, hasData, status: hasData ? 'Synced' : null, periodStatus: 'DRAFT', periodSyncSource: 'EXCEL_UPLOAD',
});

// BUG-011: "No attendance data for August" was shown for three different situations. It must say which one it is.
describe('ManagerAttendance — empty states', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a search for someone outside the team says so, instead of claiming there is no attendance data', async () => {
    api.get.mockResolvedValue({ data: [member('EMP-1', 'Asha Rao', true)] });
    renderPage();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'Thanusree' } });

    expect(screen.getByText(/No one in your team matches "Thanusree"/)).toBeInTheDocument();
    expect(screen.getByText(/only lists your direct reports/)).toBeInTheDocument();
    expect(screen.queryByText(/No attendance data for/)).not.toBeInTheDocument();
  });

  it('a manager with no direct reports is told to ask HR to set the Reporting Manager', async () => {
    api.get.mockResolvedValue({ data: [] });
    renderPage();
    await waitFor(() => expect(screen.getByText('No employees report to you')).toBeInTheDocument());
    expect(screen.getByText(/Reporting Manager/)).toBeInTheDocument();
  });

  it('a failed load is not shown as "no employees" or "no data"', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    renderPage();
    await waitFor(() => expect(screen.getByText('Could not load team attendance')).toBeInTheDocument());
    expect(screen.queryByText('No employees report to you')).not.toBeInTheDocument();
  });
});

// MGR-ATT-001: the banner above the table must agree with the table. It used to read period metadata only, so a month
// whose rows had data could still say "not yet synced".
describe('ManagerAttendance — banner agrees with the table', () => {
  beforeEach(() => vi.clearAllMocks());

  const withSource = (m, over = {}) => ({ ...m, ...over });

  it('rows with data: the banner never says not synced, even if the period metadata is stale', async () => {
    api.get.mockResolvedValue({ data: [
      withSource(member('EMP-1', 'Asha Rao', true), { periodSyncSource: null, periodStatus: 'NOT_SYNCED' }),
    ] });
    renderPage();

    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    expect(screen.queryByText(/No attendance data for this period yet/)).not.toBeInTheDocument();
    expect(screen.queryByText(/not yet synced/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Attendance sourced from HRMS API sync\./)).toBeInTheDocument();
  });

  it('a run with only payroll figures is described as that, not as an Excel or HRMS sync', async () => {
    api.get.mockResolvedValue({ data: [
      withSource(member('EMP-1', 'Asha Rao', true), { periodSyncSource: 'PAYROLL_RECORD', periodStatus: 'PAID' }),
    ] });
    renderPage();

    await waitFor(() => expect(screen.getByText(/Attendance taken from the payroll run for this period/)).toBeInTheDocument());
  });

  it('nobody has data: the banner and the table agree that there is no data (no rows of dashes)', async () => {
    api.get.mockResolvedValue({ data: [
      withSource(member('EMP-1', 'Asha Rao', false), { periodSyncSource: null, periodStatus: 'NOT_SYNCED' }),
      withSource(member('EMP-2', 'Ravi Teja', false), { periodSyncSource: null, periodStatus: 'NOT_SYNCED' }),
    ] });
    renderPage();

    await waitFor(() => expect(screen.getByText(/No attendance data for this period yet/)).toBeInTheDocument());
    expect(screen.getByText(/^No attendance data for [A-Z][a-z]+ \d{4}$/)).toBeInTheDocument();
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
  });

  it('only some members have data: the banner says how many are missing', async () => {
    api.get.mockResolvedValue({ data: [
      withSource(member('EMP-1', 'Asha Rao', true), { periodSyncSource: 'EXCEL_UPLOAD', periodStatus: 'DRAFT' }),
      withSource(member('EMP-2', 'Ravi Teja', false), { periodSyncSource: 'EXCEL_UPLOAD', periodStatus: 'DRAFT' }),
    ] });
    renderPage();

    await waitFor(() => expect(screen.getByText(/Attendance sourced from HR Excel upload\. 1 of 2 team members have no attendance/)).toBeInTheDocument());
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
  });
});

