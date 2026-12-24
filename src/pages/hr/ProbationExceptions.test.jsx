import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const get = vi.fn();
const put = vi.fn();
vi.mock('../../services/api', () => ({ default: { get: (...a) => get(...a), put: (...a) => put(...a), delete: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ProbationExceptions from './ProbationExceptions';

describe('Probation Exception Override', () => {
  beforeEach(() => {
    get.mockReset(); put.mockReset();
    get.mockResolvedValue({ data: { data: [{ employeeId: 'EMP-1', name: 'Asha' }] } });
    put.mockResolvedValue({ data: { message: 'Saved.' } });
  });

  it('is a checkbox that saves nothing until a reason is written', async () => {
    render(<ProbationExceptions />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Probation Exception Override' }));
    const save = screen.getByRole('button', { name: 'Save override' });
    expect(save).toBeDisabled();
    expect(put).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason for Asha'), { target: { value: ' Retention ' } });
    fireEvent.click(save);
    await waitFor(() => expect(put).toHaveBeenCalledWith('/hr/probation-exceptions/EMP-1', { reason: 'Retention' }));
  });
});
