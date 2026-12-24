import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EmployeeProfile from './EmployeeProfile';

/**
 * Covers the two profile defects EMP012 exposed:
 *   1. Statutory/bank gaps were invisible — an employee who could not be paid looked
 *      identical to one who could, until a NEFT bank file silently omitted them.
 *   2. A future-dated join rendered as "-1y -4m" tenure, because the header subtracted
 *      a date that has not happened yet.
 */

const { mockGet, mockDelete } = vi.hoisted(() => ({ mockGet: vi.fn(), mockDelete: vi.fn() }));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ id: '12' }),
  useNavigate: () => vi.fn(),
}));
vi.mock('../../services/api', () => ({
  default: { get: mockGet, put: vi.fn(), delete: mockDelete },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('../../context/CompanyDataContext', () => ({
  useCompanyData: () => ({ refreshEmployees: vi.fn() }),
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'admin' } }),
}));
vi.mock('../../hooks/useBreakpoint', () => ({
  useBreakpoint: () => ({ isMobile: false, isTablet: false }),
}));
vi.mock('./EditEmployeeModal', () => ({ default: () => null }));
vi.mock('./TaxRegimeOverrideModal', () => ({ default: () => null }));

/** EMP012 as actually created: no PAN, no bank details, joining in the future. */
const unpayable = {
  employeeId: 'EMP012',
  name: 'Venkata Siva kumar Chundru',
  email: 'venkat@example.com',
  department: 'Engineering',
  designation: 'Software Engineer',
  status: 'Active',
  joinDate: '2099-01-01',
  workState: 'Andhra Pradesh',
  taxRegime: 'NEW_REGIME',
  accountType: 'Savings',   // the server default, with no account behind it
};

const payable = {
  ...unpayable,
  employeeId: 'EMP-2026-001',
  joinDate: '2022-04-11',
  panNumber: 'ABCDE1234F',
  bankName: 'HDFC Bank',
  bankAccountNumber: '50100234567801',
  ifscCode: 'HDFC0001234',
};

const renderWith = (employee) => {
  mockGet.mockImplementation((url) => {
    if (url.startsWith('/employees/')) return Promise.resolve({ data: employee });
    return Promise.resolve({ data: { locked: false } });   // regime-status
  });
  return render(<EmployeeProfile />);
};

// Block body, NOT `() => mockGet.mockReset()`: mockReset() returns the mock itself, and
// Vitest treats a function returned from a hook as a teardown callback — so the concise
// form gets the mock invoked with no arguments after every test.
beforeEach(() => { mockGet.mockReset(); mockDelete.mockReset(); });

describe('EmployeeProfile — payroll readiness', () => {
  it('warns that an employee with no PAN or bank details cannot be paid', async () => {
    renderWith(unpayable);

    expect(await screen.findByText('Not ready for payroll')).toBeInTheDocument();
    // Every blocker is named, so the admin knows what to collect.
    const detail = screen.getByText(/^Missing /);
    expect(detail.textContent).toContain('PAN');
    expect(detail.textContent).toContain('bank name');
    expect(detail.textContent).toContain('account number');
    expect(detail.textContent).toContain('IFSC');
    // …and both consequences are spelled out.
    expect(detail.textContent).toContain('NEFT bank file');
    expect(detail.textContent).toContain('Form 16');
    expect(screen.getByText('Complete details')).toBeInTheDocument();
  });

  it('shows no warning once PAN and bank details are on file', async () => {
    renderWith(payable);

    expect(await screen.findByText('Contact Information')).toBeInTheDocument();
    expect(screen.queryByText('Not ready for payroll')).not.toBeInTheDocument();
  });

  it('does not render an Account Type for a record with no bank account', async () => {
    const user = userEvent.setup();
    renderWith(unpayable);
    await screen.findByText('Not ready for payroll');

    await user.click(screen.getByText('Compliance & Banking'));

    // The server defaults accountType to "Savings"; showing it next to a blank bank
    // name and account number reads as entered data.
    expect(await screen.findByText('Bank Details')).toBeInTheDocument();
    expect(screen.queryByText('Savings')).not.toBeInTheDocument();
  });
});

describe('EmployeeProfile — tenure for a future-dated joiner', () => {
  it('says when the employee joins instead of rendering negative tenure', async () => {
    renderWith(unpayable);

    expect(await screen.findByText(/Joins .*2099/)).toBeInTheDocument();
    // The old header did `${tenureText()} tenure` on a raw month subtraction.
    expect(screen.queryByText(/-1y/)).not.toBeInTheDocument();
    expect(screen.queryByText(/tenure/)).not.toBeInTheDocument();
  });

  it('still shows real tenure once the employee has started', async () => {
    renderWith(payable);

    expect(await screen.findByText(/\dy \d+m tenure/)).toBeInTheDocument();
  });
});

describe('EmployeeProfile — Employment tab completeness', () => {
  it('shows Department and Designation, which lived only on the Overview tab', async () => {
    const user = userEvent.setup();
    renderWith(payable);
    await screen.findByText('Contact Information');

    await user.click(screen.getByText('Employment'));

    expect(await screen.findByText('Employment Details')).toBeInTheDocument();
    expect(screen.getByText('Department')).toBeInTheDocument();
    expect(screen.getByText('Designation')).toBeInTheDocument();
  });
});


describe('EmployeeProfile — tax regime: since when, and the history', () => {
  const regimeStatus = {
    history: [
      { id: 2, fromRegime: 'NEW_REGIME', toRegime: 'OLD_REGIME', changedAt: '2026-10-05T12:14:09Z',
        changedBy: 'hr.priya', source: 'REQUEST_APPROVED', reason: 'HRA proof' },
    ],
  };
  // "Compensation" is also a heading on the Overview tab; the tab is the one inside a button.
  const compensationTab = () => screen.getAllByText('Compensation').find((el) => el.closest('button'));
  const renderWithRegime = (employee, status) => {
    mockGet.mockImplementation((url) => {
      if (url.startsWith('/employees/')) return Promise.resolve({ data: employee });
      return Promise.resolve({ data: status });
    });
    return render(<EmployeeProfile />);
  };

  it('shows when the regime took effect in IST, opens the history on request, and has no Locked badge', async () => {
    const user = userEvent.setup();
    renderWithRegime(payable, regimeStatus);
    await screen.findByText('Contact Information');
    await user.click(compensationTab());

    expect(await screen.findByTestId('regime-since')).toHaveTextContent('In effect since 05 Oct 2026, 05:44 pm IST');
    expect(screen.queryByText(/Locked/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('regime-history')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('regime-history-toggle'));
    expect(screen.getByTestId('regime-history')).toHaveTextContent('New Regime → Old Regime');
    expect(screen.getByTestId('regime-history')).toHaveTextContent('by hr.priya');
  });

  it('says when no switch is on record', async () => {
    const user = userEvent.setup();
    renderWithRegime(payable, { history: [] });
    await screen.findByText('Contact Information');
    await user.click(compensationTab());

    expect(await screen.findByTestId('regime-since')).toHaveTextContent('No switch on record');
  });
});

// The profile page's "Delete" moves to the Draft Box too, so it is held by the same pay lock as the employee list.
describe('EmployeeProfile — removing a leaver who is still owed pay', () => {
  const WHY = "Asha's last working day is 2026-12-10, and no pay has been made to them for the DEC 2026 pay run.";
  const refused = { response: { status: 409, data: { message: WHY } } };

  const askToRemove = async () => {
    const user = userEvent.setup();
    renderWith({ ...payable, status: 'Terminated' });
    await user.click(await screen.findByRole('button', { name: /Delete/ }));
    await user.click(screen.getByRole('button', { name: 'Yes, Remove Employee' }));
    return user;
  };

  it('says why, keeps the pop-up open, and removes them only on "Move anyway"', async () => {
    mockDelete.mockRejectedValueOnce(refused).mockResolvedValueOnce({ data: { status: 'success' } });
    const user = await askToRemove();

    expect(await screen.findByRole('alert')).toHaveTextContent(WHY);
    expect(mockDelete).toHaveBeenLastCalledWith('/employees/12', undefined);

    await user.click(screen.getByRole('button', { name: 'Move anyway' }));
    expect(mockDelete).toHaveBeenLastCalledWith('/employees/12', { params: { confirmUnpaid: true } });
  });

  it('"Keep them" closes the pop-up, and nothing more is sent', async () => {
    mockDelete.mockRejectedValueOnce(refused);
    const user = await askToRemove();
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: 'Keep them' }));

    expect(screen.queryByRole('button', { name: 'Move anyway' })).not.toBeInTheDocument();
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
});
