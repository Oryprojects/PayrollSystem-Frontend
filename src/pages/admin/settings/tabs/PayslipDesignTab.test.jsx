import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const get = vi.fn();
vi.mock('../../../../services/api', () => ({ default: { get: (...a) => get(...a) } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

import PayslipDesignTab from './PayslipDesignTab';
import { defaultCycleDays, paidDaysOf } from './payslip-design/utils';

// The designer's own "Paid Days" box (the preview payslip also prints the figure, so look the input up by its label).
const paidBox = () => screen.getByLabelText('Paid Days');

describe('Paid Days in the payslip design (owner rule: all cycle days, weekends and holidays included, minus LOP)', () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation((url, cfg) => Promise.resolve({
      data: { days: 30, month: cfg?.params?.month, year: cfg?.params?.year },
    }));
  });

  it('is the cycle length minus the LOP days, so the two add up to the cycle', async () => {
    render(<PayslipDesignTab settings={{}} savedSettings={{}} />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    // sample LOP is 2 days, the cycle 30: 28 paid, not the Mon-Fri count of the calendar month
    await waitFor(() => expect(paidBox().value).toBe('28'));
  });

  it('follows the LOP days that are typed', async () => {
    render(<PayslipDesignTab settings={{}} savedSettings={{}} />);
    await waitFor(() => expect(paidBox().value).toBe('28'));
    fireEvent.change(screen.getByDisplayValue('2'), { target: { value: '5' } });
    expect(paidBox().value).toBe('25');
    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '0.5' } });
    expect(paidBox().value).toBe('29.5');
  });

  it('uses the length the server gives for the cycle in force (a changed cycle can make a month longer)', async () => {
    get.mockImplementation(() => Promise.resolve({ data: { days: 36 } }));
    render(<PayslipDesignTab settings={{}} savedSettings={{}} />);
    await waitFor(() => expect(paidBox().value).toBe('34'));
  });

  it('asks the server for the selected pay month', async () => {
    render(<PayslipDesignTab settings={{}} savedSettings={{}} />);
    await waitFor(() => expect(get).toHaveBeenCalledWith('/settings/pay-cycle/month', expect.objectContaining({
      params: { month: new Date().getMonth() + 1, year: new Date().getFullYear() },
    })));
  });

  it('cannot be typed over: it is worked out, not entered', async () => {
    render(<PayslipDesignTab settings={{}} savedSettings={{}} />);
    await waitFor(() => expect(paidBox().value).toBe('28'));
    expect(paidBox().readOnly).toBe(true);
  });

  it('falls back to the 21st-to-20th length when the server cannot be reached', async () => {
    get.mockImplementation(() => Promise.reject(new Error('offline')));
    render(<PayslipDesignTab settings={{}} savedSettings={{}} />);
    const now = new Date();
    const expected = defaultCycleDays(now.getMonth(), now.getFullYear());
    await waitFor(() => expect(paidBox().value).toBe(String(expected - 2)));
  });
});

describe('cycle day helpers', () => {
  it('counts the 21st-to-20th cycle in calendar days, whatever the weekdays', () => {
    expect(defaultCycleDays(11, 2026)).toBe(30);  // 21 Nov - 20 Dec
    expect(defaultCycleDays(7, 2026)).toBe(31);   // 21 Jul - 20 Aug
    expect(defaultCycleDays(2, 2026)).toBe(28);   // 21 Feb - 20 Mar
    expect(defaultCycleDays(0, 2027)).toBe(31);   // 21 Dec - 20 Jan (year boundary)
  });

  it('keeps Paid Days + LOP Days equal to the cycle, and never goes below zero', () => {
    expect(paidDaysOf(30, 2)).toBe('28');
    expect(paidDaysOf(31, '0.5')).toBe('30.5');
    expect(paidDaysOf(30, '')).toBe('30');
    expect(paidDaysOf(30, 99)).toBe('0');
  });
});
