import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ConfirmProvider } from '../components/ui/ConfirmDialog.jsx';
import { useUnsavedChangesWarning } from './useUnsavedChangesWarning.js';

function Form() {
  const allowNavigation = useUnsavedChangesWarning(true);
  const navigate = useNavigate();
  return <><Link to="/other">Leave</Link><button onClick={() => {
    allowNavigation(); navigate('/other');
  }}>Save successfully</button></>;
}

function setup() {
  const router = createMemoryRouter([
    { path: '/form', element: <ConfirmProvider><Form /></ConfirmProvider> },
    { path: '/other', element: <p>Other page</p> },
  ], { initialEntries: ['/other', '/form'] });
  const view = render(<RouterProvider router={router} />);
  router.unmountView = view.unmount;
  return router;
}

describe('unsaved form navigation', () => {
  it('keeps edits when leaving is cancelled, then permits discarding', async () => {
    const router = setup();
    fireEvent.click(screen.getByText('Leave'));
    fireEvent.click(await screen.findByText('Keep editing'));
    await waitFor(() => expect(router.state.blockers.size).toBe(1));
    expect(router.state.location.pathname).toBe('/form');
    fireEvent.click(screen.getByText('Leave'));
    fireEvent.click(await screen.findByText('Discard changes'));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
  });

  it('guards browser Back', async () => {
    const router = setup();
    await act(async () => { void router.navigate(-1); });
    expect(await screen.findByText('Keep editing')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Discard changes'));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
  });

  it('does not prompt after a successful save', async () => {
    setup();
    fireEvent.click(screen.getByText('Save successfully'));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('guards reloads and removes the guard on unmount', () => {
    const router = setup();
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    router.unmountView();
    const afterUnmount = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(afterUnmount);
    expect(afterUnmount.defaultPrevented).toBe(false);
    router.dispose();
  });
});
