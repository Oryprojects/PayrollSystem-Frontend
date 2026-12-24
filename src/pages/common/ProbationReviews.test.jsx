import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
vi.mock('../../services/api', () => ({ default: { get: (...a) => get(...a), post: (...a) => post(...a), put: (...a) => put(...a) } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ProbationReviews from './ProbationReviews';

const person = { id: 7, employeeId: 'EMP-1', name: 'Asha', joinDate: '2026-07-01', probationEndDate: '2027-01-01' };
const withForm = { ...person, recommendation: 'EXTEND', extendMonths: 2, ratingQuality: 4, ratingPunctuality: 3, ratingTeamwork: 5,
  comments: 'Learns fast.', submittedBy: 'manager', status: 'WITH_HR' };
const serveHr = (lists) => get.mockResolvedValue({ data: { data: {
  viewer: 'HR', toReview: [], withManager: [], forAnotherHr: [], canStart: [], decided: [], ...lists } } });
const serveManager = (lists) => get.mockResolvedValue({ data: { data: { viewer: 'MANAGER', toFill: [], withHr: [], decided: [], ...lists } } });

const rate = (value = '3') => {
  for (const label of ['Job knowledge and quality of work', 'Punctuality and attendance', 'Teamwork and communication']) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.change(screen.getByLabelText(/comments/i), { target: { value: ' Steady. ' } });
};
const terminationPreview = () => post.mockImplementation((url) => Promise.resolve(url === '/termination-email/preview'
  ? { data: { data: { to: ['asha@oryfolks.com'], subject: 'S', body: 'Hello Asha,' } } } : { data: {} }));

describe('ProbationReviews as HR', () => {
  beforeEach(() => {
    get.mockReset(); post.mockReset(); put.mockReset();
    post.mockResolvedValue({ data: {} }); put.mockResolvedValue({ data: {} });
  });

  it('saves HR’s ratings, comment and extension in one step, only once all are given', async () => {
    serveHr({ toReview: [person] });
    render(<ProbationReviews />);
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
    const save = screen.getByRole('button', { name: 'Save decision' });
    rate();
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Decision'), { target: { value: 'EXTEND' } });
    fireEvent.change(screen.getByLabelText('Extend by'), { target: { value: '2' } });
    fireEvent.click(save);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/probation-reviews/7/decision', {
      ratingQuality: 3, ratingPunctuality: 3, ratingTeamwork: 3, comments: 'Steady.', recommendation: 'EXTEND', extendMonths: 2,
      lastWorkingDay: null,
    }));
  });

  it('needs the last working day and shows the e-mail before employment is ended', async () => {
    serveHr({ toReview: [person] });
    render(<ProbationReviews />);
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
    rate();
    fireEvent.change(screen.getByLabelText('Decision'), { target: { value: 'TERMINATE' } });
    const save = screen.getByRole('button', { name: 'Save decision' });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Last working day'), { target: { value: '2027-01-15' } });
    terminationPreview();
    fireEvent.click(save);
    const confirm = await screen.findByRole('button', { name: 'Confirm termination and send' });
    expect(post).not.toHaveBeenCalledWith('/probation-reviews/7/decision', expect.anything());
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/probation-reviews/7/decision', {
      ratingQuality: 3, ratingPunctuality: 3, ratingTeamwork: 3, comments: 'Steady.', recommendation: 'TERMINATE', extendMonths: null,
      lastWorkingDay: '2027-01-15',
    }));
  });

  it('gives HR no button on their own review', async () => {
    serveHr({ forAnotherHr: [person] });
    render(<ProbationReviews />);
    expect(await screen.findByText('Your own review: another HR login does it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
  });

  it('shows the manager’s ratings and recommendation, and approving it needs no form of HR’s own', async () => {
    serveHr({ toReview: [withForm] });
    render(<ProbationReviews />);
    expect(await screen.findByText('Learns fast.')).toBeInTheDocument();
    expect(screen.getByText('Extend probation by 2 months')).toBeInTheDocument();
    expect(screen.getByText('Filled in by manager')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/probation-reviews/7/approve', { note: '', lastWorkingDay: null }));
  });

  it('asks HR for the last working day, and shows the e-mail, before a recommended termination is approved', async () => {
    serveHr({ toReview: [{ ...withForm, recommendation: 'TERMINATE', extendMonths: null, comments: 'Not working out.' }] });
    render(<ProbationReviews />);
    const approve = await screen.findByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Last working day'), { target: { value: '2027-01-15' } });
    terminationPreview();
    fireEvent.click(approve);
    const confirm = await screen.findByRole('button', { name: 'Confirm termination and send' });
    expect(post).not.toHaveBeenCalledWith('/probation-reviews/7/approve', expect.anything());
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/probation-reviews/7/approve',
      { note: '', lastWorkingDay: '2027-01-15' }));
  });

  it('sends the form back only with a note', async () => {
    serveHr({ toReview: [withForm] });
    render(<ProbationReviews />);
    const sendBack = await screen.findByRole('button', { name: 'Send back' });
    expect(sendBack).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: ' Add examples. ' } });
    fireEvent.click(sendBack);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/probation-reviews/7/send-back', { note: 'Add examples.' }));
  });

  it('lets HR decide differently on a form that starts from the manager’s answers', async () => {
    serveHr({ toReview: [withForm] });
    render(<ProbationReviews />);
    fireEvent.click(await screen.findByRole('button', { name: 'Decide differently' }));
    expect(screen.getByLabelText('Job knowledge and quality of work')).toHaveValue('4');
    expect(screen.getByLabelText('Decision')).toHaveValue('EXTEND');
    fireEvent.change(screen.getByLabelText('Decision'), { target: { value: 'CONFIRM' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save decision' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/probation-reviews/7/decision', {
      ratingQuality: 4, ratingPunctuality: 3, ratingTeamwork: 5, comments: 'Learns fast.', recommendation: 'CONFIRM', extendMonths: null,
      lastWorkingDay: null,
    }));
    expect(put).not.toHaveBeenCalled();
  });

  it('lists who is still with their manager, and lets HR fill the form in themselves', async () => {
    serveHr({ withManager: [{ ...person, reportingManager: 'maya@oryfolks.com', hrNote: 'Add examples.' }] });
    render(<ProbationReviews />);
    expect(await screen.findByText('With maya@oryfolks.com')).toBeInTheDocument();
    expect(screen.getByText('Sent back: Add examples.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fill in myself' }));
    expect(screen.getByRole('button', { name: 'Save decision' })).toBeInTheDocument();
  });
});

describe('ProbationReviews as a Reporting Manager', () => {
  beforeEach(() => {
    get.mockReset(); post.mockReset(); put.mockReset();
    post.mockResolvedValue({ data: {} }); put.mockResolvedValue({ data: {} });
  });

  it('sends the manager’s ratings, comment and recommendation to HR, only once all are given', async () => {
    serveManager({ toFill: [person] });
    render(<ProbationReviews />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in review' }));
    const send = screen.getByRole('button', { name: 'Send to HR' });
    rate();
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Recommendation'), { target: { value: 'EXTEND' } });
    fireEvent.change(screen.getByLabelText('Extend by'), { target: { value: '2' } });
    fireEvent.click(send);
    await waitFor(() => expect(put).toHaveBeenCalledWith('/probation-reviews/7/evaluation', {
      ratingQuality: 3, ratingPunctuality: 3, ratingTeamwork: 3, comments: 'Steady.', recommendation: 'EXTEND', extendMonths: 2,
    }));
    expect(post).not.toHaveBeenCalled();
  });

  it('recommending termination asks the manager for no last working day and shows no e-mail: that is HR’s step', async () => {
    serveManager({ toFill: [person] });
    render(<ProbationReviews />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in review' }));
    rate();
    fireEvent.change(screen.getByLabelText('Recommendation'), { target: { value: 'TERMINATE' } });
    expect(screen.queryByLabelText('Last working day')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send to HR' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/probation-reviews/7/evaluation', {
      ratingQuality: 3, ratingPunctuality: 3, ratingTeamwork: 3, comments: 'Steady.', recommendation: 'TERMINATE', extendMonths: null,
    }));
    expect(screen.queryByRole('button', { name: 'Confirm termination and send' })).not.toBeInTheDocument();
  });

  it('shows what HR sent back and starts the form from what the manager wrote before', async () => {
    serveManager({ toFill: [{ ...withForm, status: 'WITH_MANAGER', hrNote: 'Add examples.' }] });
    render(<ProbationReviews />);
    expect(await screen.findByText('HR sent this back: Add examples.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fill in review' }));
    expect(screen.getByLabelText('Teamwork and communication')).toHaveValue('5');
    expect(screen.getByLabelText('Recommendation')).toHaveValue('EXTEND');
    expect(screen.getByLabelText(/Manager comments/)).toHaveValue('Learns fast.');
  });

  it('shows forms already sent as waiting for HR, with no way to decide them', async () => {
    serveManager({ withHr: [withForm] });
    render(<ProbationReviews />);
    expect(await screen.findByText('Waiting for HR')).toBeInTheDocument();
    expect(screen.getByText('Extend probation by 2 months')).toBeInTheDocument();
    for (const name of ['Approve', 'Send back', 'Decide differently', 'Review', 'Fill in review', 'Start review now']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('does not print an empty form for a review that went straight to HR', async () => {
    serveManager({ withHr: [{ ...person, status: 'WITH_HR' }] });
    render(<ProbationReviews />);
    expect(await screen.findByText('Waiting for HR')).toBeInTheDocument();
    expect(screen.getByText('No form from you is needed: HR fills this one in and decides.')).toBeInTheDocument();
    expect(screen.queryByText(/You recommended/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/ 5/)).not.toBeInTheDocument();
  });

  it('says so when there is nothing to do, and never offers to start a review early', async () => {
    serveManager({});
    render(<ProbationReviews />);
    expect(await screen.findByText('No probation review needs anything right now.')).toBeInTheDocument();
    expect(screen.queryByText(/no review open yet/)).not.toBeInTheDocument();
  });
});
