import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useInactivityTimeout } from './useInactivityTimeout';
import { authApi } from '../api/authApi';
import { sessionExpiredBus } from '../api/sessionExpiredBus';

vi.mock('../api/authApi', () => ({
  authApi: {
    logout: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('../api/sessionExpiredBus', () => ({
  sessionExpiredBus: {
    emit: vi.fn(),
  },
}));

describe('useInactivityTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does nothing when user is null', () => {
    const setUser = vi.fn();
    renderHook(() => useInactivityTimeout(null, setUser, 1000));

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(authApi.logout).not.toHaveBeenCalled();
    expect(setUser).not.toHaveBeenCalled();
    expect(sessionExpiredBus.emit).not.toHaveBeenCalled();
  });

  it('triggers logout and emits session expired when inactive past timeout', async () => {
    const setUser = vi.fn();
    const user = { id: 1, email: 'test@evsu.edu.ph' };
    const timeoutMs = 1000; // 1 second for test

    renderHook(() => useInactivityTimeout(user, setUser, timeoutMs));

    // Initially active
    expect(localStorage.getItem('rmeims_last_active')).toBeTruthy();

    // Fast-forward past timeout and check interval
    await act(async () => {
      vi.advanceTimersByTime(16000);
    });

    expect(authApi.logout).toHaveBeenCalled();
    expect(setUser).toHaveBeenCalledWith(null);
    expect(sessionExpiredBus.emit).toHaveBeenCalled();
    expect(localStorage.getItem('rmeims_last_active')).toBeNull();
  });

  it('resets timer when activity is recorded', async () => {
    const setUser = vi.fn();
    const user = { id: 1, email: 'test@evsu.edu.ph' };
    const timeoutMs = 20000; // 20s

    renderHook(() => useInactivityTimeout(user, setUser, timeoutMs));

    // Advance 6s and trigger user activity
    act(() => {
      vi.advanceTimersByTime(6000);
      window.dispatchEvent(new Event('mousemove'));
    });

    // Advance another 15s (total 21s, but last active was at 6s, so only 15s elapsed)
    act(() => {
      vi.advanceTimersByTime(15000);
    });

    // Should NOT have logged out yet
    expect(authApi.logout).not.toHaveBeenCalled();
    expect(setUser).not.toHaveBeenCalled();
  });
});
