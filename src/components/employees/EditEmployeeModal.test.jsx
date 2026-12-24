import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EditEmployeeModal from './EditEmployeeModal';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ADMIN' } }) }));

const MANAGERS = [
  { email: 'manager@oryfolks.com', name: 'Demo Manager', role: 'MANAGER', employeeId: 'EMP-MGR' },
  { email: 'manager2@oryfolks.com', name: 'Demo Manager Two', role: 'MANAGER', employeeId: 'EMP-MGR2' },
  { email: 'admin@oryfolks.com', name: 'Demo Admin', role: 'ADMIN', employeeId: null },
];

const employee = (reportingManager, email = 'person@oryfolks.com') => ({
  id: 7, employeeId: 'EMP-7', name: 'Some Person', email, department: 'Engineering', designation: 'Engineer',
  workState: 'Andhra Pradesh', taxRegime: 'New', reportingManager,
});

async function open(record, { onUpdate = vi.fn() } = {}) {
  render(<EditEmployeeModal isOpen employee={record} onClose={vi.fn()} onUpdate={onUpdate} />);
  fireEvent.click(screen.getByText('Employment Details'));
  const select = () => document.querySelector('select[name="reportingManager"]');
  await waitFor(() => expect(select()?.options.length).toBeGreaterThan(1));
  return { select, onUpdate, save: () => fireEvent.click(screen.getByRole('button', { name: /Update Employee/ })) };
}

describe('EditEmployeeModal — Reporting Manager is a required dropdown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  it('shows the current manager as chosen, however the stored value was typed', async () => {
    for (const stored of ['MANAGER2@oryfolks.com', 'Demo Manager Two', 'emp-mgr2']) {
      const { select } = await open(employee(stored));
      expect(select().value, stored).toBe('manager2@oryfolks.com');
      document.body.innerHTML = '';
    }
  });

  it('never offers the employee as their own manager', async () => {
    const { select } = await open(employee('admin@oryfolks.com', 'manager@oryfolks.com'));

    expect([...select().options].map((o) => o.value)).toEqual(['', 'manager2@oryfolks.com', 'admin@oryfolks.com']);
  });

  it('a stored value that is not a manager is pointed out, and the record is not saved until one is chosen', async () => {
    const { select, onUpdate, save } = await open(employee('Lead Person'));

    expect(select().value).toBe('');
    expect(screen.getByText('Currently "Lead Person", which is not a manager. Choose one.')).toBeInTheDocument();
    save();
    expect(await screen.findByText('Reporting Manager is required')).toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalled();

    fireEvent.change(select(), { target: { value: 'manager2@oryfolks.com' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].reportingManager).toBe('manager2@oryfolks.com');
  });

  it('an employee with none on record gets the default manager', async () => {
    const { select } = await open(employee(null));

    expect(select().value).toBe('manager@oryfolks.com');
  });

  it('if the list cannot be loaded, other edits can still be saved and the manager is left as it was', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    const onUpdate = vi.fn();
    render(<EditEmployeeModal isOpen employee={employee('manager2@oryfolks.com')} onClose={vi.fn()} onUpdate={onUpdate} />);

    fireEvent.click(screen.getByRole('button', { name: /Update Employee/ }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].reportingManager).toBe('manager2@oryfolks.com');
  });
});

// ── 2026-12-02: an intern's internship length, and the probation of someone made Full-Time from an internship ──
describe('EditEmployeeModal — internship and probation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  const intern = (over = {}) => ({
    ...employee('manager@oryfolks.com'), designation: 'Software Intern', employmentType: 'Intern', joinDate: '2026-11-02',
    internshipMonths: 3, internshipEndDate: '2027-02-02', probationEndDate: null, ...over,
  });
  const months = () => document.querySelector('select[name="internshipMonths"]');
  const probation = () => document.querySelector('select[name="probationLength"]');

  it('shows an intern their internship length, the end it gives, their probation and what follows the internship', async () => {
    await open(intern());

    expect(months().value).toBe('3');
    expect([...months().options].map((o) => o.textContent)).toEqual(['Not recorded', '1 month', '2 months', '3 months', '6 months', '9 months', '12 months']);
    expect(screen.getByText('Ends on 2 Feb 2027.')).toBeInTheDocument();
    expect(probation()).not.toBeNull();
    expect(document.querySelector('input[name="fullTimeDesignation"]')).not.toBeNull();
    expect(document.querySelector('input[name="fullTimeMonthlyGross"]')).not.toBeNull();
  });

  it('saves a changed length', async () => {
    const { onUpdate, save } = await open(intern());
    fireEvent.change(months(), { target: { value: '9' } });
    expect(screen.getByText('Ends on 2 Aug 2027.')).toBeInTheDocument();
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(Number(onUpdate.mock.calls[0][0].internshipMonths)).toBe(9);
  });

  it('an intern whose length was never recorded shows "Not recorded" and is not given one', async () => {
    await open(intern({ internshipMonths: null, internshipEndDate: null }));

    expect(months().value).toBe('');
    expect(screen.getByText('Not recorded: choose a length to set the day the internship ends.')).toBeInTheDocument();
  });

  it("correcting the join date of an intern does not invent a probation date for them", async () => {
    const { onUpdate, save } = await open(intern());
    fireEvent.change(document.querySelector('input[name="joinDate"]'), { target: { value: '2026-11-16' } });
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].joinDate).toBe('2026-11-16');
    expect(onUpdate.mock.calls[0][0].probationEndDate || '').toBe('');
  });

  it('someone made Full-Time from an internship has no internship field, shows their probation, and keeps its end when the join date is corrected', async () => {
    const { onUpdate, save } = await open(intern({
      employmentType: 'Full-Time', designation: 'Software Engineer', status: 'Probation', probationMonths: 6, probationEndDate: '2027-02-21',
    }));

    expect(months()).toBeNull();
    expect(probation()).toBeNull();   // their probation does not count from the join date, so it keeps its own day
    expect(screen.getByDisplayValue('6 months')).toBeInTheDocument();
    expect(screen.getByText('Counted from the date of joining.')).toBeInTheDocument();

    fireEvent.change(document.querySelector('input[name="joinDate"]'), { target: { value: '2026-11-16' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].probationEndDate).toBe('2027-02-21');
  });

  it('an ordinary employee has no internship field and no probation date field: the probation is a dropdown', async () => {
    await open(employee('manager@oryfolks.com'));

    expect(months()).toBeNull();
    expect(probation()).not.toBeNull();
    expect(document.querySelector('input[name="probationEndDate"]')).toBeNull();
  });
});

// ── 2026-12-02: the probation of an ordinary employee is a length chosen from a list, as on Add Employee ───────
describe('EditEmployeeModal — the probation period is a dropdown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  const hire = (over = {}) => ({
    ...employee('manager@oryfolks.com'), designation: 'Software Engineer', employmentType: 'Full-Time', status: 'Probation',
    joinDate: '2026-11-02', probationEndDate: '2027-05-02', ...over,
  });
  const probation = () => document.querySelector('select[name="probationLength"]');
  const status = () => document.querySelector('select[name="status"]');
  const lengths = () => [...probation().options].map((o) => o.textContent);

  it('offers Not applicable, 1, 2, 3, 6, 9 and 12 months, with no empty choice, and shows the length the stored date is', async () => {
    await open(hire());

    expect(lengths()).toEqual(['Not applicable', '1 month', '2 months', '3 months', '6 months', '9 months', '12 months']);
    expect(probation().value).toBe('6');
    expect(screen.getByText('Ends on 2 May 2027.')).toBeInTheDocument();
  });

  it('someone with no probation date on record shows Not applicable', async () => {
    await open(hire({ status: 'Active', probationEndDate: null }));

    expect(probation().value).toBe('0');
    expect(screen.getByText('No probation.')).toBeInTheDocument();
  });

  it('a day that is not on the list is shown as it is, kept until a length is chosen, and replaced when one is', async () => {
    const { onUpdate, save } = await open(hire({ probationEndDate: '2027-03-15' }));

    expect(probation().value).toBe('custom');
    expect(lengths()[0]).toBe('Custom: ends 15 Mar 2027');
    expect(screen.getByText('A day agreed with HR. Choose a length to replace it.')).toBeInTheDocument();

    fireEvent.change(document.querySelector('input[name="joinDate"]'), { target: { value: '2026-11-16' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].probationEndDate).toBe('2027-03-15');   // left alone, and no length sent
    expect(onUpdate.mock.calls[0][0].probationMonths).toBeUndefined();

    fireEvent.change(probation(), { target: { value: '3' } });
    expect(probation().value).toBe('3');
    expect(lengths()).not.toContain('Custom: ends 15 Mar 2027');
    expect(screen.getByText('Ends on 16 Feb 2027.')).toBeInTheDocument();
  });

  it('choosing a length sets the day it ends, and sends the length and the day', async () => {
    const { onUpdate, save } = await open(hire());
    fireEvent.change(probation(), { target: { value: '12' } });

    expect(screen.getByText('Ends on 2 Nov 2027.')).toBeInTheDocument();
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0]).toEqual(expect.objectContaining({ probationMonths: 12, probationEndDate: '2027-11-02', status: 'Probation' }));
  });

  it('Not applicable clears the end, and someone on Probation becomes Active', async () => {
    const { onUpdate, save } = await open(hire());
    fireEvent.change(probation(), { target: { value: '0' } });

    expect(screen.getByText('No probation.')).toBeInTheDocument();
    expect(status().value).toBe('Active');
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0]).toEqual(expect.objectContaining({ probationMonths: 0, probationEndDate: '', status: 'Active' }));
  });

  it('Not applicable leaves any other status as it is', async () => {
    await open(hire({ status: 'On Leave' }));
    fireEvent.change(probation(), { target: { value: '0' } });

    expect(status().value).toBe('On Leave');
  });

  it('correcting the join date moves the end and keeps the length chosen', async () => {
    const { onUpdate, save } = await open(hire());
    fireEvent.change(document.querySelector('input[name="joinDate"]'), { target: { value: '2026-12-01' } });

    expect(probation().value).toBe('6');
    expect(screen.getByText('Ends on 1 Jun 2027.')).toBeInTheDocument();
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].probationEndDate).toBe('2027-06-01');
  });

  it('clearing the join date for a moment does not lose the length', async () => {
    await open(hire());
    const join = document.querySelector('input[name="joinDate"]');
    fireEvent.change(join, { target: { value: '' } });
    fireEvent.change(join, { target: { value: '2026-12-01' } });

    expect(probation().value).toBe('6');
    expect(screen.getByText('Ends on 1 Jun 2027.')).toBeInTheDocument();
  });

  it('Not applicable stays none when the join date is corrected', async () => {
    const { onUpdate, save } = await open(hire({ status: 'Active', probationEndDate: null }));
    fireEvent.change(document.querySelector('input[name="joinDate"]'), { target: { value: '2026-12-01' } });
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].probationEndDate || '').toBe('');
  });

  it('an edit that does not touch the probation sends no length, so the server leaves the day alone', async () => {
    const { onUpdate, save } = await open(hire());
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].probationMonths).toBeUndefined();
    expect(onUpdate.mock.calls[0][0].probationEndDate).toBe('2027-05-02');
  });
});

describe('EditEmployeeModal — correcting a mistyped salary', () => {
  const paid = { ...employee('manager2@oryfolks.com'), salary: 500000, annualCtc: 6033600, employmentType: 'Full-Time' };
  const serverSays = (rule) => api.get.mockImplementation((url) => Promise.resolve({
    data: url === '/employees/reporting-managers' ? MANAGERS : url === '/employees/7/pay-correction' ? rule : [],
  }));
  const gross = () => document.querySelector('input[name="salary"]');

  async function openPay() {
    const view = await open(paid);
    fireEvent.click(screen.getByText('Compensation'));
    return view;
  }

  beforeEach(() => vi.clearAllMocks());

  it('unlocks the figures when nothing has been paid on them, and asks why', async () => {
    serverSays({ allowed: true, reason: null });
    const { onUpdate, save } = await openPay();
    await screen.findByText('No payslip yet: a wrongly typed figure can be corrected here.');
    expect(gross()).toBeEnabled();

    fireEvent.change(gross(), { target: { value: '50000' } });
    save();
    expect(await screen.findByText('Say why the pay is being corrected')).toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalled();

    fireEvent.change(document.querySelector('input[name="salaryChangeReason"]'), { target: { value: 'typed wrong' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ salary: '50000', salaryChangeReason: 'typed wrong' });
  });

  it('keeps them locked and says why once there is a payslip', async () => {
    serverSays({ allowed: false, reason: 'They already have a payslip, so pay moves only through a raise in Compensation.' });
    await openPay();

    expect(await screen.findByText(/They already have a payslip/)).toBeInTheDocument();
    expect(gross()).toBeDisabled();
  });
});

describe('EditEmployeeModal — last working day', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  const record = (extra) => ({ ...employee('manager@oryfolks.com'), status: 'Active', ...extra });
  const status = () => document.querySelector('select[name="status"]');
  const lastDay = () => document.querySelector('input[name="lastWorkingDay"]');

  it.each(['Notice Period', 'Absconded', 'Deceased'])('moving someone to %s is not saved without the date', async (to) => {
    const { onUpdate, save } = await open(record());
    expect(lastDay()).toBeNull();
    fireEvent.change(status(), { target: { value: to } });
    save();
    expect(await screen.findByText('Last working day is required')).toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalled();

    fireEvent.change(lastDay(), { target: { value: '2027-01-15' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ status: to, lastWorkingDay: '2027-01-15' });
  });

  it('someone already Terminated with no date can be given one', async () => {
    const { onUpdate, save } = await open(record({ status: 'Terminated' }));
    fireEvent.change(lastDay(), { target: { value: '2026-12-10' } });
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ status: 'Terminated', lastWorkingDay: '2026-12-10' });
  });

  it('an old Notice Period record with no date can still be edited', async () => {
    const { onUpdate, save } = await open(record({ status: 'Notice Period' }));
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
  });
});

describe('EditEmployeeModal — names and work location', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  it('saves a corrected work location, and an older record without a last name is still saved', async () => {
    const { onUpdate, save } = await open({ ...employee('admin@oryfolks.com'), workLocation: 'Nellore' });

    fireEvent.change(document.querySelector('input[name="workLocation"]'), { target: { value: 'Hyderabad' } });
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    const sent = onUpdate.mock.calls[0][0];
    expect([sent.workLocation, sent.firstName, sent.lastName, sent.name]).toEqual(['Hyderabad', 'Some Person', '', 'Some Person']);
  });

  it('will not empty a work location or a last name that is on record', async () => {
    const { onUpdate, save } = await open({ ...employee('admin@oryfolks.com'), firstName: 'Some', lastName: 'Person', workLocation: 'Nellore' });
    fireEvent.click(screen.getByText('Identity'));
    if (!document.querySelector('input[name="lastName"]')) fireEvent.click(screen.getByText('Identity'));

    fireEvent.change(document.querySelector('input[name="lastName"]'), { target: { value: '' } });
    fireEvent.change(document.querySelector('input[name="workLocation"]'), { target: { value: '' } });
    save();

    expect(await screen.findByText('Last name is required')).toBeInTheDocument();
    expect(screen.getByText('Work Location is required')).toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalled();
  });
});

describe('EditEmployeeModal — a relationship the list does not offer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  it('is shown as it is stored, and is saved unchanged', async () => {
    const { onUpdate, save } = await open({ ...employee('admin@oryfolks.com'), relationship: 'Guardian' });
    fireEvent.click(screen.getByText('Emergency Contact & Address'));
    if (!document.querySelector('select[name="relationship"]')) fireEvent.click(screen.getByText('Emergency Contact & Address'));

    expect(document.querySelector('select[name="relationship"]').value).toBe('Guardian');
    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0].relationship).toBe('Guardian');
  });
});

describe('EditEmployeeModal — a surname initial', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/employees/reporting-managers' ? MANAGERS : [] }));
  });

  it('is kept as the last name and left out of the full name', async () => {
    const { onUpdate, save } = await open({ ...employee('admin@oryfolks.com'), name: 'Thanusree', firstName: 'Thanusree', lastName: 'C' });

    save();

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    const sent = onUpdate.mock.calls[0][0];
    expect([sent.name, sent.firstName, sent.lastName]).toEqual(['Thanusree', 'Thanusree', 'C']);
  });
});
