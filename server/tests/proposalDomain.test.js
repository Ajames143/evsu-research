const { yesNo } = require('../domain/proposal');

describe('proposal value normalization', () => {
  it.each([
    ['Yes', 1],
    [true, 1],
    [1, 1],
    ['1', 1],
    ['No', 0],
    [false, 0],
    [0, 0],
    ['0', 0],
  ])('normalizes %p to %i', (input, expected) => {
    expect(yesNo(input)).toBe(expected);
  });
});
