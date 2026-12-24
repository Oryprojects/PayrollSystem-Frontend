import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AddEmployeeWizard from './AddEmployeeWizard';
import api from '../../services/api';

// QA bug EMP-UI-002 (RC-10): the Name field accepted arbitrarily long input with no
// client-side validation at all. Step 1 now rejects an over-length name before letting
// the admin advance to step 2, mirroring the server-side check.
//
// 2026-08-13: the cap moved from 255 (the DB column's real capacity) to 35, with a
// letters/spaces/hyphen/apostrophe-only charset — an explicit product decision, see
// CLAUDE.md §11. The boundary tests below were updated to the new limit and message.

const { MANAGERS } = vi.hoisted(() => ({
  MANAGERS: [
    { email: 'manager@oryfolks.com', name: 'Demo Manager', role: 'MANAGER' },
    { email: 'manager2@oryfolks.com', name: 'Demo Manager Two', role: 'MANAGER' },
    { email: 'admin@oryfolks.com', name: 'Demo Admin', role: 'ADMIN' },
  ],
}));

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn((url) => Promise.resolve({
      data: url === '/employees/reporting-managers' ? MANAGERS : url === '/employees/next-id' ? { employeeId: 'OF-IT-SR-021' } : [],
    })),
    post: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

describe('AddEmployeeWizard — RC-10 / QA bug EMP-UI-002', () => {
  it('truncates a pasted/typed name to 35 characters instead of accepting it unbounded', async () => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    // The field is sanitized live (employeeValidation.sanitizeName), so an over-length
    // value — however it arrives, typed or pasted — never reaches form state in the
    // first place. fireEvent.change simulates a paste of the full string in one go.
    const nameInput = screen.getByPlaceholderText('e.g. Rahul');
    fireEvent.change(nameInput, { target: { value: 'A'.repeat(40) } });

    expect(nameInput.value).toHaveLength(35);
  });

  it('strips digits and symbols out of the name as they are typed', () => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    const nameInput = screen.getByPlaceholderText('e.g. Rahul');
    fireEvent.change(nameInput, { target: { value: 'Siva123@Kumar' } });

    expect(nameInput.value).toBe('SivaKumar');
  });

  it('accepts a name at the 35-character boundary and advances past step 1', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText('e.g. Rahul'), { target: { value: 'A'.repeat(17) } });
    fireEvent.change(document.querySelector('input[name="lastName"]'), { target: { value: 'B'.repeat(17) } });
    fillAddress();
    await user.type(screen.getByPlaceholderText('rahul@oryfolks.com'), 'rahul@oryfolks.com');
    await user.type(screen.getByPlaceholderText('9876543210'), '9876543210');
    const dobInput = document.querySelector('input[name="dateOfBirth"]');
    await user.type(dobInput, '1995-05-15');
    const genderSelect = document.querySelector('select[name="gender"]');
    await user.selectOptions(genderSelect, 'Male');

    await user.click(screen.getByText('Next →'));

    expect(screen.queryByText(/must not exceed 35 characters/)).not.toBeInTheDocument();
    // Step 2's Department field is now visible — the wizard advanced.
    expect(await screen.findByText(/Employment/i)).toBeInTheDocument();
  });
});

// ── Shared step-filling helpers ──────────────────────────────────────────────
// fireEvent.change throughout rather than userEvent.type: several fields (name, PAN,
// IFSC, phone, ...) run through a live sanitizer in handleChange (employeeValidation.js)
// that rewrites the value on every change, which interleaves badly with per-keystroke
// typing. Setting the final value directly exercises the same handleChange/sanitizer
// path without fighting that.
const setField = (selector, value) => {
  fireEvent.change(document.querySelector(selector), { target: { value } });
};

const fillAddress = () => {
  setField('input[name="address"]', '12 Gandhi Nagar');
  setField('input[name="city"]', 'Nellore');
  setField('select[name="state"]', 'Andhra Pradesh');
  setField('input[name="pincode"]', '524001');
};
const fillStep1 = () => {
  setField('input[name="firstName"]', 'Rahul');
  setField('input[name="lastName"]', 'Sharma');
  fillAddress();
  setField('input[name="email"]', 'rahul@oryfolks.com');
  setField('input[name="phone"]', '9876543210');
  setField('input[name="dateOfBirth"]', '1995-05-15');
  setField('select[name="gender"]', 'Male');
};
const fillStep2 = (joinDate = '2022-04-11') => {
  setField('select[name="department"]', 'Engineering');
  setField('input[name="designation"]', 'Senior Software Engineer');
  setField('input[name="joinDate"]', joinDate);
  setField('select[name="workState"]', 'Andhra Pradesh');
  setField('input[name="uan"]', '100200300401');
  setField('select[name="reportingManager"]', 'manager@oryfolks.com');
  setField('input[name="workLocation"]', 'Nellore');
};
const fillStep3 = () => setField('input[name="salary"]', '60000');
const fillStep4 = () => {
  setField('input[name="aadhaarNumber"]', '492836175028');
  setField('input[name="panNumber"]', 'ABCDE1234F');
  setField('input[name="bankName"]', 'HDFC Bank');
  setField('input[name="bankAccountNumber"]', '50100234567801');
  setField('input[name="ifscCode"]', 'HDFC0001234');
};
const fillStep5 = () => {
  setField('input[name="emergencyContactName"]', 'Sunitha Kumar');
  setField('input[name="emergencyContactPhone"]', '9849099001');
  setField('select[name="relationship"]', 'Parent');
};

describe('AddEmployeeWizard — Role/Designation duplication', () => {
  it('no longer collects a separate Role / Job Title alongside Designation', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    fillStep1();
    await user.click(screen.getByText('Next →'));

    // Designation survives; the duplicate free-text box that silently fed the RBAC
    // heuristic is gone.
    expect(await screen.findByText('Designation *')).toBeInTheDocument();
    expect(screen.queryByText(/Role \/ Job Title/)).not.toBeInTheDocument();
    expect(document.querySelector('input[name="role"]')).toBeNull();
  });
});

describe('AddEmployeeWizard — Reporting Manager is a required dropdown', () => {
  const openStep2 = async (user) => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);
    fillStep1();
    await user.click(screen.getByText('Next →'));
    await screen.findByText('Reporting Manager *');
  };

  it('offers the managers and Admins to choose from, with nobody chosen in advance', async () => {
    await openStep2(userEvent.setup());

    const select = document.querySelector('select[name="reportingManager"]');
    await screen.findByRole('option', { name: 'Demo Manager (manager@oryfolks.com)' });
    expect([...select.options].map((o) => o.value))
      .toEqual(['', 'manager@oryfolks.com', 'manager2@oryfolks.com', 'admin@oryfolks.com']);
    expect(screen.getByRole('option', { name: 'Demo Admin (admin@oryfolks.com), Admin' })).toBeInTheDocument();
    expect(select.value).toBe('');
  });

  it('does not let step 2 pass without one', async () => {
    const user = userEvent.setup();
    await openStep2(user);
    fillStep2();
    setField('select[name="reportingManager"]', '');

    await user.click(screen.getByText('Next →'));

    expect(await screen.findByText('Reporting Manager is required')).toBeInTheDocument();
    expect(document.querySelector('select[name="reportingManager"]')).not.toBeNull();   // still on step 2
  });
});

describe('AddEmployeeWizard — payroll-blocking fields are required', () => {
  const advanceToStep4 = async (user) => {
    fillStep1();
    await user.click(screen.getByText('Next →'));
    fillStep2();
    await user.click(screen.getByText('Next →'));
    fillStep3();
    await user.click(screen.getByText('Next →'));
  };

  it('blocks step 4 when PAN and bank details are blank', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    await advanceToStep4(user);
    expect(await screen.findByText('Bank & ID Document Information')).toBeInTheDocument();

    // This is exactly how EMP012 was created: straight through with everything blank.
    await user.click(screen.getByText('Next →'));

    expect(await screen.findByText('PAN is required for TDS reporting')).toBeInTheDocument();
    expect(screen.getByText('Aadhaar number is required')).toBeInTheDocument();
    expect(screen.getByText('Bank name is required')).toBeInTheDocument();
    expect(screen.getByText('Account number is required to pay this employee')).toBeInTheDocument();
    expect(screen.getByText('IFSC is required to pay this employee')).toBeInTheDocument();
    // Still on step 4.
    expect(screen.getByText('Bank & ID Document Information')).toBeInTheDocument();
  });

  it('blocks step 5 when the emergency contact is blank', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    await advanceToStep4(user);
    fillStep4();
    await user.click(screen.getByText('Next →'));
    expect(await screen.findByText('Emergency Contact')).toBeInTheDocument();

    await user.click(screen.getByText('Review →'));

    expect(await screen.findByText('Emergency contact name is required')).toBeInTheDocument();
    expect(screen.getByText('Emergency contact phone is required')).toBeInTheDocument();
  });

  it('rejects a join date more than 12 months in the future', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    fillStep1();
    await user.click(screen.getByText('Next →'));
    // An unbounded join date is how EMP012 ended up joining in the future and
    // rendering "-1y -4m" tenure on its profile.
    fillStep2('2099-01-01');
    await user.click(screen.getByText('Next →'));

    expect(await screen.findByText('Join Date cannot be more than 12 months in the future.')).toBeInTheDocument();
  });

  it('rejects a join date that precedes the date of birth', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    fillStep1();                       // DOB 1995-05-15
    await user.click(screen.getByText('Next →'));
    fillStep2('1990-01-01');
    await user.click(screen.getByText('Next →'));

    expect(await screen.findByText('Join Date must be after Date of Birth.')).toBeInTheDocument();
  });
});

describe('AddEmployeeWizard — review step reflects what was entered', () => {
  /**
   * The review step referenced formData.dob, formData.accountNumber and
   * formData.uanNumber — none of which exist on the form state. Combined with a
   * `.filter(v => v !== undefined)`, those rows did not render as empty, they
   * vanished entirely, so the bug was invisible. Each assertion below is one of
   * the three keys that were dead.
   */
  it('shows date of birth, account number and UAN on the review screen', async () => {
    const user = userEvent.setup();
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);

    fillStep1();
    await user.click(screen.getByText('Next →'));
    fillStep2();
    await user.click(screen.getByText('Next →'));
    fillStep3();
    await user.click(screen.getByText('Next →'));
    fillStep4();
    await user.click(screen.getByText('Next →'));
    fillStep5();
    await user.click(screen.getByText('Review →'));

    expect(await screen.findByText('Review Everything Before Submitting')).toBeInTheDocument();

    // The three previously-dead keys.
    expect(screen.getByText('1995-05-15')).toBeInTheDocument();
    expect(screen.getByText('50100234567801')).toBeInTheDocument();
    expect(screen.getByText('100200300401')).toBeInTheDocument();

    // Monthly Gross was missing from the review entirely — the single most
    // important number on the form.
    expect(screen.getByText('Monthly Gross:')).toBeInTheDocument();
    expect(screen.getByText('₹60,000')).toBeInTheDocument();

    // Designation was collected and required, but never shown back.
    expect(screen.getByText('Senior Software Engineer')).toBeInTheDocument();
  });
});

// ── 2026-12-02: an intern has an internship length; the probation starts when they are made Full-Time ─────────
describe('AddEmployeeWizard — an intern has an internship duration', () => {
  const openStep2 = async (user) => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);
    fillStep1();
    await user.click(screen.getByText('Next →'));
    await screen.findByText('Reporting Manager *');
  };
  const internshipSelect = () => document.querySelector('select[name="internshipMonths"]');
  const probationSelect = () => document.querySelector('select[name="probationMonths"]');

  it('shows nothing about an internship for a Full-Time employee, who gets the probation list instead', async () => {
    await openStep2(userEvent.setup());
    fillStep2();

    expect(internshipSelect()).toBeNull();
    expect(probationSelect()).not.toBeNull();
    expect(document.querySelector('input[name="probationEndDate"]')).toBeNull();   // a length is chosen, not a date typed
  });

  it('choosing Intern shows the duration, 3 months to begin with, and the lengths on the list', async () => {
    await openStep2(userEvent.setup());
    setField('select[name="employmentType"]', 'Intern');

    const select = internshipSelect();
    expect(select).not.toBeNull();
    expect(select.value).toBe('3');
    expect([...select.options].map((o) => o.textContent)).toEqual(['1 month', '2 months', '3 months', '6 months', '9 months', '12 months']);
  });

  it('says when the internship ends once there is a join date, and follows the length', async () => {
    await openStep2(userEvent.setup());
    fillStep2('2026-11-02');
    setField('select[name="employmentType"]', 'Intern');
    expect(screen.getByTestId('internship-hint')).toHaveTextContent('Ends on 2 Feb 2027.');

    setField('select[name="internshipMonths"]', '6');
    expect(screen.getByTestId('internship-hint')).toHaveTextContent('Ends on 2 May 2027.');
  });

  it('keeps the probation list for an intern, counted from the date of joining, and asks what follows the internship', async () => {
    await openStep2(userEvent.setup());
    fillStep2('2026-11-02');
    setField('select[name="employmentType"]', 'Intern');

    expect(probationSelect().value).toBe('6');
    expect(screen.getByTestId('probation-hint')).toHaveTextContent('Runs alongside the internship, from the date of joining.');
    expect(screen.getByTestId('probation-hint')).toHaveTextContent('Ends on 2 May 2027.');
    expect(document.querySelector('input[name="fullTimeDesignation"]')).not.toBeNull();
    expect(document.querySelector('input[name="fullTimeMonthlyGross"]')).not.toBeNull();
  });

  it('does not go on until the role and pay after the internship are entered', async () => {
    const user = userEvent.setup();
    await openStep2(user);
    fillStep2('2026-11-02');
    setField('select[name="employmentType"]', 'Intern');
    await user.click(screen.getByText('Next →'));

    expect(screen.getByText('Enter the role they move to after the internship')).toBeInTheDocument();
    expect(screen.getByText('Enter the Monthly Gross after the internship')).toBeInTheDocument();
  });

  it('a designation that names an intern is enough, even with the type left as Full-Time', async () => {
    await openStep2(userEvent.setup());
    setField('input[name="designation"]', 'Software Intern');

    expect(internshipSelect()).not.toBeNull();
  });

  it('going back to Full-Time puts the probation list back, at 6 months', async () => {
    await openStep2(userEvent.setup());
    fillStep2('2026-11-02');
    setField('select[name="employmentType"]', 'Intern');
    setField('select[name="employmentType"]', 'Full-Time');

    expect(internshipSelect()).toBeNull();
    expect(probationSelect()).not.toBeNull();
    expect(probationSelect().value).toBe('6');
  });

  it('sends the internship, the probation from joining and what follows, and shows them on the review step', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: { employeeId: 'EMP-2026-009', name: 'Rahul Sharma' } });
    await openStep2(user);
    fillStep2('2026-11-02');
    setField('select[name="employmentType"]', 'Intern');
    setField('select[name="internshipMonths"]', '6');
    setField('input[name="fullTimeDesignation"]', 'Software Engineer');
    setField('input[name="fullTimeMonthlyGross"]', '80000');
    await user.click(screen.getByText('Next →'));
    fillStep3();
    await user.click(screen.getByText('Next →'));
    fillStep4();
    await user.click(screen.getByText('Next →'));
    fillStep5();
    await user.click(screen.getByText('Review →'));

    expect(await screen.findByText('Review Everything Before Submitting')).toBeInTheDocument();
    expect(screen.getByText('Internship:')).toBeInTheDocument();
    expect(screen.getAllByText('6 months · ends 2 May 2027')).toHaveLength(2);   // internship and probation
    expect(screen.getByText('Probation:')).toBeInTheDocument();
    expect(screen.getByText('Software Engineer · ₹80,000 a month')).toBeInTheDocument();

    await user.click(screen.getByText('Confirm & Create Employee'));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalledWith('/employees', expect.objectContaining({
      employmentType: 'Intern', internshipMonths: 6, probationEndDate: '2027-05-02', probationMonths: 6,
      fullTimeDesignation: 'Software Engineer', fullTimeMonthlyGross: 80000,
    })));
  });

  it('sends no internship length for a Full-Time employee', async () => {
    const user = userEvent.setup();
    api.post.mockClear();
    api.post.mockResolvedValue({ data: { employeeId: 'EMP-2026-010', name: 'Rahul Sharma' } });
    await openStep2(user);
    fillStep2('2022-04-11');
    await user.click(screen.getByText('Next →'));
    fillStep3();
    await user.click(screen.getByText('Next →'));
    fillStep4();
    await user.click(screen.getByText('Next →'));
    fillStep5();
    await user.click(screen.getByText('Review →'));
    await screen.findByText('Review Everything Before Submitting');
    await user.click(screen.getByText('Confirm & Create Employee'));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalledWith('/employees', expect.objectContaining({
      employmentType: 'Full-Time', internshipMonths: null, probationEndDate: '2022-10-11', probationMonths: 6,
    })));
  });
});

// ── 2026-12-02: the probation of a new hire is a length chosen from a list, 6 months to begin with ──────────────
describe('AddEmployeeWizard — the probation period is a dropdown', () => {
  const openStep2 = async (user) => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);
    fillStep1();
    await user.click(screen.getByText('Next →'));
    await screen.findByText('Reporting Manager *');
  };
  const probationSelect = () => document.querySelector('select[name="probationMonths"]');
  const toReview = async (user) => {
    await user.click(screen.getByText('Next →'));
    fillStep3();
    await user.click(screen.getByText('Next →'));
    fillStep4();
    await user.click(screen.getByText('Next →'));
    fillStep5();
    await user.click(screen.getByText('Review →'));
    await screen.findByText('Review Everything Before Submitting');
  };

  it('offers Not applicable, 1, 2, 3, 6, 9 and 12 months, with 6 months chosen', async () => {
    await openStep2(userEvent.setup());
    const select = probationSelect();

    expect(select.value).toBe('6');
    expect([...select.options].map((o) => o.textContent))
      .toEqual(['Not applicable', '1 month', '2 months', '3 months', '6 months', '9 months', '12 months']);
    expect(screen.getByLabelText('Probation Period')).toBe(select);
  });

  it('has the side note "6 months as default", and says the day the probation ends once there is a join date', async () => {
    await openStep2(userEvent.setup());
    expect(screen.getByTestId('probation-hint')).toHaveTextContent('6 months as default.');

    fillStep2('2026-11-02');
    expect(screen.getByTestId('probation-hint')).toHaveTextContent('6 months as default. Ends on 2 May 2027.');

    setField('select[name="probationMonths"]', '3');
    expect(screen.getByTestId('probation-hint')).toHaveTextContent('6 months as default. Ends on 2 Feb 2027.');
  });

  it('changing the join date moves the end of the probation, and keeps the length chosen', async () => {
    await openStep2(userEvent.setup());
    fillStep2('2026-11-02');
    setField('select[name="probationMonths"]', '12');
    setField('input[name="joinDate"]', '2026-12-01');

    expect(probationSelect().value).toBe('12');
    expect(screen.getByTestId('probation-hint')).toHaveTextContent('Ends on 1 Dec 2027.');
  });

  it('Not applicable says there is no probation', async () => {
    await openStep2(userEvent.setup());
    fillStep2('2026-11-02');
    setField('select[name="probationMonths"]', '0');

    expect(screen.getByTestId('probation-hint')).toHaveTextContent('No probation: Active from the date of joining.');
  });

  it('sends the chosen length and the day it ends, and shows both on the review step', async () => {
    const user = userEvent.setup();
    api.post.mockClear();
    api.post.mockResolvedValue({ data: { employeeId: 'EMP-2026-011', name: 'Rahul Sharma' } });
    await openStep2(user);
    fillStep2('2026-11-02');
    setField('select[name="probationMonths"]', '12');
    await toReview(user);

    expect(screen.getByText('Probation:')).toBeInTheDocument();
    expect(screen.getByText('12 months · ends 2 Nov 2027')).toBeInTheDocument();
    await user.click(screen.getByText('Confirm & Create Employee'));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalledWith('/employees', expect.objectContaining({
      probationMonths: 12, probationEndDate: '2027-11-02',
    })));
  });

  it('sends 0 and no date for Not applicable', async () => {
    const user = userEvent.setup();
    api.post.mockClear();
    api.post.mockResolvedValue({ data: { employeeId: 'EMP-2026-012', name: 'Rahul Sharma' } });
    await openStep2(user);
    fillStep2('2026-11-02');
    setField('select[name="probationMonths"]', '0');
    await toReview(user);

    expect(screen.getByText('Not applicable')).toBeInTheDocument();
    await user.click(screen.getByText('Confirm & Create Employee'));

    await vi.waitFor(() => expect(api.post).toHaveBeenCalledWith('/employees', expect.objectContaining({
      probationMonths: 0, probationEndDate: null,
    })));
  });
});

describe('AddEmployeeWizard — first and last name make the Employee ID', () => {
  it('shows the ID the server would give the name, and asks for nothing to be typed', async () => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);
    const id = screen.getByLabelText('Employee ID');
    expect(id.value).toBe('');

    setField('input[name="firstName"]', 'Rahul');
    setField('input[name="lastName"]', 'Sharma');

    await vi.waitFor(() => expect(id.value).toBe('OF-IT-SR-021'));
    expect(id.readOnly).toBe(true);
  });

  it('does not leave step 1 without a last name and the full address', () => {
    render(<AddEmployeeWizard isOpen={true} onClose={vi.fn()} onAdd={vi.fn()} />);
    setField('input[name="firstName"]', 'Rahul');

    fireEvent.click(screen.getByText('Next →'));

    for (const message of ['Last name is required', 'Street address is required', 'City is required', 'State is required']) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(document.querySelector('select[name="department"]')).toBeNull();
  });
});
