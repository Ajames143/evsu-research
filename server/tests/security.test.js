const { validatePassword } = require('../utils/password');
const { redact } = require('../middleware/auditLog');

jest.mock('../config/db', () => ({ query: jest.fn() }));
jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

/**
 * Password policy (audit finding A-19).
 *
 * Registration and reset required complexity; self-service change, admin user
 * creation and faculty creation required only length >= 8, so an admin-created
 * account could be weaker than a self-registered one.
 */
describe('validatePassword', () => {
  it('accepts a password meeting every rule', () => {
    expect(validatePassword('Str0ngPass')).toBeNull();
  });

  it.each([
    ['Ab1',          /at least 8/i,   'too short'],
    ['alllower1',    /uppercase/i,    'no uppercase'],
    ['ALLUPPER1',    /lowercase/i,    'no lowercase'],
    ['NoDigitsHere', /number/i,       'no digit'],
  ])('rejects %s (%s)', (password, pattern) => {
    expect(validatePassword(password)).toMatch(pattern);
  });

  it('rejects non-string input rather than throwing', () => {
    expect(validatePassword(undefined)).toMatch(/at least 8/i);
    expect(validatePassword(null)).toMatch(/at least 8/i);
    expect(validatePassword(12345678)).toMatch(/at least 8/i);
  });
});

/**
 * Audit log redaction.
 *
 * auditLog falls back to req.body when a route sets no explicit values, so
 * auditing any route that accepts a credential would write it in clear text to
 * an append-only table.
 */
describe('audit log redaction', () => {
  it('redacts password fields at the top level', () => {
    const out = redact({ email: 'a@b.c', password: 'hunter2' });
    expect(out.email).toBe('a@b.c');
    expect(out.password).toBe('[redacted]');
  });

  it('redacts every password-shaped key name', () => {
    const out = redact({
      password: 'x', new_password: 'y', password_confirm: 'z',
      current_password: 'w', PASSWORD: 'v',
    });
    Object.values(out).forEach(v => expect(v).toBe('[redacted]'));
  });

  it('redacts tokens, secrets, cookies and authorization headers', () => {
    const out = redact({ token: 'a', secret: 'b', cookie: 'c', authorization: 'd' });
    Object.values(out).forEach(v => expect(v).toBe('[redacted]'));
  });

  it('redacts inside nested objects and arrays', () => {
    const out = redact({ nested: { password: 'x', ok: 1 }, list: [{ token: 't' }] });
    expect(out.nested.password).toBe('[redacted]');
    expect(out.nested.ok).toBe(1);
    expect(out.list[0].token).toBe('[redacted]');
  });

  it('leaves ordinary values untouched', () => {
    const out = redact({ title: 'A Study', budget: 5000, active: true, missing: null });
    expect(out).toEqual({ title: 'A Study', budget: 5000, active: true, missing: null });
  });
});

/**
 * Spreadsheet formula injection in the Excel export (audit finding A-12).
 * safeCell is module-private, so it is re-derived from source here rather than
 * exported purely for the test.
 */
describe('Excel export cell escaping', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'routes', 'reports.js'), 'utf8');
  const safeCell = new Function('return ' + src.match(/function safeCell\(value\) \{[\s\S]*?\n\}/)[0].replace('function safeCell', 'function'))();

  it.each(['=1+1', '+cmd|calc', '-2+3', '@SUM(A1)'])('neutralises a cell starting with %s', (value) => {
    expect(safeCell(value)).toBe(`'${value}`);
  });

  it('leaves ordinary titles alone, including internal hyphens', () => {
    expect(safeCell('A Study of A-B Interactions')).toBe('A Study of A-B Interactions');
    expect(safeCell('Normal title')).toBe('Normal title');
  });

  it('passes through non-strings unchanged', () => {
    expect(safeCell(42)).toBe(42);
    expect(safeCell(null)).toBeNull();
  });
});
