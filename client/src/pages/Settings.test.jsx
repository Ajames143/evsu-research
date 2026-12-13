import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui/Toast.jsx';
import Settings from './Settings.jsx';

const { updateProfile, data } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  data: {
    user: { id: 12, role: 'faculty', email: 'maria@example.com' },
    faculty: { first_name: 'Maria', last_name: 'Santos', highest_degree: "Master's Degree", campus: 'Main' },
  },
}));
vi.mock('../hooks/useFetch.js', () => ({
  useFetch: () => ({ data, loading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { role: 'faculty' }, refreshUser: vi.fn() }),
}));
vi.mock('../api/settingsApi', () => ({ settingsApi: { updateProfile } }));

beforeEach(() => { updateProfile.mockReset(); updateProfile.mockResolvedValue({}); });

function setup() {
  return render(<MemoryRouter><ToastProvider><Settings /></ToastProvider></MemoryRouter>);
}

it('shows the assigned campus as read-only and omits it from profile saves', async () => {
  setup();
  const campus = screen.getByLabelText('School/Campus');
  expect(campus).toHaveValue('Main');
  expect(campus).toHaveAttribute('readonly');
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  await waitFor(() => expect(updateProfile).toHaveBeenCalled());
  expect(updateProfile.mock.calls[0][0]).not.toHaveProperty('campus');
});

describe('profile highest degree', () => {
  it('prefills a previously saved degree and submits a degree from the dropdown', async () => {
    setup();
    const input = screen.getByRole('combobox', { name: 'Highest Degree' });
    await waitFor(() => expect(input).toHaveValue("Master's Degree"));
    fireEvent.change(input, { target: { value: 'Doctor of Information Technology (DIT)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ highest_degree: 'Doctor of Information Technology (DIT)' })));
  });

  it('allows the optional degree to be cleared', async () => {
    setup();
    const input = screen.getByRole('combobox', { name: 'Highest Degree' });
    await waitFor(() => expect(input).toHaveValue("Master's Degree"));
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ highest_degree: '' })));
  });
});
