import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const get = vi.fn((url) => Promise.resolve(url === '/employee/payslips'
  ? { data: [{ id: 1, employeeId: 'EMP-1', month: 'OCT', year: 2026, netSalary: 41000 }] }
  : { data: { data: [
    { id: 5, documentType: 'FORM_16', originalFilename: 'form16.pdf', status: 'ISSUED' },
    { id: 6, documentType: 'PAN_CARD', originalFilename: 'pan.pdf', status: 'APPROVED' },
  ] } }));
const saveFile = vi.fn(() => Promise.resolve());
vi.mock('../../services/api', () => ({ default: { get: (...a) => get(...a) } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Lata', leaver: true } }) }));
vi.mock('../../components/documents/documentFiles', () => ({ issuedLabel: (t) => t, saveFile: (...a) => saveFile(...a) }));

import LeaverHome from './LeaverHome';

describe('LeaverHome', () => {
  it('offers the payslips and what HR issued, and nothing the person uploaded themselves', async () => {
    render(<LeaverHome />);
    await screen.findByText('form16.pdf');
    expect(screen.queryByText('pan.pdf')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledWith('/employee/payslip/EMP-1/OCT/2026/pdf', 'Payslip-Oct-2026.pdf'));
  });
});
