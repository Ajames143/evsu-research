const db = require('../config/db');

/**
 * Shared data-access plumbing.
 *
 * Repositories own every SQL statement in the system. Nothing above this layer
 * imports the pool, so the database can be reasoned about — and swapped — in
 * one place.
 *
 * Each method takes an optional `conn`: pass the transaction connection to
 * enlist the call in a caller's transaction, or omit it to use the pool.
 * Omitting `params` issues a parameterless query.
 */
class BaseRepository {
  /** @param {string} table — the table this repository owns */
  constructor(table) {
    this.table = table;
  }

  /** The executor to run against: a transaction connection, or the pool. */
  static exec(conn) {
    return conn || db;
  }

  /** Run a query, returning all rows. */
  static async rows(sql, params, conn) {
    const executor = BaseRepository.exec(conn);
    const [rows] = params === undefined ? await executor.query(sql) : await executor.query(sql, params);
    return rows;
  }

  /** Run a query, returning the first row or undefined. */
  static async row(sql, params, conn) {
    const rows = await BaseRepository.rows(sql, params, conn);
    return rows[0];
  }

  /** Run a query, returning the first column of the first row. */
  static async value(sql, params, conn) {
    const row = await BaseRepository.row(sql, params, conn);
    return row ? Object.values(row)[0] : undefined;
  }

  /** Run an INSERT/UPDATE/DELETE, returning the driver's ResultSetHeader. */
  static async run(sql, params, conn) {
    const executor = BaseRepository.exec(conn);
    const [result] = params === undefined ? await executor.query(sql) : await executor.query(sql, params);
    return result;
  }

  // Instance conveniences — identical, but read as methods of one table.
  rows(sql, params, conn)  { return BaseRepository.rows(sql, params, conn); }
  row(sql, params, conn)   { return BaseRepository.row(sql, params, conn); }
  value(sql, params, conn) { return BaseRepository.value(sql, params, conn); }
  run(sql, params, conn)   { return BaseRepository.run(sql, params, conn); }

  /** Fetch one row of this table by primary key. */
  findById(id, columns = '*', conn) {
    return this.row(`SELECT ${columns} FROM ${this.table} WHERE id = ?`, [id], conn);
  }
}

module.exports = { BaseRepository };
