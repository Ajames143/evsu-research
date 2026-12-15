import { beforeEach, describe, expect, it } from 'vitest';
import { pageLabel, previousPage, rememberPage } from './previousPage.js';

beforeEach(() => sessionStorage.clear());

describe('previousPage', () => {
  it('falls back to Research when nothing was remembered', () => {
    expect(previousPage('/research')).toEqual({ to: '/research', label: 'Research' });
  });

  it('returns to the list a record was opened from, filters included', () => {
    rememberPage('/reviews', '?view=submissions&filter=saved');
    rememberPage('/research/42');
    expect(previousPage()).toEqual({ to: '/reviews?view=submissions&filter=saved', label: 'Hearing & In-House' });
  });

  it('never remembers a form, so saving an edit does not make Back reopen it', () => {
    rememberPage('/research', '?type=complete_paper');
    rememberPage('/research/42/edit');
    rememberPage('/research/hub', '?view=add');
    rememberPage('/research/create');
    rememberPage('/research/43');
    expect(previousPage()).toEqual({ to: '/research?type=complete_paper', label: 'Complete Papers' });
  });

  it('names the Research tabs and the other lists', () => {
    expect(pageLabel('/research?type=proposal')).toBe('Proposals');
    expect(pageLabel('/research?type=ongoing&status=all')).toBe('Ongoing');
    expect(pageLabel('/research')).toBe('Research');
    expect(pageLabel('/dashboard')).toBe('Dashboard');
    expect(pageLabel('/monitoring')).toBe('Monitoring');
    expect(pageLabel('/notifications')).toBe('Notifications');
  });
});
