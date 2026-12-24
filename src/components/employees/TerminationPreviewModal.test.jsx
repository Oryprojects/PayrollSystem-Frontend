import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const post = vi.fn();
vi.mock('../../services/api', () => ({ default: { post: (...a) => post(...a) } }));

import TerminationPreviewModal from './TerminationPreviewModal';

const answer = (extra) => ({ data: { data: { to: ['asha@oryfolks.com'], subject: 'OryFolks: end of your employment',
  body: 'Hello Asha,', assetHandover: 'Return the laptop.', fnfTimeline: 'Within 30 days.', personalEmail: null, ...extra } } });

describe('TerminationPreviewModal', () => {
  beforeEach(() => { post.mockReset(); post.mockResolvedValue(answer()); });

  it('shows the e-mail and waits for a last working day before it can be confirmed', async () => {
    const onConfirm = vi.fn();
    render(<TerminationPreviewModal employeeId="EMP-1" name="Asha" onConfirm={onConfirm} onCancel={() => {}} />);
    expect(await screen.findByText('Hello Asha,')).toBeInTheDocument();
    expect(screen.getByText('To: asha@oryfolks.com')).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Confirm termination and send' });
    expect(confirm).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Last working day (required)'), { target: { value: '2027-01-15' } });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(
      { lastWorkingDay: '2027-01-15', assetHandover: null, fnfTimeline: null, personalEmail: null }));
  });

  it('asks for a personal e-mail only when there is none on record', async () => {
    const { unmount } = render(<TerminationPreviewModal employeeId="EMP-1" name="Asha" onConfirm={vi.fn()} onCancel={() => {}} />);
    expect(await screen.findByRole('note')).toHaveTextContent('No personal e-mail on record.');
    fireEvent.change(screen.getByLabelText(/Their personal e-mail/), { target: { value: 'asha@example.com' } });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    unmount();

    post.mockResolvedValue(answer({ personalEmail: 'asha@example.com' }));
    render(<TerminationPreviewModal employeeId="EMP-1" name="Asha" onConfirm={vi.fn()} onCancel={() => {}} />);
    expect(await screen.findByDisplayValue('asha@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('asks the server again with what was typed, and cannot be confirmed while it refuses', async () => {
    render(<TerminationPreviewModal employeeId="EMP-1" name="Asha" lastWorkingDay="2027-01-15" onConfirm={vi.fn()} onCancel={() => {}} />);
    const confirm = await screen.findByRole('button', { name: 'Confirm termination and send' });
    await waitFor(() => expect(confirm).toBeEnabled());

    post.mockRejectedValue({ response: { data: { message: 'Enter a valid personal e-mail address.' } } });
    fireEvent.change(screen.getByLabelText(/Their personal e-mail/), { target: { value: 'asha@' } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid personal e-mail address.');
    expect(confirm).toBeDisabled();
    expect(post).toHaveBeenLastCalledWith('/termination-email/preview',
      { employeeId: 'EMP-1', lastWorkingDay: '2027-01-15', assetHandover: null, fnfTimeline: null, personalEmail: 'asha@' });
  });
});
