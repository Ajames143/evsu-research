const db = require('../config/db');

/**
 * Runs `work` inside a single transaction and guarantees the connection is
 * returned to the pool.
 *
 * The hand-rolled version of this (getConnection / beginTransaction / commit /
 * rollback / release) appeared in a dozen route handlers, and several of them
 * leaked the connection when the rollback itself threw. One helper removes
 * both the repetition and that failure mode.
 *
 *   const id = await withTransaction(async (conn) => { ... });
 */
async function withTransaction(work) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch { /* connection already gone */ }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { withTransaction };
