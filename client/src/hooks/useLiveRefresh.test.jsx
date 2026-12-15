import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveRefresh, LIVE_REFRESH_POLL_MS } from './useLiveRefresh.js';

const { socketState } = vi.hoisted(() => ({ socketState: { value: null } }));
vi.mock('../contexts/SocketContext.jsx', () => ({ useOptionalSocket: () => socketState.value }));

const signal = entity => window.dispatchEvent(new CustomEvent('rmeims:data_changed', { detail: { entity } }));

describe('useLiveRefresh', () => {
  beforeEach(() => { vi.useFakeTimers(); socketState.value = { connected: true }; });
  afterEach(() => { vi.useRealTimers(); });

  it('refreshes once for a burst of matching signals and ignores other kinds', () => {
    const refresh = vi.fn();
    renderHook(() => useLiveRefresh(['verification', 'publication'], refresh));

    act(() => { signal('verification'); signal('publication'); signal('verification'); });
    act(() => { vi.advanceTimersByTime(500); });
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => { signal('chat'); vi.advanceTimersByTime(500); });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not poll while a socket is connected', () => {
    const refresh = vi.fn();
    renderHook(() => useLiveRefresh(['verification'], refresh));
    act(() => { vi.advanceTimersByTime(LIVE_REFRESH_POLL_MS * 3); });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('polls instead when the account has no socket (the M&E Officer)', () => {
    socketState.value = { connected: false };
    const refresh = vi.fn();
    renderHook(() => useLiveRefresh(['verification'], refresh));
    act(() => { vi.advanceTimersByTime(LIVE_REFRESH_POLL_MS * 2); });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('stops listening after unmount', () => {
    const refresh = vi.fn();
    const { unmount } = renderHook(() => useLiveRefresh(['verification'], refresh));
    unmount();
    act(() => { signal('verification'); vi.advanceTimersByTime(500); });
    expect(refresh).not.toHaveBeenCalled();
  });
});
