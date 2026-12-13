import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast.jsx';

function Actions() {
  const toast = useToast();
  return <>
    <button onClick={() => toast.error('Upload failed. Try again.')}>Error</button>
    <button onClick={() => toast.warning('Check your files.')}>Warning</button>
    <button onClick={() => toast.success('Draft saved.')}>Success</button>
    <button onClick={() => toast.info('Keep this notice.', 0)}>Persistent info</button>
  </>;
}

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('notification duration', () => {
  it('keeps errors and warnings until dismissed', () => {
    vi.useFakeTimers();
    render(<ToastProvider><Actions /></ToastProvider>);
    fireEvent.click(screen.getByText('Error'));
    fireEvent.click(screen.getByText('Warning'));
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByText('Upload failed. Try again.')).toBeInTheDocument();
    expect(screen.getByText('Check your files.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss' })[0]);
    expect(screen.queryByText('Upload failed. Try again.')).not.toBeInTheDocument();
  });

  it('expires success messages while respecting an explicit persistent duration', () => {
    vi.useFakeTimers();
    render(<ToastProvider><Actions /></ToastProvider>);
    fireEvent.click(screen.getByText('Success'));
    fireEvent.click(screen.getByText('Persistent info'));
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText('Draft saved.')).not.toBeInTheDocument();
    expect(screen.getByText('Keep this notice.')).toBeInTheDocument();
  });
});
