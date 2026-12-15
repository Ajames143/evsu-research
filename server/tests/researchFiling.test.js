const { canFileResearch } = require('../domain/researchFiling');

describe('canFileResearch', () => {
  it('lets any faculty member file', () => {
    expect(canFileResearch({ role: 'faculty', instructor_id: 50 })).toBe(true);
    // The service still refuses a faculty account with no profile ("Instructor profile required.").
    expect(canFileResearch({ role: 'faculty', instructor_id: null })).toBe(true);
  });

  it.each(['admin', 'coordinator'])('lets a %s file only with a faculty profile', (role) => {
    expect(canFileResearch({ role, instructor_id: 54 })).toBe(true);
    expect(canFileResearch({ role, instructor_id: null })).toBe(false);
    expect(canFileResearch({ role })).toBe(false);
  });

  it.each(['staff', 'director', 'monitoring_viewer', 'external_reviewer', 'ethics_reviewer'])(
    'refuses %s, profile or not', (role) => {
      expect(canFileResearch({ role, instructor_id: 54 })).toBe(false);
    });

  it('refuses no user', () => {
    expect(canFileResearch(null)).toBe(false);
    expect(canFileResearch(undefined)).toBe(false);
  });
});
