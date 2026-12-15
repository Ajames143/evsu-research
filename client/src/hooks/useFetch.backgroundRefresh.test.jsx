import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGet, mockToastError } = vi.hoisted(() => ({ mockGet: vi.fn(), mockToastError: vi.fn() }));
vi.mock('../api/axios.js', () => ({ default: { get: mockGet } }));
vi.mock('../components/ui/Toast.jsx', () => ({ useOptionalToast: () => ({ error: mockToastError }) }));

import { useFetch } from './useFetch.js';

const loaded = async () => {
  const hook = renderHook(() => useFetch('/things'));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};

describe('useFetch refetch after a save', () => {
  beforeEach(() => { mockGet.mockReset(); mockToastError.mockReset(); });

  it('refreshes in the background: no loading state, new data replaces the old', async () => {
    mockGet.mockResolvedValueOnce({ data: { rows: ['old'] } });
    const { result } = await loaded();
    const states = [];
    mockGet.mockImplementationOnce(async () => { states.push(result.current.loading); return { data: { rows: ['new'] } }; });

    await act(async () => { await result.current.refetch(); });

    expect(states).toEqual([false]);
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual({ rows: ['new'] });
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('keeps the last loaded data and reports a failed refresh with an error toast', async () => {
    mockGet.mockResolvedValueOnce({ data: { rows: ['old'] } });
    const { result } = await loaded();
    mockGet.mockRejectedValueOnce({ response: { status: 500, data: { error: 'Server busy.' } } });

    await act(async () => { await result.current.refetch(); });

    expect(result.current.data).toEqual({ rows: ['old'] });
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(mockToastError).toHaveBeenCalledWith('Server busy.');
  });

  it('leaves an expired session to the session handling, without a second message', async () => {
    mockGet.mockResolvedValueOnce({ data: { rows: ['old'] } });
    const { result } = await loaded();
    mockGet.mockRejectedValueOnce({ response: { status: 401, data: { error: 'Session ended.' } } });

    await act(async () => { await result.current.refetch(); });

    expect(result.current.data).toEqual({ rows: ['old'] });
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('retries a failed first load as a normal load', async () => {
    mockGet.mockRejectedValueOnce({ response: { status: 500, data: { error: 'Down.' } } });
    const { result } = await loaded();
    expect(result.current.error).toBe('Down.');
    mockGet.mockResolvedValueOnce({ data: { rows: ['ok'] } });

    await act(async () => { await result.current.refetch(); });

    expect(result.current.error).toBeNull();
    expect(result.current.data).toEqual({ rows: ['ok'] });
    expect(mockToastError).not.toHaveBeenCalled();
  });
});
