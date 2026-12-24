import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerAttendance from './ManagerAttendance';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const renderPage = () => render(<MemoryRouter><ManagerAttendance /></MemoryRouter>);
const row = (name, present) => ({
  employeeId: `E-${name}`, name, department: 'Eng', presentDays: present, absentDays: 0, lopDays: 0,
  attendanceRate: 100, hasData: true, status: 'Synced', periodStatus: 'DRAFT', periodSyncSource: 'EXCEL_UPLOAD',
});

// MGR-ATT-002: month navigation reloads the table for the selected period, with no data from another period.
describe('ManagerAttendance — month navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-06T10:00:00+05:30'));   // October cycle (Sep 21 - Oct 20) is still open
  });
  afterEach(() => vi.useRealTimers());

  it('opens on the latest complete period, then Previous / Next reload that period\'s own rows', async () => {
    api.get.mockImplementation((url, cfg) => {
      const m = cfg.params.month;
      return Promise.resolve({ data: [row(m === 9 ? 'Sept Person' : m === 8 ? 'Aug Person' : 'Other', 20)] });
    });
    renderPage();

    await waitFor(() => expect(screen.getByText('Sept Person')).toBeInTheDocument());
    expect(api.get).toHaveBeenLastCalledWith('/manager/team/attendance', { params: { month: 9, year: 2026 } });

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(screen.getByText('Aug Person')).toBeInTheDocument());
    expect(screen.queryByText('Sept Person')).not.toBeInTheDocument();
    expect(api.get).toHaveBeenLastCalledWith('/manager/team/attendance', { params: { month: 8, year: 2026 } });

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    await waitFor(() => expect(screen.getByText('Sept Person')).toBeInTheDocument());
    expect(screen.queryByText('Aug Person')).not.toBeInTheDocument();
  });

  it('a slow response for an earlier month can not overwrite the month you moved to', async () => {
    let releaseSept;
    api.get.mockImplementation((url, cfg) => {
      if (cfg.params.month === 9) return new Promise((res) => { releaseSept = () => res({ data: [row('Sept Person', 20)] }); });
      return Promise.resolve({ data: [row('Aug Person', 21)] });
    });
    renderPage();                                                           // September request is left hanging
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' })); // August answers first
    await waitFor(() => expect(screen.getByText('Aug Person')).toBeInTheDocument());

    await act(async () => { releaseSept(); });                              // ... then September's late answer arrives
    expect(screen.getByText('Aug Person')).toBeInTheDocument();
    expect(screen.queryByText('Sept Person')).not.toBeInTheDocument();
  });

  it('Next is disabled on the latest complete period (the open cycle has nothing to show)', async () => {
    api.get.mockResolvedValue({ data: [row('Sept Person', 20)] });
    renderPage();
    await waitFor(() => expect(screen.getByText('Sept Person')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });
});
