import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import FilterBar from './FilterBar';

/** A stand-in for useFilters' return value. */
function makeFilters(values = {}) {
  return {
    values: { search: '', stage: '', campus: [], active: '', date_from: '', date_to: '', budget_min: '', budget_max: '', ...values },
    inputs: { search: values.search || '' },
    set: vi.fn(),
    toggle: vi.fn(),
    setMany: vi.fn(),
    clear: vi.fn(),
  };
}

const FIELDS = [
  { key: 'search', type: 'search', placeholder: 'Search proposals' },
  { key: 'stage', type: 'select', label: 'Stages', options: [{ value: 'ongoing', label: 'Ongoing', count: 4 }] },
  { key: 'campus', type: 'multi', label: 'Campus', options: [{ value: 'Main', count: 7 }, { value: 'Tanauan', count: 2 }] },
  { key: 'active', type: 'tristate', label: 'Active' },
  { type: 'range', label: 'Budget', min: 'budget_min', max: 'budget_max', prefix: '₱' },
];

describe('FilterBar', () => {
  it('renders a control per field, with option counts', () => {
    render(<FilterBar fields={FIELDS} filters={makeFilters()} />);
    expect(screen.getByPlaceholderText('Search proposals')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Ongoing (4)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Campus' })).toBeInTheDocument();
    expect(screen.getByLabelText('Budget min')).toBeInTheDocument();
  });

  it('routes each control change to the filter state', () => {
    const filters = makeFilters();
    render(<FilterBar fields={FIELDS} filters={filters} />);

    fireEvent.change(screen.getByPlaceholderText('Search proposals'), { target: { value: 'soil' } });
    expect(filters.set).toHaveBeenCalledWith('search', 'soil');

    fireEvent.change(screen.getByLabelText('Stages'), { target: { value: 'ongoing' } });
    expect(filters.set).toHaveBeenCalledWith('stage', 'ongoing');

    fireEvent.change(screen.getByLabelText('Budget max'), { target: { value: '500000' } });
    expect(filters.set).toHaveBeenCalledWith('budget_max', '500000');
  });

  it('opens a multi-select and toggles a value', () => {
    const filters = makeFilters();
    render(<FilterBar fields={FIELDS} filters={filters} />);
    fireEvent.click(screen.getByRole('button', { name: 'Campus' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Tanauan/ }));
    expect(filters.toggle).toHaveBeenCalledWith('campus', 'Tanauan');
  });

  it('shows a removable chip per active value and a Clear all', () => {
    const filters = makeFilters({ campus: ['Main'], active: 'false', budget_min: '1000' });
    render(<FilterBar fields={FIELDS} filters={filters} />);

    fireEvent.click(screen.getByRole('button', { name: /Campus: Main/ }));
    expect(filters.toggle).toHaveBeenCalledWith('campus', 'Main');

    fireEvent.click(screen.getByRole('button', { name: /Active: No/ }));
    expect(filters.set).toHaveBeenCalledWith('active', '');

    fireEvent.click(screen.getByRole('button', { name: /Budget: from ₱1,000/ }));
    expect(filters.setMany).toHaveBeenCalledWith({ budget_min: '', budget_max: '' });

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(filters.clear).toHaveBeenCalled();
  });

  it('gives a chip-only field (a page-owned toggle) a removable chip but no control', () => {
    const filters = makeFilters({ stale: 'true' });
    render(<FilterBar fields={[...FIELDS, { key: 'stale', type: 'chip', label: 'Stale (> 30 days)' }]} filters={filters} />);
    expect(screen.queryByLabelText('Stale (> 30 days)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Stale \(> 30 days\)/ }));
    expect(filters.set).toHaveBeenCalledWith('stale', '');
  });

  it('shows no chip row when nothing is filtered', () => {
    render(<FilterBar fields={FIELDS} filters={makeFilters()} />);
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });

  it('puts fields past primaryCount behind More filters', () => {
    render(<FilterBar fields={FIELDS} filters={makeFilters()} primaryCount={2} />);
    expect(screen.queryByRole('button', { name: 'Campus' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /More filters/ }));
    expect(screen.getByRole('button', { name: 'Campus' })).toBeInTheDocument();
  });
});
