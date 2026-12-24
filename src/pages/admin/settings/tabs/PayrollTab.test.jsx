import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import PayrollTab from './PayrollTab';

vi.mock('./CompensationStructureCard', () => ({ default: () => null }));
vi.mock('./RaisePolicyCard', () => ({ default: () => null }));

const list = (name) => screen.getByRole('combobox', { name });
const values = (select) => [...select.options].map(o => o.value);

const cycle = (month, start, end, days) => ({ month, start, end, days });
const payCycle = {
  rule: 'DAY_20',
  current: cycle('DEC 2026', '2026-11-21', '2026-12-20', 30),
  pending: null,
  options: [
    { rule: 'DAY_20', first: cycle('JAN 2027', '2026-12-21', '2027-01-20', 31), then: cycle('FEB 2027', '2027-01-21', '2027-02-20', 31) },
    { rule: 'DAY_25', first: cycle('JAN 2027', '2026-12-21', '2027-01-25', 36), then: cycle('FEB 2027', '2027-01-26', '2027-02-25', 31) },
    { rule: 'LAST_WORKING_DAY', first: cycle('JAN 2027', '2026-12-21', '2027-01-29', 40), then: cycle('FEB 2027', '2027-01-30', '2027-02-26', 28) },
  ],
};
const saved = { payCycleRule: 'DAY_20' };
const show = (settings = saved, onChange = () => {}) =>
  render(<PayrollTab settings={settings} savedSettings={saved} payCycle={payCycle} onChange={onChange} readOnly={false} />);

describe('Settings → Payroll → pay cycle, cutoff day and HR review period', () => {
  it('offers the three cycles, with the 21st to the 20th as default', () => {
    show();

    expect(list('Pay Cycle').value).toBe('DAY_20');
    expect(values(list('Pay Cycle'))).toEqual(['DAY_20', 'DAY_25', 'LAST_WORKING_DAY']);
    expect(screen.getByRole('option', { name: '21st of previous month → 20th of pay month (Default)' })).toBeInTheDocument();
  });

  it('offers only the 20th, 25th and last working day as cutoff', () => {
    show();

    expect([...list('Attendance Cutoff Day').options].map(o => o.textContent))
      .toEqual(['20th of the pay month (Default)', '25th of the pay month', 'Last working day of the month']);
  });

  it('keeps cycle and cutoff as one choice: changing either changes both', () => {
    const onChange = vi.fn();
    show(saved, onChange);

    fireEvent.change(list('Attendance Cutoff Day'), { target: { value: 'DAY_25' } });
    expect(onChange).toHaveBeenCalledWith('payroll', 'payCycleRule', 'DAY_25');

    show({ payCycleRule: 'LAST_WORKING_DAY' });
    expect(screen.getAllByRole('combobox', { name: 'Attendance Cutoff Day' }).at(-1).value).toBe('LAST_WORKING_DAY');
  });

  it('sets the HR review period to suit the cycle that is chosen: 20th 2 days, 25th 1 day, last working day none', () => {
    const onChange = vi.fn();
    show(saved, onChange);

    fireEvent.change(list('Pay Cycle'), { target: { value: 'DAY_25' } });
    expect(onChange).toHaveBeenCalledWith('payroll', 'payCycleRule', 'DAY_25');
    expect(onChange).toHaveBeenCalledWith('payroll', 'hrReviewDays', 1);

    fireEvent.change(list('Attendance Cutoff Day'), { target: { value: 'LAST_WORKING_DAY' } });
    expect(onChange).toHaveBeenCalledWith('payroll', 'hrReviewDays', 0);

    fireEvent.change(list('Pay Cycle'), { target: { value: 'DAY_20' } });
    expect(onChange).toHaveBeenLastCalledWith('payroll', 'hrReviewDays', 2);
  });

  it('shows all three lists following one choice when the page keeps the state, as Settings does', () => {
    // the page's change handler is a functional state update; two changes from one click must both land
    const Page = () => {
      const [settings, setSettings] = useState(saved);
      const onChange = (_section, field, value) => setSettings(prev => ({ ...prev, [field]: value }));
      return <PayrollTab settings={settings} savedSettings={saved} payCycle={payCycle} onChange={onChange} readOnly={false} />;
    };
    render(<Page />);

    fireEvent.change(list('Pay Cycle'), { target: { value: 'DAY_25' } });
    expect(list('Attendance Cutoff Day').value).toBe('DAY_25');
    expect(list('HR Review Period').value).toBe('1');

    fireEvent.change(list('HR Review Period'), { target: { value: '2' } });     // adjusted by hand afterwards
    expect(list('Pay Cycle').value).toBe('DAY_25');
    expect(list('HR Review Period').value).toBe('2');

    fireEvent.change(list('Attendance Cutoff Day'), { target: { value: 'LAST_WORKING_DAY' } });
    expect(list('Pay Cycle').value).toBe('LAST_WORKING_DAY');
    expect(list('HR Review Period').value).toBe('0');
  });

  it('warns when the 25th cutoff is kept with a 2-day review', () => {
    show({ payCycleRule: 'DAY_25', hrReviewDays: 2 });

    expect(screen.getByText(/2 days can end after salary day/)).toBeInTheDocument();
  });

  it('says from which pay month a change applies and how long the first cycle is', () => {
    show({ payCycleRule: 'DAY_25' });

    expect(screen.getByText(/When you save: from JAN 2027 pay/)).toHaveTextContent('36 days, a one-off longer month');
  });

  it('warns that the last working day leaves no time before salary day', () => {
    show({ payCycleRule: 'LAST_WORKING_DAY' });

    expect(screen.getByText(/Attendance closes on salary day itself/)).toBeInTheDocument();
  });

  it('offers 2 days (default), 1 day or none for the HR review', () => {
    const onChange = vi.fn();
    show(saved, onChange);

    expect(list('HR Review Period').value).toBe('2');
    expect(values(list('HR Review Period'))).toEqual(['2', '1', '0']);
    fireEvent.change(list('HR Review Period'), { target: { value: '0' } });
    expect(onChange).toHaveBeenCalledWith('payroll', 'hrReviewDays', 0);
  });

  it('locks the cycle lists when the saved choice could not be read', () => {
    render(<PayrollTab settings={{}} onChange={() => {}} readOnly={false} />);

    expect(list('Pay Cycle')).toBeDisabled();
    expect(list('Attendance Cutoff Day')).toBeDisabled();
  });
});
