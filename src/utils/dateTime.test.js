import { describe, it, expect } from 'vitest';
import { formatDateTime, formatDateTimeIST, formatTime, formatDate, formatCalendarDate, IST } from './dateTime';

// The device zone must never change what is shown: every timestamp is rendered in IST.
describe('dateTime (IST display)', () => {
  it('uses Asia/Kolkata', () => expect(IST).toBe('Asia/Kolkata'));

  it('renders a UTC instant as IST wall-clock time', () => {
    // 04:35 UTC = 10:05 IST
    expect(formatTime('2026-09-24T04:35:00Z', { hour: '2-digit', minute: '2-digit', hour12: false })).toBe('10:05');
    expect(formatDateTime('2026-09-24T04:35:00Z', { dateStyle: 'medium', timeStyle: 'short' })).toMatch(/24 Sept? 2026.*10:05/i);
  });

  it('puts an instant just after midnight IST on the IST calendar day, not the UTC one', () => {
    // 18:45 UTC on the 23rd is 00:15 IST on the 24th
    expect(formatDate('2026-09-23T18:45:00Z', { day: '2-digit', month: '2-digit', year: 'numeric' })).toBe('24/09/2026');
  });

  it('accepts Date objects and a different locale', () => {
    expect(formatDate(new Date('2026-09-23T18:45:00Z'), { day: '2-digit', month: 'short' }, 'en-GB')).toMatch(/24 Sep/);
  });

  it('returns an empty string for empty or invalid input instead of "Invalid Date"', () => {
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime('')).toBe('');
    expect(formatDateTime('not a date')).toBe('');
    expect(formatTime(undefined)).toBe('');
    expect(formatDate('garbage')).toBe('');
  });
});

// HR-APR-001: audit timestamps must say which clock they are on.
describe('formatDateTimeIST', () => {
  it('writes the zone out and renders in IST whatever the device zone is', () => {
    expect(formatDateTimeIST('2026-10-05T12:06:07.549002Z')).toBe('05 Oct 2026, 05:36 pm IST');
  });
  it('is empty for a missing or invalid value so callers can show a dash', () => {
    expect(formatDateTimeIST(null)).toBe('');
    expect(formatDateTimeIST('not a date')).toBe('');
  });
});

// A pay date / joining date / date of birth is a calendar date, not an instant: it must read the same on every device.
describe('formatCalendarDate', () => {
  it('shows a plain calendar date as written', () => {
    expect(formatCalendarDate('2026-07-31')).toBe('31 Jul 2026');
    expect(formatCalendarDate('2026-01-01', { day: '2-digit', month: 'long', year: 'numeric' })).toBe('01 January 2026');
    expect(formatCalendarDate('2026-07-31', { day: '2-digit', month: 'short', year: 'numeric' }, 'en-GB')).toBe('31 Jul 2026');
  });

  it('does not shift to the previous day when the device zone is behind UTC', () => {
    const original = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';          // midnight UTC is still the 30th there
    try {
      expect(formatCalendarDate('2026-07-31')).toBe('31 Jul 2026');
    } finally {
      process.env.TZ = original;
    }
  });

  it('shows the IST calendar date of an instant, and nothing for empty input', () => {
    expect(formatCalendarDate('2026-07-30T20:00:00Z')).toBe('31 Jul 2026');   // 01:30 IST on the 31st
    expect(formatCalendarDate(null)).toBe('');
    expect(formatCalendarDate('')).toBe('');
  });
});
