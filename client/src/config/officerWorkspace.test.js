import { describe, expect, it } from 'vitest';
import { OFFICER_HOME, OFFICER_NAV, isOfficerPath } from './officerWorkspace.js';

describe('M&E Officer workspace', () => {
  it('lets the officer open every page in their menu', () => {
    const paths = OFFICER_NAV.flatMap(([, links]) => links.map(([, path]) => path));
    expect(paths).toContain(OFFICER_HOME);
    for (const path of paths) expect(isOfficerPath(path)).toBe(true);
  });

  it.each([
    ['/monitoring/projects/12', true],
    ['/faculty/3', true],
    ['/verification/publication/7', true],
    ['/dashboard', false],
    ['/research/12', false],
    ['/users', false],
    ['/monitoring/projects/0', false],
    ['/faculty/abc', false],
  ])('%s allowed: %s', (path, allowed) => {
    expect(isOfficerPath(path)).toBe(allowed);
  });
});
