const { safeExternalUrl } = require('../utils/url');

describe('safeExternalUrl', () => {
  it('normalizes http and https URLs', () => {
    expect(safeExternalUrl(' https://example.com/path?q=1 ')).toBe('https://example.com/path?q=1');
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com/');
  });

  it('preserves omitted values and maps blank values to null', () => {
    expect(safeExternalUrl(undefined)).toBeUndefined();
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl('   ')).toBeNull();
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '/relative/path',
    'not a url',
  ])('rejects unsafe or invalid input: %s', (value) => {
    expect(() => safeExternalUrl(value)).toThrow();
  });

  it('enforces the configured storage limit', () => {
    expect(() => safeExternalUrl('https://example.com/long', 'Profile URL', { maxLength: 10 }))
      .toThrow('Profile URL must be 10 characters or less.');
  });
});
