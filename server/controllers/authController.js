const AuthService = require('../services/authService');
const { handle } = require('../core/http/handlers');
const { turnstileConfig } = require('../middleware/turnstile');

/** Session cookie settings, shared by every path that issues a token. */
const SESSION_COOKIE = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge:   7 * 24 * 60 * 60 * 1000,
};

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
    const { claims, token } = await AuthService.login(req.body, req.ip);
    res.cookie('token', token, SESSION_COOKIE);
    res.json({ user: claims, message: `Welcome back, ${claims.first_name}!` });
  }),

  logout: (_req, res) => {
    res.clearCookie('token');
    res.json({ message: 'Logged out successfully.' });
  },

  me: (req, res) => res.json({ user: req.user }),

  register: handle(async (req, res) => {
    await AuthService.register(req.body);
    res.status(201).json({ message: 'Account created! Please log in.' });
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
