import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useFilters } from './useFilters';

const FIELDS = { search: 'text', stage: 'value', campus: 'list' };

/** Render the hook at a starting URL, exposing the live location alongside it. */
function setup(initialUrl = '/', options) {
  return renderHook(() => ({ filters: useFilters(FIELDS, options), location: useLocation() }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[initialUrl]}>{children}</MemoryRouter>,
  });
}

describe('useFilters', () => {
  afterEach(() => vi.useRealTimers());

  it('reads its state from the URL', () => {
    const { result } = setup('/?stage=ongoing&campus=Main&campus=Science%2C+Technology&search=rice&page=3');
    const { values, page, params } = result.current.filters;
    expect(values).toEqual({ search: 'rice', stage: 'ongoing', campus: ['Main', 'Science, Technology'] });
    expect(page).toBe(3);
    expect(params).toEqual({ search: 'rice', stage: 'ongoing', campus: ['Main', 'Science, Technology'], page: 3 });
  });

  it('writes discrete changes to the URL and returns to page 1', () => {
    const { result } = setup('/?page=4');
    act(() => result.current.filters.set('stage', 'completed'));
    expect(result.current.location.search).toBe('?stage=completed');
    expect(result.current.filters.page).toBe(1);
  });

  it('toggles list values on and off', () => {
    const { result } = setup('/');
    act(() => result.current.filters.toggle('campus', 'Main'));
    act(() => result.current.filters.toggle('campus', 'Ormoc'));
    expect(result.current.filters.values.campus).toEqual(['Main', 'Ormoc']);
    act(() => result.current.filters.toggle('campus', 'Main'));
    expect(result.current.location.search).toBe('?campus=Ormoc');
    act(() => result.current.filters.toggle('campus', 'Industry, Innovation'));
    expect(result.current.filters.values.campus).toEqual(['Ormoc', 'Industry, Innovation']);
  });

  it('debounces text filters but shows the typed value immediately', () => {
    vi.useFakeTimers();
    const { result } = setup('/', { debounce: 300 });
    act(() => result.current.filters.set('search', 'soil'));
    expect(result.current.filters.inputs.search).toBe('soil');
    expect(result.current.filters.values.search).toBe('');
    act(() => { vi.advanceTimersByTime(300); });
    expect(result.current.filters.values.search).toBe('soil');
  });

  it('sends defaults only for keys absent from the URL, and does not count them as active', () => {
    const { result } = setup('/?campus=Main', { defaults: { stage: 'ongoing,completed' } });
    expect(result.current.filters.filterParams).toEqual({ stage: 'ongoing,completed', campus: ['Main'] });
    expect(result.current.filters.activeCount).toBe(1);
    expect(result.current.location.search).toBe('?campus=Main');
  });

  it('keeps page out of filterParams (analytics and export ignore paging)', () => {
    const { result } = setup('/?stage=ongoing&page=2');
    expect(result.current.filters.filterParams).toEqual({ stage: 'ongoing' });
  });

  it('clear removes every filter but leaves unrelated URL state', () => {
    const { result } = setup('/?stage=ongoing&campus=Main&search=x&view=analytics');
    act(() => result.current.filters.clear());
    expect(result.current.location.search).toBe('?view=analytics');
    expect(result.current.filters.inputs.search).toBe('');
    expect(result.current.filters.activeCount).toBe(0);
  });
});
