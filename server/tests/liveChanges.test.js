const { EventEmitter } = require('events');

jest.mock('../services/notificationService', () => ({ emitDataChanged: jest.fn() }));
const notificationService = require('../services/notificationService');
const cache = require('../utils/cache');
const { liveChanges } = require('../middleware/liveChanges');

/** Run the middleware for one request and finish it with the given status. */
function run(method, statusCode) {
  const res = new EventEmitter();
  res.statusCode = statusCode;
  const next = jest.fn();
  liveChanges('verification')({ method }, res, next);
  res.emit('finish');
  return next;
}

beforeEach(() => jest.clearAllMocks());

describe('liveChanges middleware', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('signals the change after a successful %s', method => {
    const next = run(method, 200);
    expect(next).toHaveBeenCalled();
    expect(notificationService.emitDataChanged).toHaveBeenCalledWith('verification');
  });

  it('drops cached dashboard figures after a successful write only', () => {
    cache.set('dashboard:stats:1:2026', { stale: true }, 60);
    run('POST', 403);
    expect(cache.get('dashboard:stats:1:2026')).toEqual({ stale: true });
    run('POST', 201);
    expect(cache.get('dashboard:stats:1:2026')).toBeNull();
  });

  it('stays silent for reads and for failed writes', () => {
    run('GET', 200);
    run('POST', 403);
    run('PATCH', 409);
    expect(notificationService.emitDataChanged).not.toHaveBeenCalled();
  });
});
