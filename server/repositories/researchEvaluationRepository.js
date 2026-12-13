const { BaseRepository } = require('../data/BaseRepository');

function findHistory(proposalId) {
  return BaseRepository.rows(
    `SELECT e.id, e.result, e.findings, e.evaluated_at, u.email AS evaluator
       FROM research_evaluations e
       JOIN users u ON u.id = e.evaluator_id
      WHERE e.proposal_id = ?
      ORDER BY e.id DESC`,
    [proposalId],
  );
}

async function addEvaluation(proposalId, userId, result, findings, conn) {
  const row = await BaseRepository.run(
    'INSERT INTO research_evaluations (proposal_id, evaluator_id, result, findings) VALUES (?, ?, ?, ?)',
    [proposalId, userId, result, findings],
    conn,
  );
  return row.insertId;
}

function recentEvaluations() {
  return BaseRepository.rows(
    `SELECT e.id, e.proposal_id, p.title, e.result, e.evaluated_at
       FROM research_evaluations e JOIN research_proposals p ON p.id = e.proposal_id
      WHERE p.deleted_at IS NULL ORDER BY e.id DESC LIMIT 5`
  );
}

module.exports = { findHistory, addEvaluation, recentEvaluations };
