const panelMembers = require('../repositories/panelMemberRepository');
const { withTransaction } = require('../data/transaction');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { TRACKS, TRACK_LABELS } = require('../constants/panelTracks');

/**
 * Panel membership — the roster behind reviewer assignment.
 *
 * A membership is one (reviewer, cluster, track) triple. The reviewer pool
 * itself is unchanged: this only records what each member of that pool is
 * cleared to sit on, so assignment can confirm a reviewer against the
 * submission's cluster and track instead of taking the chair's word for it.
 */
const PanelMemberService = {
  /** The cluster catalogue, the tracks, and every reviewer's memberships. */
  async roster() {
    const [clusters, rows] = await Promise.all([
      panelMembers.findClusterOptions(),
      panelMembers.findAll(),
    ]);

    const byUser = {};
    for (const r of rows) {
      (byUser[r.user_id] ||= []).push({
        cluster_option_id: r.cluster_option_id,
        cluster: r.cluster,
        track: r.track,
      });
    }

    return {
      clusters,
      tracks: TRACKS.map(value => ({ value, label: TRACK_LABELS[value] })),
      memberships: byUser,
    };
  },

  /**
   * Replace one reviewer's memberships wholesale.
   *
   * The admin screen edits a cluster x track grid and sends back the whole
   * grid, so a replace is both simpler and more honest than diffing: whatever
   * arrives is what that reviewer is cleared for afterwards.
   */
  async replaceForUser(userId, body) {
    const entries = Array.isArray(body?.memberships) ? body.memberships : null;
    if (!entries) throw new BadRequestError('memberships must be an array.');

    if (!(await panelMembers.userExists(userId))) throw new NotFoundError('User not found.');

    // Validated up front, so a bad row never leaves a half-written roster.
    const clean = [];
    const seen = new Set();
    for (const entry of entries) {
      const clusterOptionId = Number(entry?.cluster_option_id);
      if (!Number.isInteger(clusterOptionId)) {
        throw new BadRequestError('Each membership needs a cluster.');
      }
      if (!TRACKS.includes(entry?.track)) {
        throw new BadRequestError(`"${entry?.track}" is not a review track.`);
      }
      if (!(await panelMembers.clusterOptionExists(clusterOptionId))) {
        throw new BadRequestError('That cluster is not in the form-option catalogue.');
      }

      const key = `${clusterOptionId}::${entry.track}`;
      if (seen.has(key)) continue;
      seen.add(key);
      clean.push({ clusterOptionId, track: entry.track });
    }

    await withTransaction(async (conn) => {
      await panelMembers.removeForUser(userId, conn);
      for (const c of clean) {
        await panelMembers.add({ userId, clusterOptionId: c.clusterOptionId, track: c.track }, conn);
      }
    });

    return clean.map(c => ({ cluster_option_id: c.clusterOptionId, track: c.track }));
  },
};

module.exports = PanelMemberService;
