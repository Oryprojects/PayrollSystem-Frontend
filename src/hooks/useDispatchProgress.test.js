import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import useDispatchProgress, { normStatus, progressLabel } from './useDispatchProgress';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));

describe('dispatch status helpers', () => {
  it('matches the backend casing (SENT/FAILED/PENDING) however it is written', () => {
    expect(normStatus('SENT')).toBe('SENT');
    expect(normStatus('Failed')).toBe('FAILED');
    expect(normStatus(null)).toBe('');
  });

  it('words the progress the same way everywhere', () => {
    expect(progressLabel({ total: 5, sent: 2, failed: 1, pending: 2, done: false })).toBe('Sending 3 of 5…');
    expect(progressLabel({ total: 5, sent: 5, failed: 0, pending: 0, done: true })).toBe('5 sent');
    expect(progressLabel({ total: 5, sent: 3, failed: 2, pending: 0, done: true })).toBe('3 sent, 2 failed');
  });
});

describe('useDispatchProgress', () => {
  it('follows only the tracked employees and settles when none is PENDING', async () => {
    let reads = 0;
    api.get.mockImplementation(() => {
      reads += 1;
      const e2 = reads < 3 ? 'PENDING' : 'FAILED';
      return Promise.resolve({ data: { data: [
        { employeeId: 'E1', status: 'SENT' },                 // not tracked: must not count
        { employeeId: 'E2', status: e2 },
      ] } });
    });
    const { result } = renderHook(() => useDispatchProgress('run-1', true));
    await waitFor(() => expect(result.current.rows).toHaveLength(2));

    act(() => result.current.track(['E2']));
    expect(result.current.progress).toMatchObject({ total: 1, sent: 0, done: false });   // not read yet: never the old SENT rows
    await waitFor(() => expect(result.current.progress).toMatchObject({ total: 1, sent: 0, failed: 1, done: true }), { timeout: 6000 });
  }, 10000);
});
