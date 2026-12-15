import { describe, it, expect } from 'vitest';
import { canFileResearch } from './researchFiling.js';

describe('canFileResearch', () => {
  it('lets faculty file', () => {
    expect(canFileResearch({ role: 'faculty', instructor_id: 50 })).toBe(true);
  });

  it.each(['admin', 'coordinator'])('lets a %s file only with a faculty profile', (role) => {
    expect(canFileResearch({ role, instructor_id: 54 })).toBe(true);
    expect(canFileResearch({ role, instructor_id: null })).toBe(false);
  });

  it.each(['staff', 'director', 'monitoring_viewer'])('refuses %s', (role) => {
    expect(canFileResearch({ role, instructor_id: 54 })).toBe(false);
  });

  it('refuses no user', () => {
    expect(canFileResearch(null)).toBe(false);
  });
});
