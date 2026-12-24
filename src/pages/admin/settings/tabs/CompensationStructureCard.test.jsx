import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import CompensationStructureCard from './CompensationStructureCard';
import PayrollTab from './PayrollTab';
import api from '../../../../services/api';
import { toast } from 'sonner';
import { formatDateTimeIST } from '../../../../utils/dateTime';

let mockRole = 'admin';
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: mockRole, name: 'Test' } }) }));
vi.mock('../../../../services/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const BOUNDS = { maxPerYear: 12, maxPercent: '100.00', maxMonths: '12.00', maxRupees: '10000000.00' };
const type = (code, kind, label, basis, min, max, maxPerYear, over = {}) => ({
  code, kind, label, basis, min, max, maxPerYear, manual: true, note: null,
  rangeText: '', limitText: maxPerYear === 0 ? 'no yearly limit' : maxPerYear === 1 ? 'once a year' : `${maxPerYear} a year`, ...over,
});
const TYPES = [
  type('ANNUAL_INCREMENT', 'INCREMENT', 'Annual increment (appraisal)', 'PERCENT_OF_CTC', '3.00', '20.00', 1, { note: 'Once a year at the appraisal.' }),
  type('PROMOTION_INCREMENT', 'INCREMENT', 'Promotion or role-change increment', 'PERCENT_OF_CTC', '8.00', '30.00', 1),
  type('PERFORMANCE_BONUS', 'BONUS', 'Annual performance bonus (variable pay)', 'PERCENT_OF_CTC', '5.00', '20.00', 1),
  type('SPOT_AWARD', 'BONUS', 'Spot award (recognition)', 'RUPEES', '1000.00', '10000.00', 4),
  type('QUARTERLY_PERFORMANCE_ALLOWANCE', 'PERFORMANCE_ALLOWANCE', 'Quarterly performance allowance', 'RUPEES', '1500.00', '15000.00', 4),
  type('ARREARS_INCREMENT', 'ARREARS', 'Arrears: raise difference for past months', 'RUPEES', '0.00', '10000000.00', 0, { manual: false }),
  type('ARREARS_SKIPPED_SALARY', 'ARREARS', 'Arrears: salary of a skipped month', 'MONTHS_OF_PAY', '0.25', '1.00', 12),
];
// nobody has changed it yet: the starting structure
const STARTING = { types: TYPES, reviewed: false, lastChange: null, bounds: BOUNDS };
const REVIEWED = { ...STARTING, reviewed: true, lastChange: { by: 'admin', at: '2026-11-08T10:30:00', reason: 'Board decision, 3 Nov' } };

const open = async (structure = STARTING) => {
  api.get.mockResolvedValue({ data: { data: structure } });
  render(<CompensationStructureCard />);
  await screen.findByLabelText('Spot award (recognition): most');
};
const box = (label) => screen.getByLabelText(label);
const type_ = (label, value) => fireEvent.change(box(label), { target: { value } });
const why = (text = 'Board decision') => fireEvent.change(screen.getByLabelText('Reason for the change'), { target: { value: text } });
const lastPut = () => api.put.mock.calls.at(-1)[1];
const edit = () => fireEvent.click(screen.getByRole('button', { name: 'Edit structure' }));

beforeEach(() => {
  vi.clearAllMocks();
  mockRole = 'admin';
  api.put.mockImplementation(async () => ({ data: { message: 'Saved, and HR has been told.', data: REVIEWED } }));
});

describe('Compensation pay structure card — what is shown', () => {
  it('lists every pay type under its kind with its least, most and times a year, read-only until Edit structure is pressed', async () => {
    await open();
    expect(api.get).toHaveBeenCalledWith('/settings/compensation-structure');
    for (const heading of ['Raises', 'Bonuses', 'Performance allowance', 'Arrears']) expect(screen.getByText(heading)).toBeInTheDocument();
    expect(box('Spot award (recognition): least')).toHaveValue('1000');
    expect(box('Spot award (recognition): most')).toHaveValue('10000');
    expect(box('Spot award (recognition): times a year')).toHaveValue('4');
    expect(box('Annual increment (appraisal): most')).toHaveValue('20');
    expect(box('Arrears: salary of a skipped month: least')).toHaveValue('0.25');
    expect(box('Spot award (recognition): most')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save structure' })).not.toBeInTheDocument();

    edit();
    expect(box('Spot award (recognition): most')).toBeEnabled();
  });

  it('says what each pay type is measured in', async () => {
    await open();
    expect(within(screen.getByTestId('type-ANNUAL_INCREMENT')).getByText('% rise on the CTC')).toBeInTheDocument();
    expect(within(screen.getByTestId('type-PERFORMANCE_BONUS')).getByText('% of annual CTC')).toBeInTheDocument();
    expect(within(screen.getByTestId('type-SPOT_AWARD')).getByText('₹')).toBeInTheDocument();
    expect(within(screen.getByTestId('type-ARREARS_SKIPPED_SALARY')).getByText('months of pay')).toBeInTheDocument();
  });

  it('shows a pay type\'s note, and what the system makes itself as worked out by the system and never as a box', async () => {
    await open();
    expect(screen.getByText('Once a year at the appraisal.')).toBeInTheDocument();
    const system = screen.getByTestId('type-ARREARS_INCREMENT');
    expect(within(system).getAllByText('worked out by the system')).toHaveLength(2);      // its least and its most
    expect(within(system).getByText('no yearly limit')).toBeInTheDocument();
    expect(within(system).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('says that every request goes to HR whatever its size, and that a change here does not wait for HR to confirm it', async () => {
    await open();
    expect(screen.getByText(/Every request goes to HR, whatever its size/)).toBeInTheDocument();
    expect(screen.getByText(/does not wait for HR to confirm it/)).toBeInTheDocument();
  });

  it('flags the starting structure as not yet adopted by the company; once changed or confirmed the warning is gone and the last change shows', async () => {
    await open();
    expect(screen.getByTestId('starting-structure-note')).toHaveTextContent('starting structure for an IT company, not yet adopted by your company');
    expect(screen.queryByTestId('last-change')).not.toBeInTheDocument();
  });

  it('once reviewed there is no warning, and who last changed it, when and why is shown', async () => {
    await open(REVIEWED);
    expect(screen.queryByTestId('starting-structure-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('last-change')).toHaveTextContent(`Last changed ${formatDateTimeIST('2026-11-08T10:30:00')} by admin`);
    expect(screen.getByTestId('last-change')).toHaveTextContent('“Board decision, 3 Nov”');
  });

  it('a failed load says so instead of showing empty boxes', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'Server unavailable' } } });
    render(<CompensationStructureCard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');
    expect(screen.queryByLabelText('Spot award (recognition): most')).not.toBeInTheDocument();
  });
});

describe('Compensation pay structure card — changing it', () => {
  it('needs a reason before it can be saved, and sends only the figures that changed', async () => {
    await open();
    edit();
    type_('Spot award (recognition): most', '12000');
    type_('Spot award (recognition): times a year', '6');
    const save = screen.getByRole('button', { name: 'Save structure' });
    expect(save).toBeDisabled();
    expect(save).toHaveAttribute('title', 'Give a reason first');

    why('Spot awards go up, six a year');
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put).toHaveBeenCalledWith('/settings/compensation-structure', {
      types: { SPOT_AWARD: { max: 12000, maxPerYear: 6 } }, reason: 'Spot awards go up, six a year',
    });
    expect(toast.success).toHaveBeenCalledWith('Saved, and HR has been told.');
  });

  it('the reason is sent trimmed, and what is typed in the figures is read as numbers', async () => {
    await open();
    edit();
    type_('Spot award (recognition): most', ' 12000 ');
    why('   Board decision, 9 Nov   ');
    fireEvent.click(screen.getByRole('button', { name: 'Save structure' }));

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put).toHaveBeenCalledWith('/settings/compensation-structure', { types: { SPOT_AWARD: { max: 12000 } }, reason: 'Board decision, 9 Nov' });
  });

  it('typing a figure back to what it was is not a change', async () => {
    await open();
    edit();
    type_('Spot award (recognition): most', '12000');
    type_('Spot award (recognition): most', '10000');
    why();
    expect(screen.getByRole('button', { name: 'Save structure' })).toBeDisabled();
  });

  it('after saving it leaves editing, shows the structure the server answered with, and clears the reason', async () => {
    await open();
    edit();
    type_('Spot award (recognition): most', '12000');
    why();
    fireEvent.click(screen.getByRole('button', { name: 'Save structure' }));

    expect(await screen.findByRole('button', { name: 'Edit structure' })).toBeInTheDocument();
    expect(screen.queryByTestId('starting-structure-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('last-change')).toBeInTheDocument();
    edit();
    expect(screen.getByLabelText('Reason for the change')).toHaveValue('');
  });

  it('says the same rules the server holds before anything is sent: a number with 2 decimals, most not below least, within the top, a whole number a year', async () => {
    await open();
    edit();
    type_('Spot award (recognition): most', 'lots');
    expect(screen.getByText('A number with at most 2 decimals.')).toBeInTheDocument();
    type_('Spot award (recognition): most', '500');
    expect(screen.getByText('The most cannot be less than the least.')).toBeInTheDocument();
    type_('Spot award (recognition): most', '10000001');
    expect(screen.getByText('The most cannot be more than ₹1,00,00,000.')).toBeInTheDocument();
    type_('Annual performance bonus (variable pay): most', '150');
    expect(screen.getByText('The most cannot be more than 100.')).toBeInTheDocument();
    type_('Annual increment (appraisal): most', '150');
    expect(screen.queryAllByText('The most cannot be more than 100.')).toHaveLength(1);
    type_('Annual increment (appraisal): most', '0');
    expect(screen.queryByText('The most must be more than 0.')).not.toBeInTheDocument();
    type_('Arrears: salary of a skipped month: most', '13');
    expect(screen.getByText('The most cannot be more than 12.')).toBeInTheDocument();
    type_('Spot award (recognition): times a year', '2.5');
    expect(screen.getByText('A whole number from 0 to 12 (0 means no yearly limit).')).toBeInTheDocument();
    type_('Spot award (recognition): times a year', '13');
    expect(screen.getAllByText('A whole number from 0 to 12 (0 means no yearly limit).').length).toBeGreaterThan(0);
    why();
    expect(screen.getByRole('button', { name: 'Save structure' })).toBeDisabled();
  });

  it('a least above the most that stays is caught on the least', async () => {
    await open();
    edit();
    type_('Spot award (recognition): least', '20000');
    expect(screen.getByText('The most cannot be less than the least.')).toBeInTheDocument();
  });

  it('0 times a year is allowed and means no limit', async () => {
    await open();
    edit();
    type_('Spot award (recognition): times a year', '0');
    why();
    fireEvent.click(screen.getByRole('button', { name: 'Save structure' }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(lastPut().types.SPOT_AWARD).toEqual({ maxPerYear: 0 });
  });

  it('a refusal from the server is shown and nothing is lost', async () => {
    api.put.mockRejectedValue({ response: { data: { message: 'Spot award (recognition): the most cannot be less than the least.' } } });
    await open();
    edit();
    type_('Spot award (recognition): most', '12000');
    why();
    fireEvent.click(screen.getByRole('button', { name: 'Save structure' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('the most cannot be less than the least');
    expect(toast.error).toHaveBeenCalled();
    expect(box('Spot award (recognition): most')).toHaveValue('12000');
  });

  it('cancel throws away what was typed, and says unsaved changes are saved only with Save structure', async () => {
    await open();
    edit();
    type_('Spot award (recognition): most', '12000');
    expect(screen.getByTestId('unsaved-note')).toHaveTextContent('saved only with “Save structure”');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(box('Spot award (recognition): most')).toHaveValue('10000');
    expect(box('Spot award (recognition): most')).toBeDisabled();
    expect(api.put).not.toHaveBeenCalled();
  });
});

describe('Compensation pay structure card — adopting the starting structure as it is', () => {
  it('offers to confirm it while editing, with a reason, and sends confirm instead of figures', async () => {
    await open();
    edit();
    const confirm = screen.getByRole('button', { name: 'Confirm the structure as it is' });
    expect(confirm).toBeDisabled();
    why('Reviewed with finance, the starting figures are right');
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put).toHaveBeenCalledWith('/settings/compensation-structure', { confirm: true, reason: 'Reviewed with finance, the starting figures are right' });
  });

  it('is not offered once figures have been changed (that is a change, not a confirmation), nor once it is reviewed, nor outside editing', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Confirm the structure as it is' })).not.toBeInTheDocument();
    edit();
    type_('Spot award (recognition): most', '12000');
    expect(screen.queryByRole('button', { name: 'Confirm the structure as it is' })).not.toBeInTheDocument();
  });

  it('is not offered when it has already been reviewed', async () => {
    await open(REVIEWED);
    edit();
    expect(screen.queryByRole('button', { name: 'Confirm the structure as it is' })).not.toBeInTheDocument();
  });
});

describe('Compensation pay structure card — who can change it', () => {
  it('HR sees the structure and the last change but has no way to edit it', async () => {
    mockRole = 'hr';
    await open(REVIEWED);
    expect(screen.queryByRole('button', { name: 'Edit structure' })).not.toBeInTheDocument();
    expect(box('Spot award (recognition): most')).toBeDisabled();
    expect(screen.getByTestId('last-change')).toBeInTheDocument();
  });

  it('is part of Settings › Payroll', async () => {
    api.get.mockResolvedValue({ data: { data: REVIEWED } });
    render(<PayrollTab settings={{}} onChange={vi.fn()} readOnly />);
    expect(await screen.findByText('Compensation pay structure')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Compensation pay structure' })).toContainElement(await screen.findByLabelText('Spot award (recognition): most'));
  });
});
