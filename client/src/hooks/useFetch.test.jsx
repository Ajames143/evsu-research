import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFetch } from './useFetch.js';

const mockGet = vi.hoisted(() => vi.fn());

vi.mock('../api/axios.js', () => ({
  default: { get: mockGet },
}));

describe('useFetch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('combines every page when allPages is enabled', async () => {
    mockGet
      .mockResolvedValueOnce({
        data: { data: [{ id: 1 }], meta: { page: 1, last_page: 2, total: 2, per_page: 1 } },
      })
      .mockResolvedValueOnce({
        data: { data: [{ id: 2 }], meta: { page: 2, last_page: 2, total: 2, per_page: 1 } },
      });

    const { result } = renderHook(() => useFetch(
      '/proposals',
      { per_page: 100, sort: 'created_at' },
      { allPages: true },
    ));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data.data).toEqual([{ id: 1 }, { id: 2 }]);
    expect(mockGet).toHaveBeenNthCalledWith(2, '/proposals', {
      params: { per_page: 100, sort: 'created_at', page: 2 },
      signal: expect.any(AbortSignal),
    });
  });

  it('ignores a page from the previous filter when it finishes after the current results', async () => {
    let finishOlderPage;
    mockGet
      .mockResolvedValueOnce({
        data: { data: [{ id: 1 }], meta: { page: 1, last_page: 2 } },
      })
      .mockImplementationOnce(() => new Promise(resolve => { finishOlderPage = resolve; }))
      .mockResolvedValueOnce({ data: { data: [{ id: 3 }] } });

    const { result, rerender } = renderHook(
      ({ search }) => useFetch('/progress', { search }, { allPages: true }),
      { initialProps: { search: 'old' } },
    );
    await waitFor(() => expect(finishOlderPage).toBeDefined());
    const oldSignal = mockGet.mock.calls[1][1].signal;
    rerender({ search: 'current' });
    await waitFor(() => expect(result.current.data?.data).toEqual([{ id: 3 }]));
    expect(oldSignal.aborted).toBe(true);

    await act(async () => finishOlderPage({ data: { data: [{ id: 2 }] } }));
    expect(result.current.data.data).toEqual([{ id: 3 }]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });
});
