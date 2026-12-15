import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../components/ui/ConfirmDialog.jsx';
import api from '../api/axios.js';
import MyUpdate from './MyUpdate.jsx';

vi.mock('../api/axios.js', () => ({ default: { get: vi.fn(), patch: vi.fn(), post: vi.fn() } }));
vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { role: 'faculty', instructor_id: 7 } }),
}));
vi.mock('../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }), useOptionalToast: () => null }));

let transferTitle;
let response;

beforeEach(() => {
  transferTitle = 'Sensor transfer';
  response = null;
  api.get.mockReset().mockImplementation(async (url, options) => {
    switch (url) {
      case '/update-cycles/mine':
        return { data: {
          cycle: { name: 'Reporting period', due_on: '2026-12-31' },
          pending: response ? 3 : 4,
          records: [
            { record_type: 'tech_transfer', record_id: 42, title: 'Another transfer', type_label: 'Technology Transfer', link: '/tech-transfer' },
            { record_type: 'tech_transfer', record_id: 81, title: transferTitle, type_label: 'Technology Transfer', link: '/tech-transfer', response, has_saved_change: transferTitle !== 'Sensor transfer' },
            { record_type: 'commercialization', record_id: 99, title: 'Field kit', type_label: 'Commercialization', link: '/commercialization' },
            { record_type: 'proposal', record_id: 81, title: 'Water quality study', type_label: 'Research', state: 'ongoing', link: '/research/81' },
          ],
        } };
      case '/tech-transfers/81':
        return { data: { id: 81, instructor_id: 7, title: transferTitle } };
      case '/commercialization':
        expect(options.params).toEqual({ id: 99 });
        return { data: { data: [{ id: 99, instructor_id: 7, product_name: 'Field kit' }] } };
      case '/proposals/81':
        return { data: { proposal: {
          id: 81, instructor_id: 7, title: 'Water quality study', progress_percent: 40,
          submission_type: 'proposal', stage: 'ongoing', status: 'ongoing',
        } } };
      default:
        return { data: { data: [] } };
    }
  });
  api.patch.mockReset().mockImplementation(async (url, payload) => {
    expect(url).toBe('/tech-transfers/81');
    transferTitle = payload.title;
    return { data: {} };
  });
  api.post.mockReset().mockResolvedValue({ data: {} });
});

afterEach(cleanup);

function openUpdate() {
  const router = createMemoryRouter([{ path: '/my-update', element: <MyUpdate /> }],
    { initialEntries: ['/my-update'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);
  return router;
}

it('edits the selected transfer in place and refreshes its title after saving', async () => {
  const router = openUpdate();
  const title = await screen.findByRole('button', { name: 'Sensor transfer' });
  const answers = within(title.closest('tr'));
  expect(answers.getByRole('button', { name: 'Updated', pressed: false })).toBeDisabled();
  expect(answers.getByRole('button', { name: 'No change', pressed: false })).toBeEnabled();
  fireEvent.click(within(title.closest('tr')).getByText('Technology Transfer'));
  const input = await screen.findByDisplayValue('Sensor transfer');
  const dialog = screen.getByRole('dialog', { name: 'Edit Technology Transfer Case' });
  fireEvent.change(input, { target: { value: 'Updated sensor transfer' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

  expect(await screen.findByRole('button', { name: 'Updated sensor transfer' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(api.patch).toHaveBeenCalledWith('/tech-transfers/81', expect.objectContaining({ title: 'Updated sensor transfer' }));
  expect(api.get).not.toHaveBeenCalledWith('/tech-transfers', expect.objectContaining({ params: { page: 1, per_page: 20 } }));
  expect(router.state.location.pathname).toBe('/my-update');

  api.post.mockImplementation(async (_url, payload) => {
    response = payload.response;
    return { data: {} };
  });
  const row = screen.getByRole('button', { name: 'Updated sensor transfer' }).closest('tr');
  const updated = within(row).getByRole('button', { name: 'Updated', pressed: false });
  expect(updated).toBeEnabled();
  fireEvent.click(updated);
  expect(await within(row).findByText('Queued for ORME verification')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/update-cycles/mine/records/tech_transfer/81', { response: 'updated' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  fireEvent.click(within(row).getByRole('button', { name: 'Updated', pressed: true }));
  expect(api.post).toHaveBeenCalledTimes(1);
  fireEvent.click(within(row).getByRole('button', { name: 'No change', pressed: false }));
  expect(await within(row).findByRole('button', { name: 'No change', pressed: true })).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: 'Updated', pressed: false })).toBeInTheDocument();
});

it('opens the exact commercialization form and closes it with Escape', async () => {
  openUpdate();
  fireEvent.click(await screen.findByRole('button', { name: 'Field kit' }));
  expect(await screen.findByDisplayValue('Field kit')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Edit Commercialization' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(api.patch).not.toHaveBeenCalled();
});

it('opens progress for the selected ongoing proposal and offers its details editor', async () => {
  openUpdate();
  fireEvent.click(await screen.findByRole('button', { name: 'Water quality study' }));
  const dialog = await screen.findByRole('dialog', { name: 'Log Research Progress Update' });
  expect(within(dialog).getByText('Water quality study')).toBeInTheDocument();
  expect(within(dialog).getByRole('slider')).toHaveValue('40');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Edit research details' }));
  expect(await screen.findByDisplayValue('Water quality study')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Edit Research' })).toBeInTheDocument();
});
