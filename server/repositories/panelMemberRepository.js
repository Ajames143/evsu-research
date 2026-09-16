const { BaseRepository } = require('../data/BaseRepository');

/** Which reviewers sit for which cluster, on which review track (075). */
class PanelMemberRepository extends BaseRepository {
  constructor() {
    super('panel_members');
  }

  /** Every membership row, with the cluster's label. */
  findAll(conn) {
    return this.rows(
      `SELECT pm.id, pm.user_id, pm.cluster_option_id, pm.track, fo.label AS cluster
         FROM panel_members pm
         JOIN form_options fo ON fo.id = pm.cluster_option_id
        ORDER BY pm.user_id, fo.label, pm.track`,
      undefined,
      conn
    );
  }

  /**
   * The cluster catalogue a membership may point at.
   *
   * Grouped by label because 054 duplicated the cluster list per form_type:
   * the same cluster has one row per form, and offering both would show the
   * admin the same cluster twice. MIN(id) picks one canonical row to store
   * against — matching is done on the label either way.
   */
  findClusterOptions(conn) {
    return this.rows(
      `SELECT MIN(id) AS id, label
         FROM form_options
        WHERE list_key = 'cluster' AND is_active = 1
        GROUP BY label
        ORDER BY MIN(sort_order), label`,
      undefined,
      conn
    );
  }

  /** Whether an id really is a cluster option, so a membership cannot point elsewhere. */
  clusterOptionExists(id, conn) {
    return this.value(
      "SELECT COUNT(*) FROM form_options WHERE id = ? AND list_key = 'cluster'",
      [id],
      conn
    );
  }

  /** Whether the account exists, checked before the FK would raise a 500. */
  userExists(userId, conn) {
    return this.value(
      'SELECT COUNT(*) FROM users WHERE id = ? AND deleted_at IS NULL',
      [userId],
      conn
    );
  }

  add({ userId, clusterOptionId, track }, conn) {
    return this.run(
      `INSERT IGNORE INTO panel_members (user_id, cluster_option_id, track)
       VALUES (?, ?, ?)`,
      [userId, clusterOptionId, track],
      conn
    );
  }

  removeForUser(userId, conn) {
    return this.run('DELETE FROM panel_members WHERE user_id = ?', [userId], conn);
  }
}

module.exports = new PanelMemberRepository();
