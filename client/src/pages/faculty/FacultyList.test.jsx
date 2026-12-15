import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFetch } from '../../hooks/useFetch.js';
import FacultyList from './FacultyList.jsx';

const { listTotal } = vi.hoisted(() => ({ listTotal: { value: 40 } }));

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { id: 1, role: 'monitoring_viewer' } }),
}));
vi.mock('../../hooks/useOrgUnits.js', () => ({
  useOrgUnits: () => ({ campuses: [], schools: [], campusNames: ['Tanauan'], schoolNames: [], loading: false }),
}));
vi.mock('../../api/facultyApi', () => ({ facultyApi: {} }));
vi.mock('../../hooks/useFetch.js', () => ({
  useFetch: vi.fn((url, params) => {
    if (url !== '/faculty') return { data: [], loading: false, error: null, refetch: vi.fn() };
    const perPage = params?.per_page || 25;
    const page = params?.page || 1;
    return {
      data: {
        data: [{ id: 1, first_name: 'Ana', last_name: 'Cruz', email: 'ana.cruz@evsu.edu.ph' }],
        meta: { page, per_page: perPage, total: listTotal.value, last_page: Math.ceil(listTotal.value / perPage) },
      },
      loading: false,
      error: null,
      refetch: vi.fn(),
    };
  }),
}));

const renderPage = (entry = '/faculty') => render(<MemoryRouter initialEntries={[entry]}><FacultyList /></MemoryRouter>);
const lastPageAsked = () => useFetch.mock.calls.filter(([url]) => url === '/faculty').at(-1)[1].page ?? 1;

beforeEach(() => {
  useFetch.mockClear();
  listTotal.value = 40;
});

describe('faculty table pagination', () => {
  it('hides the pagination footer at 25 faculty or fewer', () => {
    listTotal.value = 25;
    renderPage();
    expect(screen.queryByRole('combobox', { name: 'Rows per page' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('shows rows per page past 25 faculty, and pages past 100 even at 100 per page', () => {
    listTotal.value = 130;
    renderPage();
    expect(screen.getByText('Page 1 of 6')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '100' } });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('moves forward and back with Next and Previous', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(lastPageAsked()).toBe(2);
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(lastPageAsked()).toBe(1);
  });
});
