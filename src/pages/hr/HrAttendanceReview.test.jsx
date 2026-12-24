import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'sonner';
import HrAttendanceReview from './HrAttendanceReview';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Found 2026-12-07: HR's reject (reason "iehsub") was already on record, yet the page still said ATTENDANCE_REVIEW, the dialog
// stayed open, and the toast read "Cannot reject review from status: DRAFT". The page must look at the run again before it
// takes a decision and after a 409, say in plain words where the run stands, and not offer decisions that cannot be taken.

const RUN_ID = 'run-1';
const run = (status) => ({
  id: RUN_ID, periodLabel: 'NOV 2026', status, cycleStart: '2026-10-21', cycleEnd: '2026-11-20',
});
// 20 present + 3 paid leave = the 23 working days of the cycle: nothing to reconcile, so Approve is not blocked by the data.
const record = {
  id: 1, employeeId: 'EMP-1', employeeName: 'Demo Employee', department: 'Engineering',
  presentDays: 20, lopDays: 0, absentDays: 3, weekOffDays: 8, publicHolidayDays: 0, totalWorkingDays: 23,
  deleted: false, anomaly: false, edited: false,
};

/** The statuses the server reports for GET /runs/{id}, one per call; the last one repeats. */
function serverShows(...statuses) {
  let call = 0;
  api.get.mockImplementation((url) => {
    if (url === `/v1/payroll/runs/${RUN_ID}`) {
      const status = statuses[Math.min(call, statuses.length - 1)];
      call += 1;
      return Promise.resolve({ data: { data: run(status) } });
    }
    if (url === `/v1/payroll/runs/${RUN_ID}/attendance`) return Promise.resolve({ data: { data: [record] } });
    return Promise.resolve({ data: {} });
  });
}

const conflict = (message) => Object.assign(new Error('Request failed with status code 409'), { response: { status: 409, data: { message } } });

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/hr/attendance-review/${RUN_ID}`]}>
      <Routes>
        <Route path="/hr/attendance-review/:runId" element={<HrAttendanceReview />} />
        <Route path="/hr/approvals" element={<div>approvals list</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const rejectButton = () => screen.getAllByRole('button', { name: /Reject & Send Back/ })[0];
const approveButton = () => screen.getAllByRole('button', { name: /Approve & Lock/ })[0];

describe('HrAttendanceReview — a decision on a review that was already decided', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('a reject that finds the run already back in DRAFT says so, closes the dialog and goes to the list - no error', async () => {
    // loaded as ATTENDANCE_REVIEW, still so when the dialog opens, DRAFT by the time the reject is answered (409)
    serverShows('ATTENDANCE_REVIEW', 'ATTENDANCE_REVIEW', 'DRAFT');
    api.post.mockRejectedValue(conflict('NOV 2026 is no longer waiting for attendance review (status now DRAFT), so it cannot be sent back.'));
    renderPage();
    await waitFor(() => expect(rejectButton()).toBeEnabled());

    fireEvent.click(rejectButton());
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'iehsub' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Reject & Send Back/ }).at(-1));

    await waitFor(() => expect(screen.getByText('approvals list')).toBeInTheDocument());
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(/NOV 2026 is already back with Admin \(status DRAFT\)/));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('a review that moved on before HR clicks Reject is refreshed with a plain message, and no dialog opens to type a reason into', async () => {
    serverShows('ATTENDANCE_REVIEW', 'DRAFT');   // loaded as in review; DRAFT when Reject is clicked
    renderPage();
    await waitFor(() => expect(rejectButton()).toBeEnabled());

    fireEvent.click(rejectButton());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/NOV 2026 is no longer waiting for attendance review \(status now DRAFT\)/)));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    // and the page now tells the truth about the run
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/NOV 2026 is not waiting for attendance review any more/));
    expect(rejectButton()).toBeDisabled();
    expect(approveButton()).toBeDisabled();
  });

  it('an approve that finds the run already decided shows the server\'s plain message, closes the dialog and refreshes the page', async () => {
    serverShows('ATTENDANCE_REVIEW', 'ATTENDANCE_REVIEW', 'DRAFT');
    api.post.mockRejectedValue(conflict('NOV 2026 is no longer waiting for attendance review (status now DRAFT), so it cannot be approved and locked.'));
    renderPage();
    await waitFor(() => expect(approveButton()).toBeEnabled());

    fireEvent.click(approveButton());
    await screen.findByRole('textbox');
    fireEvent.click(screen.getAllByRole('button', { name: /Approve & Lock/ }).at(-1));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/cannot be approved and locked/)));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/status is DRAFT|status is\s*DRAFT|DRAFT/));
    expect(approveButton()).toBeDisabled();
  });

  it('a run that is not waiting for review (DRAFT) opens with a note and Reject / Approve switched off', async () => {
    serverShows('DRAFT');
    renderPage();

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/sent back to Admin, or an Admin reverted it/));
    expect(rejectButton()).toBeDisabled();
    expect(approveButton()).toBeDisabled();
  });

  it('a run that is waiting for review shows no note and both decisions available', async () => {
    serverShows('ATTENDANCE_REVIEW');
    renderPage();

    await waitFor(() => expect(rejectButton()).toBeEnabled());
    expect(approveButton()).toBeEnabled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('other failures keep their own message (a 400 is not turned into a "no longer waiting" refresh)', async () => {
    serverShows('ATTENDANCE_REVIEW');
    api.post.mockRejectedValue(Object.assign(new Error('bad'), { response: { status: 400, data: { message: 'A non-blank reason is required to reject an attendance review.' } } }));
    renderPage();
    await waitFor(() => expect(rejectButton()).toBeEnabled());

    fireEvent.click(rejectButton());
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'x' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Reject & Send Back/ }).at(-1));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('A non-blank reason is required to reject an attendance review.'));
    expect(toast.info).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toBeInTheDocument();   // the dialog stays open so the reason is not lost
  });
});

describe('HrAttendanceReview — probation and intern staff have no paid leave', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  const note = 'No paid leave (an intern until 01 Oct 2026): 05 Sep marked as leave, counted as LOP.';

  function serveRecords(rows) {
    api.get.mockImplementation((url) => {
      if (url === `/v1/payroll/runs/${RUN_ID}`) return Promise.resolve({ data: { data: run('ATTENDANCE_REVIEW') } });
      if (url === `/v1/payroll/runs/${RUN_ID}/attendance`) return Promise.resolve({ data: { data: rows } });
      return Promise.resolve({ data: {} });
    });
    renderPage();
  }

  it('names whose leave was counted as LOP, says how to decide, and still lets HR approve', async () => {
    serveRecords([{ ...record, presentDays: 22, lopDays: 1, absentDays: 0, notes: note }]);

    const notice = await screen.findByRole('note');
    expect(notice).toHaveTextContent(`Demo Employee (EMP-1): ${note}`);
    expect(notice).toHaveTextContent('check that each day listed here really was a leave');
    expect(notice).toHaveTextContent('Reject & Send Back');
    expect(approveButton()).toBeEnabled();
  });

  it('keeps the rule in view when there is nobody to name', async () => {
    serveRecords([record]);

    const notice = await screen.findByRole('note');
    expect(notice).toHaveTextContent('Probation and intern staff have no paid leave');
    expect(notice).toHaveTextContent('no one in this attendance had a leave counted as LOP');
  });
});
