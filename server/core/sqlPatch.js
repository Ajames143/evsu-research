/**
 * Builds the SET clause of a partial UPDATE.
 *
 * Nearly every PATCH endpoint hand-rolled the same loop: start an `updates`
 * array, push `col = ?` for each field the request actually carried, push the
 * matching param, then join. This does that once.
 *
 *   const patch = buildPatch({ category, allocated_amount, notes });
 *   await repo.run(`UPDATE t SET ${patch.clause} WHERE id = ?`, [...patch.params, id]);
 *
 * A field whose value is `undefined` is left untouched — that is the whole
 * point of a partial update, and it is why `null` (an explicit "clear this")
 * is passed through.
 */

/** Marks a value as literal SQL rather than a bound parameter. */
function raw(sql, ...params) {
  return { __raw: true, sql, params };
}

/**
 * @param {Record<string, any>} assignments — column → value, or raw()
 * @param {object} [options]
 * @param {boolean} [options.touchUpdatedAt] — prepend `updated_at = NOW()`
 */
function buildPatch(assignments, { touchUpdatedAt = true } = {}) {
  const sets   = touchUpdatedAt ? ['updated_at = NOW()'] : [];
  const params = [];

  for (const [column, value] of Object.entries(assignments)) {
    if (value === undefined) continue;
    if (value && value.__raw) {
      sets.push(value.sql);
      params.push(...value.params);
      continue;
    }
    sets.push(`${column} = ?`);
    params.push(value);
  }

  return { clause: sets.join(', '), params, isEmpty: params.length === 0 };
}

module.exports = { buildPatch, raw };
