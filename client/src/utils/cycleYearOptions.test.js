import { expect, it } from 'vitest';
import { cycleYearOptions } from './constants.js';

it('offers next year back to 2020, newest first, keeping an older saved year', () => {
  const next = new Date().getFullYear() + 1;
  const years = cycleYearOptions();
  expect(years[0]).toBe(next);
  expect(years.at(-1)).toBe(2020);
  expect(cycleYearOptions('2005')[0]).toBe(2005);
  expect(cycleYearOptions(2023)).toEqual(years);
});
