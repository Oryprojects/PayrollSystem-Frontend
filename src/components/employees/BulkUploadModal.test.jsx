import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { utils, write } from 'xlsx';
import BulkUploadModal from './BulkUploadModal';
import { countEmployeeRows } from './bulkUploadRows';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), defaults: { baseURL: '/api' } } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

describe('BulkUploadModal — the template', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: new Blob(['x']) });
    URL.createObjectURL = vi.fn(() => 'blob:template');
    URL.revokeObjectURL = vi.fn();
  });

  it('is downloaded with the sign-in (it lists the managers, so it is not public any more)', async () => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<BulkUploadModal isOpen onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Download Template/ }));

    await waitFor(() => expect(clicked).toHaveBeenCalled());
    expect(api.get).toHaveBeenCalledWith('/employees/template', { responseType: 'blob' });
    expect(opened).not.toHaveBeenCalled();
    opened.mockRestore();
    clicked.mockRestore();
  });

  it('says that Reporting Manager is required on every row', () => {
    render(<BulkUploadModal isOpen onClose={vi.fn()} />);

    expect(screen.getByText(/Reporting Manager is required on every row/)).toBeInTheDocument();
    expect(screen.getByText(/Annual CTC fills itself from Monthly Gross Salary/)).toBeInTheDocument();
    expect(screen.getByText(/Each new employee gets a login and the welcome email/)).toBeInTheDocument();
  });
});

describe('BulkUploadModal — counting rows', () => {
  const template = (...people) => [['title'], ['subtitle'], ['PERSONAL INFO'], ['Employee ID *', 'Full Name *'],
    ['EMP001', 'Venkata Ramana'], ...people];

  it('counts the people below the headings and skips the example row', () => {
    expect(countEmployeeRows(template(['EMP-1', 'One'], ['EMP-2', 'Two']))).toBe(2);
  });

  it('counts a person typed over the example row (row 5)', () => {
    const rows = template(['EMP-2', 'Two']);
    rows[4] = ['EMP-1', 'One'];
    expect(countEmployeeRows(rows)).toBe(2);
  });

  it('reads a sheet whose headings are on row 1 (the Employee Export)', () => {
    expect(countEmployeeRows([['Employee ID', 'Name'], ['EMP-1', 'One'], ['EMP-2', 'Two'], ['', '']])).toBe(2);
  });
});

describe('BulkUploadModal — after the upload', () => {
  beforeEach(() => vi.clearAllMocks());

  const chooseFile = async () => {
    const sheet = utils.aoa_to_sheet([['t'], ['s'], ['b'], ['Employee ID *', 'Full Name *'], ['EMP001', 'Venkata Ramana'], ['EMP-1', 'One']]);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, sheet, 'Employees');
    const file = new File([write(wb, { type: 'array', bookType: 'xlsx' })], 'people.xlsx');
    fireEvent.change(document.getElementById('bulkFile'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Upload 1 Employees' })).not.toBeDisabled());
  };

  it('shows every note, the logins made and the welcome emails sent, and refreshes the list when closed', async () => {
    const notes = ['Row 6 (EMP-1): login one created, but the welcome email was not sent (SMTP down). Use Resend Credentials on their profile to send new login details.',
      'Row 7 (EMP-2): a', 'Row 8 (EMP-3): b', 'Row 9 (EMP-4): c'];
    api.post.mockResolvedValue({ status: 200, data: { imported: 2, updated: 1, total: 3, loginsCreated: 2, welcomeEmailsSent: 1, errors: notes } });
    const onClose = vi.fn();
    const onUpload = vi.fn();
    render(<BulkUploadModal isOpen onClose={onClose} onUpload={onUpload} />);
    await chooseFile();

    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 Employees' }));

    await waitFor(() => expect(screen.getByText('Upload finished')).toBeInTheDocument());
    expect(screen.getByText(/new employees added/)).toHaveTextContent('2 new employees added, 1 updated.');
    expect(screen.getByText(/logins created/)).toHaveTextContent('2 logins created; the welcome email with a temporary password went to 1.');
    expect(screen.getByTestId('upload-notes').querySelectorAll('li')).toHaveLength(4);   // all of them, not three
    expect(screen.getByText(/Use Resend Credentials/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onUpload).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('does not refresh the list when nothing was saved', async () => {
    api.post.mockResolvedValue({ status: 200, data: { imported: 0, updated: 0, total: 0, loginsCreated: 0, welcomeEmailsSent: 0,
      errors: ['Row 6 (EMP-1): Reporting Manager is required. Row not imported.'] } });
    const onUpload = vi.fn();
    render(<BulkUploadModal isOpen onClose={vi.fn()} onUpload={onUpload} />);
    await chooseFile();

    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 Employees' }));
    await waitFor(() => expect(screen.getByText('Upload finished')).toBeInTheDocument());
    expect(screen.queryByText(/logins created/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onUpload).not.toHaveBeenCalled();
  });
});
