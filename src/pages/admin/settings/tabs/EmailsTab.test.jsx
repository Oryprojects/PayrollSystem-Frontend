import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const get = vi.fn();
const put = vi.fn();
vi.mock('../../../../services/api', () => ({ default: { get: (...a) => get(...a), put: (...a) => put(...a) } }));
let mockRole = 'ADMIN';
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: mockRole, name: 'Test' } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import EmailsTab from './EmailsTab';

const ph = (name, hint = `${name} hint`) => ({ name, hint });

const scenarios = () => [
  {
    key: 'WELCOME', label: 'Welcome & Portal Activation', when: 'When a person is added.', who: 'The new person.',
    optional: false, enabled: true, customised: false,
    subject: 'Welcome to OFPS', body: 'Dear {{Employee_Name}}, password {{Temporary_Password}}',
    defaultSubject: 'Welcome to OFPS', defaultBody: 'Dear {{Employee_Name}}, password {{Temporary_Password}}',
    placeholders: [ph('Employee_Name', 'Their name'), ph('Temporary_Password')], required: ['Temporary_Password'],
  },
  {
    key: 'PAYOUT', label: 'Bonus, Arrears & Allowance Payout', when: 'When HR approves a payment.', who: 'The person it is for.',
    optional: true, enabled: false, customised: false,
    subject: 'A payment for you', body: 'Hello {{Employee_Name}}, {{Payout_Type}}',
    defaultSubject: 'A payment for you', defaultBody: 'Hello {{Employee_Name}}, {{Payout_Type}}',
    placeholders: [ph('Employee_Name'), ph('Payout_Type'), ph('Amount')], required: ['Payout_Type'],
  },
  {
    key: 'TERMINATION', label: 'Employment Termination / Separation', when: 'When a termination is confirmed.', who: 'The person.',
    optional: false, enabled: true, customised: false,
    subject: 'End of your employment', body: 'Hello {{Employee_Name}}, last day {{Last_Working_Day}}',
    defaultSubject: 'End of your employment', defaultBody: 'Hello {{Employee_Name}}, last day {{Last_Working_Day}}',
    assetHandover: 'Return the laptop.', fnfTimeline: 'Within 30 days.',
    defaultAssetHandover: 'Return the laptop.', defaultFnfTimeline: 'Within 30 days.',
    placeholders: [ph('Employee_Name'), ph('Last_Working_Day')], required: ['Employee_Name', 'Last_Working_Day'],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockRole = 'ADMIN';
  get.mockResolvedValue({ data: { data: scenarios() } });
  put.mockImplementation((url, body) => {
    const key = url.split('/').pop();
    const base = scenarios().find((s) => s.key === key);
    return Promise.resolve({ data: { message: `${base.label} e-mail saved`, data: { ...base, ...body, customised: true } } });
  });
});

const choose = (key) => fireEvent.change(screen.getByLabelText(/^Email Scenario/), { target: { value: key } });

describe('EmailsTab (Automated Email Templates)', () => {
  it('lists every e-mail in a numbered dropdown at the top and starts on the first', async () => {
    render(<EmailsTab />);
    const select = await screen.findByLabelText(/^Email Scenario/);
    expect(select).toHaveValue('WELCOME');
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual([
      '1. Welcome & Portal Activation', '2. Bonus, Arrears & Allowance Payout', '3. Employment Termination / Separation']);
    expect(screen.getByLabelText('Subject')).toHaveValue('Welcome to OFPS');
    expect(screen.getByLabelText(/^Message/)).toHaveValue('Dear {{Employee_Name}}, password {{Temporary_Password}}');
    expect(screen.getByText(/when a person is added/)).toBeInTheDocument();
  });

  it('switching the scenario switches the subject, message and the placeholder buttons', async () => {
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    expect(screen.getByRole('button', { name: '{{Temporary_Password}}' })).toBeInTheDocument();

    choose('PAYOUT');
    expect(screen.getByLabelText('Subject')).toHaveValue('A payment for you');
    expect(screen.getByLabelText(/^Message/)).toHaveValue('Hello {{Employee_Name}}, {{Payout_Type}}');
    expect(screen.getByRole('button', { name: '{{Amount}}' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '{{Temporary_Password}}' })).toBeNull();
  });

  it('a placeholder button puts its name into the message where the cursor is, and the hint is its tooltip', async () => {
    render(<EmailsTab />);
    const body = await screen.findByLabelText(/^Message/);
    body.focus();
    body.setSelectionRange(5, 5);
    fireEvent.click(screen.getByRole('button', { name: '{{Employee_Name}}' }));
    expect(body.value.startsWith('Dear {{Employee_Name}}{{Employee_Name}}')).toBe(true);
    expect(screen.getByRole('button', { name: '{{Employee_Name}}' })).toHaveAttribute('title', 'Their name');
  });

  it('a placeholder goes into the subject when that is the box last used', async () => {
    render(<EmailsTab />);
    const subject = await screen.findByLabelText('Subject');
    fireEvent.focus(subject);
    subject.setSelectionRange(0, 0);
    fireEvent.click(screen.getByRole('button', { name: '{{Employee_Name}}' }));
    expect(subject.value).toBe('{{Employee_Name}}Welcome to OFPS');
    expect(screen.getByLabelText(/^Message/)).toHaveValue('Dear {{Employee_Name}}, password {{Temporary_Password}}');
  });

  it('Save is off until something changes, then saves only that e-mail', async () => {
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    const save = screen.getByRole('button', { name: 'Save e-mail wording' });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Welcome aboard' } });
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith('/email-templates/WELCOME',
      { subject: 'Welcome aboard', body: 'Dear {{Employee_Name}}, password {{Temporary_Password}}' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save e-mail wording' })).toBeDisabled());
  });

  it('an edit is kept while another e-mail is looked at, and the list says which one is unsaved', async () => {
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Half written' } });

    choose('PAYOUT');
    expect(screen.getByLabelText('Subject')).toHaveValue('A payment for you');
    expect(screen.getByRole('button', { name: 'Save e-mail wording' })).toBeDisabled();
    expect(screen.getByRole('option', { name: '1. Welcome & Portal Activation (unsaved changes)' })).toBeInTheDocument();

    choose('WELCOME');
    expect(screen.getByLabelText('Subject')).toHaveValue('Half written');
    expect(screen.getByRole('button', { name: 'Save e-mail wording' })).toBeEnabled();
  });

  it('a notice that is new has an on/off switch, off to start with, and saving sends the switch', async () => {
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    expect(screen.queryByLabelText(/Off: this e-mail is not sent|On: this e-mail is sent/)).toBeNull();   // WELCOME: nothing to switch

    choose('PAYOUT');
    const toggle = screen.getByLabelText('Off: this e-mail is not sent');
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(screen.getByLabelText('On: this e-mail is sent')).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Save e-mail wording' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/email-templates/PAYOUT',
      { subject: 'A payment for you', body: 'Hello {{Employee_Name}}, {{Payout_Type}}', enabled: true }));
  });

  it('the termination e-mail keeps its handover and settlement texts, and saves them with it', async () => {
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    expect(screen.queryByLabelText(/^Asset handover instructions/)).toBeNull();

    choose('TERMINATION');
    expect(screen.getByLabelText(/^Asset handover instructions/)).toHaveValue('Return the laptop.');
    expect(screen.getByLabelText(/^Full and final settlement timeline/)).toHaveValue('Within 30 days.');
    expect(screen.getByText(/Keep the reason for the termination out of it/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Full and final settlement timeline/), { target: { value: 'Within 45 days.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save e-mail wording' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/email-templates/TERMINATION', {
      subject: 'End of your employment', body: 'Hello {{Employee_Name}}, last day {{Last_Working_Day}}',
      assetHandover: 'Return the laptop.', fnfTimeline: 'Within 45 days.' }));
  });

  it('says which placeholders the message must contain', async () => {
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    expect(screen.getByText(/Must contain \{\{Temporary_Password\}\}\./)).toBeInTheDocument();
    choose('TERMINATION');
    expect(screen.getByText(/Must contain \{\{Employee_Name\}\}, \{\{Last_Working_Day\}\}\./)).toBeInTheDocument();
  });

  it('Restore built-in wording brings the original text back to the boxes, to be saved', async () => {
    const list = scenarios();
    list[0].subject = 'Our own subject';
    list[0].body = 'Our own text {{Temporary_Password}}';
    list[0].customised = true;
    get.mockResolvedValue({ data: { data: list } });
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    const restore = screen.getByRole('button', { name: 'Restore built-in wording' });
    expect(restore).toBeEnabled();

    fireEvent.click(restore);
    expect(screen.getByLabelText('Subject')).toHaveValue('Welcome to OFPS');
    expect(screen.getByLabelText(/^Message/)).toHaveValue('Dear {{Employee_Name}}, password {{Temporary_Password}}');
    expect(screen.getByRole('button', { name: 'Save e-mail wording' })).toBeEnabled();
    expect(restore).toBeDisabled();
  });

  it('the server refusing a wording is shown, and the edit stays', async () => {
    put.mockRejectedValueOnce({ response: { data: { message: 'The message must contain {{Temporary_Password}}.' } } });
    render(<EmailsTab />);
    await screen.findByLabelText(/^Email Scenario/);
    fireEvent.change(screen.getByLabelText(/^Message/), { target: { value: 'No password here' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save e-mail wording' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The message must contain {{Temporary_Password}}.');
    expect(screen.getByLabelText(/^Message/)).toHaveValue('No password here');
    expect(screen.getByRole('button', { name: 'Save e-mail wording' })).toBeEnabled();
  });

  it('only an Administrator can see or change the wording, and nothing is asked of the server for anyone else', async () => {
    mockRole = 'HR';
    render(<EmailsTab />);
    expect(screen.getByText('Only an Administrator can change this wording.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Email Scenario/)).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('a list that cannot be loaded says so', async () => {
    get.mockRejectedValueOnce({ response: { data: { message: 'Could not load the e-mail wording.' } } });
    render(<EmailsTab />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the e-mail wording.');
  });
});
