import { describe, it, expect } from 'vitest';
import { lastActivityText } from './ticketTimes';

describe('lastActivityText: when anyone last wrote on a support ticket', () => {
  it('says when the last message (or status change) was, in Indian time, once the ticket has moved', () => {
    expect(lastActivityText({ createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-07T08:22:00Z' }))
      .toBe(' · Last activity 07 Dec 2026, 01:52 pm IST');
  });

  it('says nothing within a minute of the ticket being raised', () => {
    expect(lastActivityText({ createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:45Z' })).toBe('');
  });

  it('says nothing, and never breaks, when a time is missing or unreadable', () => {
    expect(lastActivityText({ createdAt: '2026-12-02T10:00:00Z' })).toBe('');
    expect(lastActivityText({ createdAt: 'nonsense', updatedAt: '2026-12-07T08:22:00Z' })).toBe('');
    expect(lastActivityText(null)).toBe('');
  });
});
