/**
 * Organisational units an admin maintains from System Configuration:
 * campuses and schools (migration 069), and programs (migration 082).
 *
 * Both are flat, soft-retired reference lists with the same shape, so one
 * repository/service pair serves both. This map is the only place that knows
 * which table and which columns each kind has — the layers above take a
 * `kind` string and nothing else.
 */
const KINDS = {
  campus: {
    table: 'campuses',
    label: 'Campus',
    // Editable columns beyond the shared name/code/is_active/sort_order.
    extra: ['address'],
    maxName: 100,
    // Live profile columns holding this unit's name as a display string.
    // Renaming the unit rewrites these so nobody's profile silently points
    // at a campus that no longer exists under that name.
    renameTargets: [
      { table: 'faculty',     column: 'campus' },
      { table: 'departments', column: 'campus' },
    ],
    // Rows that still reference the unit, checked before a hard delete.
    // Submitted proposals count: deleting a campus a proposal was filed
    // under would leave that record naming a campus the system no longer
    // knows, which is exactly what the soft-retire is for.
    usageCounts: [
      { table: 'faculty',            column: 'campus',           label: 'faculty profile' },
      { table: 'departments',        column: 'campus',           label: 'department' },
      { table: 'research_proposals', column: 'presenter_campus', label: 'submitted proposal' },
    ],
  },
  school: {
    table: 'schools',
    label: 'School',
    // head_faculty_id (migration 071) is the faculty member designated head
    // of the school; the designation is read back out of this column rather
    // than duplicated on the faculty row.
    extra: ['campus_id', 'head_faculty_id'],
    maxName: 150,
    renameTargets: [],
    // This list feeds the "College of Presenter" picker on the submission
    // forms (research_proposals.presenter_college) and the host institutions
    // on a call schedule. NOT departments.college, which is a separate
    // "College of …" taxonomy the schools list has never fed.
    usageCounts: [
      { table: 'research_proposals', column: 'presenter_college', label: 'submitted proposal' },
    ],
  },
  program: {
    table: 'programs',
    label: 'Program',
    // A program sits under one department; faculty.program_id points at it by
    // id, so a rename needs no rewrite and usage is counted by id.
    extra: ['department_id'],
    maxName: 150,
    renameTargets: [],
    usageCounts: [
      { table: 'faculty', column: 'program_id', label: 'faculty profile', byId: true },
    ],
  },
};

const MAX_CODE = 20;

/** The kind config, or undefined for an unknown kind. */
const kindOf = (kind) => KINDS[kind];

module.exports = { KINDS, MAX_CODE, kindOf };
