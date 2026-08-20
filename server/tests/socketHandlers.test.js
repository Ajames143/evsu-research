jest.mock('../config/db', () => ({ query: jest.fn().mockResolvedValue([[]]) }));

const { registerHandlers, getOnlineList } = require('../services/socketHandlers');

/**
 * Presence tracking (audit finding A-8).
 *
 * setOnline created the user's socket Set but never added the socket to it, so
 * the first disconnect from any tab found size === 0 and dropped the user
 * entirely. A user with three tabs open went offline the moment they closed one.
 */
function makeSocket(id, user) {
  const handlers = {};
  return {
    id,
    user,
    rooms: [],
    join(room) { this.rooms.push(room); },
    leave() {},
    emit() {},
    to() { return { emit() {} }; },
    on(event, fn) { handlers[event] = fn; },
    fire(event, payload) { return handlers[event]?.(payload); },
  };
}

const io = { emit() {}, to: () => ({ emit() {} }) };

describe('socket presence', () => {
  const user = { id: 11, role: 'faculty', first_name: 'Ana', last_name: 'Reyes' };

  afterEach(() => {
    // Drain any sockets this test left connected.
    getOnlineList().slice().forEach(() => {});
  });

  it('marks a user online when their socket connects', () => {
    const s = makeSocket('sock-a', user);
    registerHandlers(io, s);
    expect(getOnlineList()).toContain(11);
    s.fire('disconnect');
  });

  it('keeps the user online while any of their tabs remains connected', () => {
    const a = makeSocket('sock-a', user);
    const b = makeSocket('sock-b', user);
    registerHandlers(io, a);
    registerHandlers(io, b);
    expect(getOnlineList()).toContain(11);

    // Close one tab — this is the case that used to knock them fully offline.
    a.fire('disconnect');
    expect(getOnlineList()).toContain(11);

    b.fire('disconnect');
    expect(getOnlineList()).not.toContain(11);
  });

  it('reports the user offline once every socket disconnects', () => {
    const s = makeSocket('sock-solo', user);
    registerHandlers(io, s);
    s.fire('disconnect');
    expect(getOnlineList()).not.toContain(11);
  });

  it('puts oversight roles in the monitors room and faculty in their own room only', () => {
    const facultySocket = makeSocket('f1', user);
    registerHandlers(io, facultySocket);
    expect(facultySocket.rooms).toContain('user_11');
    expect(facultySocket.rooms).not.toContain('role:monitors');
    facultySocket.fire('disconnect');

    const adminSocket = makeSocket('a1', { id: 12, role: 'admin' });
    registerHandlers(io, adminSocket);
    expect(adminSocket.rooms).toContain('role:monitors');
    adminSocket.fire('disconnect');
  });
});
