jest.mock('../middleware/auth', () => ({
  validateSessionPayload: jest.fn(),
  USER_CACHE_TTL_MS: 15_000,
}));

const jwt = require('jsonwebtoken');
const { validateSessionPayload } = require('../middleware/auth');
const socketAuth = require('../middleware/socketAuth');

const SECRET = 'socket-test-secret-with-sufficient-entropy';

function makeSocket(token, cookie) {
  let disconnectHandler;
  return {
    handshake: { auth: token ? { token } : {}, headers: cookie ? { cookie } : {} },
    disconnect: jest.fn(),
    once: jest.fn((event, fn) => {
      if (event === 'disconnect') disconnectHandler = fn;
    }),
    cleanup: () => disconnectHandler?.(),
  };
}

describe('socketAuth', () => {
  const priorSecret = process.env.JWT_SECRET;

  beforeAll(() => { process.env.JWT_SECRET = SECRET; });
  afterAll(() => {
    if (priorSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = priorSecret;
  });
  beforeEach(() => jest.clearAllMocks());

  it('rejects a connection without a token', async () => {
    const socket = makeSocket();
    const next = jest.fn();
    await socketAuth(socket, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(validateSessionPayload).not.toHaveBeenCalled();
  });

  it('rejects a signed token whose live database session is revoked', async () => {
    const token = jwt.sign({ id: 7, token_version: 2 }, SECRET);
    validateSessionPayload.mockResolvedValue({ ok: false });
    const socket = makeSocket(token);
    const next = jest.fn();
    await socketAuth(socket, next);
    expect(next.mock.calls[0][0].message).toBe('Invalid or expired session.');
  });

  it('uses the live role and scope rather than stale JWT claims', async () => {
    const token = jwt.sign({ id: 7, role: 'faculty', token_version: 2 }, SECRET);
    const liveUser = { id: 7, role: 'coordinator', college_id: 4, token_version: 2 };
    validateSessionPayload.mockResolvedValue({ ok: true, user: liveUser });
    const socket = makeSocket(token);
    const next = jest.fn();
    await socketAuth(socket, next);
    expect(socket.user).toEqual(liveUser);
    expect(next).toHaveBeenCalledWith();
    socket.cleanup();
  });

  it('accepts the httpOnly cookie fallback', async () => {
    const token = jwt.sign({ id: 8, token_version: 1 }, SECRET);
    validateSessionPayload.mockResolvedValue({ ok: true, user: { id: 8, role: 'faculty' } });
    const socket = makeSocket(null, `theme=dark; token=${encodeURIComponent(token)}`);
    const next = jest.fn();
    await socketAuth(socket, next);
    expect(socket.user.id).toBe(8);
    expect(next).toHaveBeenCalledWith();
    socket.cleanup();
  });
});
