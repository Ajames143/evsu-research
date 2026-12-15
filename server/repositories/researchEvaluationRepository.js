const { BaseRepository } = require('../data/BaseRepository');
const { FOLLOW_UP_STATE_SQL } = require('../domain/evaluationFollowUp');

/** A user's display name: their profile name, else their email. */
const personName = (userAlias, n) => `COALESCE(
        NULLIF(TRIM(CONCAT_WS(' ',
          COALESCE(f${n}.first_name, mop${n}.first_name),
          COALESCE(f${n}.last_name, mop${n}.last_name))), ''),
        ${userAlias}.email)`;
const personJoins = (userAlias, n) => `
       LEFT JOIN faculty f${n} ON f${n}.user_id = ${userAlias}.id
       LEFT JOIN monitoring_officer_profiles mop${n} ON mop${n}.user_id = ${userAlias}.id`;

function findHistory(proposalId) {
  return BaseRepository.rows(
    `SELECT e.id, e.evaluator_id, e.result, e.findings, e.evaluated_at, e.edited_at, e.follow_up_due,
            e.faculty_response, e.responded_at, e.resolution_note, e.resolved_at,
            ${personName('u', 1)} AS evaluator,
            ${personName('ru', 2)} AS responder,
            ${personName('su', 3)} AS resolver
       FROM research_evaluations e
       JOIN users u ON u.id = e.evaluator_id ${personJoins('u', 1)}
       LEFT JOIN users ru ON ru.id = e.responded_by ${personJoins('ru', 2)}
       LEFT JOIN users su ON su.id = e.resolved_by ${personJoins('su', 3)}
      WHERE e.proposal_id = ?
      ORDER BY e.id DESC`,
    [proposalId],
  );
}

async function addEvaluation(proposalId, userId, result, findings, followUpDue, conn) {
  const row = await BaseRepository.run(
    `INSERT INTO research_evaluations (proposal_id, evaluator_id, result, findings, follow_up_due)
     VALUES (?, ?, ?, ?, ?)`,
    [proposalId, userId, result, findings, followUpDue],
    conn,
  );
  return row.insertId;
}

/** The project's latest evaluation, locked for the rest of the transaction. */
function findLatestForUpdate(proposalId, conn) {
  return BaseRepository.row(
    `SELECT id, proposal_id, evaluator_id, result, follow_up_due, responded_at, resolved_at
       FROM research_evaluations WHERE proposal_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [proposalId],
    conn,
  );
}

/** One evaluation of the project, locked for the rest of the transaction. */
function findForUpdate(proposalId, evaluationId, conn) {
  return BaseRepository.row(
    `SELECT id, proposal_id, evaluator_id, result, findings, follow_up_due, evaluated_at, responded_at, resolved_at
       FROM research_evaluations WHERE id = ? AND proposal_id = ? FOR UPDATE`,
    [evaluationId, proposalId],
    conn,
  );
}

/** A correction. Refused (zero rows) once the researcher answered or it was resolved. */
function updateEvaluation(evaluationId, result, findings, followUpDue, conn) {
  return BaseRepository.run(
    `UPDATE research_evaluations
        SET result = ?, findings = ?, follow_up_due = ?, edited_at = NOW()
      WHERE id = ? AND responded_at IS NULL AND resolved_at IS NULL`,
    [result, findings, followUpDue, evaluationId],
    conn,
  );
}

/** A researcher may revise their answer until the officer resolves it. */
function saveResponse(evaluationId, userId, response, conn) {
  return BaseRepository.run(
    `UPDATE research_evaluations
        SET faculty_response = ?, responded_at = NOW(), responded_by = ?
      WHERE id = ? AND resolved_at IS NULL`,
    [response, userId, evaluationId],
    conn,
  );
}

function resolve(evaluationId, userId, note, conn) {
  return BaseRepository.run(
    `UPDATE research_evaluations
        SET resolution_note = ?, resolved_at = NOW(), resolved_by = ?
      WHERE id = ? AND resolved_at IS NULL`,
    [note, userId, evaluationId],
    conn,
  );
}

function recentEvaluations() {
  return BaseRepository.rows(
    `SELECT e.id, e.proposal_id, p.title, e.result, e.evaluated_at
       FROM research_evaluations e JOIN research_proposals p ON p.id = e.proposal_id
      WHERE p.deleted_at IS NULL ORDER BY e.id DESC LIMIT 5`
  );
}

/**
 * Projects whose latest evaluation still needs something, for the officer
 * dashboard. Responded first (the officer can act now), then overdue, then by
 * due date.
 */
function openFollowUps(limit = 5) {
  return BaseRepository.rows(
    `SELECT * FROM (
       SELECT rp.id, rp.title, ${FOLLOW_UP_STATE_SQL} AS follow_up_state,
              (SELECT e.follow_up_due FROM research_evaluations e
                WHERE e.proposal_id = rp.id ORDER BY e.id DESC LIMIT 1) AS follow_up_due
         FROM research_proposals rp
        WHERE rp.deleted_at IS NULL
     ) t
     WHERE t.follow_up_state IN ('open', 'overdue', 'responded')
     ORDER BY FIELD(t.follow_up_state, 'responded', 'overdue', 'open'), t.follow_up_due IS NULL, t.follow_up_due
     LIMIT ?`,
    [limit],
  );
}

/** How many projects sit in each follow-up state, and in each latest finding. */
function followUpCounts() {
  return BaseRepository.row(
    `SELECT SUM(state = 'open') AS open, SUM(state = 'overdue') AS overdue,
            SUM(state = 'responded') AS responded, SUM(state = 'resolved') AS resolved,
            SUM(finding = 'compliant') AS compliant,
            SUM(finding = 'needs_follow_up') AS needs_follow_up,
            SUM(finding = 'non_compliant') AS non_compliant
       FROM (
         SELECT ${FOLLOW_UP_STATE_SQL} AS state,
                (SELECT e.result FROM research_evaluations e
                  WHERE e.proposal_id = rp.id ORDER BY e.id DESC LIMIT 1) AS finding
           FROM research_proposals rp
          WHERE rp.deleted_at IS NULL
       ) t`
  );
}

module.exports = {
  findHistory, addEvaluation, findLatestForUpdate, findForUpdate, updateEvaluation, saveResponse, resolve,
  recentEvaluations, openFollowUps, followUpCounts,
};
