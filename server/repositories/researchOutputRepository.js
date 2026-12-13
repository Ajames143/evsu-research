const { BaseRepository } = require('../data/BaseRepository');

class ResearchOutputRepository extends BaseRepository {
  async list(sources, sourceParams, filters, filterParams, track, { perPage, offset }) {
    const base = `WITH outputs AS (${sources.join(' UNION ALL ')})
      SELECT o.*, CONCAT_WS(' ', f.first_name, f.last_name) AS author
        FROM outputs o LEFT JOIN faculty f ON f.id = o.instructor_id
       WHERE ${filters.join(' AND ')}`;
    const params = [...sourceParams, ...filterParams];
    const groups = await this.rows(`SELECT track, COUNT(*) AS total FROM (${base}) matches GROUP BY track`, params);
    const counts = Object.fromEntries(groups.map(row => [row.track, Number(row.total)]));
    const data = track && counts[track] ? await this.rows(
      `SELECT * FROM (${base}) matches WHERE track = ? ORDER BY output_date DESC, id DESC, record_type LIMIT ? OFFSET ?`,
      [...params, track, perPage, offset],
    ) : [];
    return { counts, data };
  }
}

module.exports = new ResearchOutputRepository();
