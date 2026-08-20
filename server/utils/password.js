/**
 * One password policy, applied everywhere.
 *
 * Registration and password reset required 8+ characters with an uppercase
 * letter, a lowercase letter and a digit. Self-service password change, admin
 * user creation and faculty creation required only length >= 8, so an
 * admin-created account could be weaker than one a user made themselves
 * (audit finding A-19).
 */

const MIN_LENGTH = 8;

/**
 * Validate a password against the policy.
 * @returns {string|null} an error message, or null when the password is acceptable.
 */
function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_LENGTH) {
    return `Password must be at least ${MIN_LENGTH} characters.`;
  }
  if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must contain at least one number.';
  return null;
}

/** express-validator chain matching the same rules, for routes already using it. */
function passwordValidator(body, field = 'password') {
  return body(field)
    .isLength({ min: MIN_LENGTH }).withMessage(`Password must be at least ${MIN_LENGTH} characters.`)
    .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter.')
    .matches(/[a-z]/).withMessage('Password must contain at least one lowercase letter.')
    .matches(/[0-9]/).withMessage('Password must contain at least one number.');
}

module.exports = { MIN_LENGTH, validatePassword, passwordValidator };
