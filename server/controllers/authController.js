const AuthService = require('../services/authService');
const { handle } = require('../core/http/handlers');
const { turnstileConfig } = require('../middleware/turnstile');
const { revokeSessions } = require('../middleware/auth');

const { getSessionCookieOptions } = require('../constants/session');

const AuthController = {
  /**
   * Public: lets the login page know whether to render the Turnstile widget,
   * and with which site key, without baking the key into the client build.
   */
  captchaConfig: (_req, res) => {
    const { enabled, siteKey } = turnstileConfig();
    res.json({ enabled, siteKey: enabled ? siteKey : null });
  },

  login: handle(async (req, res) => {
    const { claims, token, scope } = await AuthService.login(req.body, req.ip);
    res.cookie('token', token, getSessionCookieOptions());
    res.json({ user: { ...claims, ...scope }, message: `Welcome back, ${claims.first_name}!` });
  }),

  logout: handle(async (req, res) => {
    // Bump token_version so any captured copy of the token is immediately dead,
    // even if the httpOnly cookie somehow persists or was copied elsewhere.
    if (req.user?.id) {
      await revokeSessions(req.user.id).catch(() => {});
    }
    res.clearCookie('token');
    res.json({ message: 'Logged out successfully.' });
  }),

  me: (req, res) => res.json({ user: req.user }),

  register: handle(async (req, res) => {
    await AuthService.register(req.body);
    res.status(201).json({
      message: 'Account created! Please check your email to verify your address before logging in.',
    });
  }),

  verifyEmail: handle(async (req, res) => {
    await AuthService.verifyEmail(req.query.token);
    res.json({ message: 'Email verified! Your account is now active. You may log in.' });
  }),

  resendVerification: handle(async (req, res) => {
    await AuthService.resendVerification(req.body.email);
    res.json({ message: 'If that email has a pending account, a new verification link will be sent shortly.' });
  }),

  departments: handle(async (_req, res) => {
    res.json(await AuthService.listDepartments());
  }),

  /** Always 200 — the answer must not disclose whether an email is registered. */
  forgotPassword: handle(async (req, res) => {
    await AuthService.requestPasswordReset(req.body.email);
    res.json({ message: 'If that email is registered, you will receive a reset link shortly.' });
  }),

  resetPassword: handle(async (req, res) => {
    await AuthService.resetPassword(req.body);
    res.json({ message: 'Password updated successfully. You may now log in.' });
  }),
};

module.exports = AuthController;
