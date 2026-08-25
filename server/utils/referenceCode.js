/**
 * Reference codes for submissions — the citable identity of a Proposal or
 * Complete Paper, as introduced by migrations/050_submission_reference_code.sql.
 *
 *   PROP-2026-Q1-0042   proposal,       2026 cycle, Q1, 42nd of that cycle
 *   CP-2026-Q3-0007     complete paper, 2026 cycle, Q3, 7th of that cycle
 *
 * A code is minted once, at the submit gate, and never changes afterwards —
 * re-deriving it on edit would break every citation already made of it. Drafts
 * carry NULL, because their cycle_year/quarter can still change.
 */

const TYPE_PREFIX = { proposal: 'PROP', complete_paper: 'CP' };

/** The stable `PROP-2026-Q1-` half of a code, without the sequence. */
function codePrefix(submissionType, cycleYear, quarter) {
  const type = TYPE_PREFIX[submissionType];
  if (!type || !cycleYear || !quarter) return null;
  return `${type}-${cycleYear}-Q${quarter}-`;
}

/**
 * Assigns a reference code to a submission that does not have one yet.
 *
 * Must run inside the caller's transaction: the `FOR UPDATE` below range-locks
 * the cycle's slice of the unique index, so two submissions handed in at the
 * same moment cannot both read the same MAX and mint the same number. Outside a
 * transaction that lock is released immediately and the guarantee is lost.
 *
 * A no-op (returns null) when the row already has a code, or when the cycle
 * isn't known yet — an unnumbered draft is a valid state, not an error.
 *
 * @param {import('mysql2/promise').PoolConnection} conn - the open transaction
 * @param {number} proposalId
 * @returns {Promise<string|null>} the code assigned, or null if none was
 */
async function ensureReferenceCode(conn, proposalId) {
  const [[row]] = await conn.query(
    `SELECT reference_code, submission_type, cycle_year, quarter
       FROM research_proposals WHERE id = ?`,
    [proposalId]
  );
  if (!row || row.reference_code) return null;

  const prefix = codePrefix(row.submission_type, row.cycle_year, row.quarter);
  if (!prefix) return null;

  // SUBSTRING_INDEX takes the segment after the final '-', which is the
  // sequence; the prefix is fixed-shape so no other '-' can follow it.
  const [[{ maxSeq }]] = await conn.query(
    `SELECT MAX(CAST(SUBSTRING_INDEX(reference_code, '-', -1) AS UNSIGNED)) AS maxSeq
       FROM research_proposals
      WHERE reference_code LIKE CONCAT(?, '%')
      FOR UPDATE`,
    [prefix]
  );

  const code = `${prefix}${String((maxSeq || 0) + 1).padStart(4, '0')}`;
  await conn.query('UPDATE research_proposals SET reference_code = ? WHERE id = ?', [code, proposalId]);
  return code;
}

module.exports = { TYPE_PREFIX, codePrefix, ensureReferenceCode };
