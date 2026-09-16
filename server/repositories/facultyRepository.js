const { BaseRepository } = require('../data/BaseRepository');

/** The faculty directory and everything a researcher's profile page shows. */
class FacultyRepository extends BaseRepository {
  constructor() {
    super('faculty');
  }

  count(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total FROM faculty f
       JOIN departments d ON f.department_id = d.id
       LEFT JOIN users u ON u.id = f.user_id ${where}`,
      params
    );
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT f.id, f.first_name, f.last_name, f.employee_id, f.academic_rank,
              f.specialization, f.photo, f.created_at,
              d.name AS department, d.college, u.email, f.program_id,
              (SELECT pg.name FROM programs pg WHERE pg.id = f.program_id) AS program,
              COALESCE(f.campus, d.campus) AS campus,
              -- Account standing: active only when the linked user row is
              -- enabled and not soft-deleted (no user row ⇒ NULL ⇒ inactive)
              (u.is_active = 1 AND u.deleted_at IS NULL) AS is_active,
              (SELECT COUNT(*) FROM research_proposals rp
               WHERE rp.instructor_id = f.id AND rp.deleted_at IS NULL) AS proposals_count,
              (SELECT COUNT(*) FROM research_proposals rp
               WHERE rp.instructor_id = f.id AND rp.status='completed'
               AND rp.deleted_at IS NULL) AS completed_count
       FROM faculty f
       JOIN departments d ON f.department_id = d.id
       LEFT JOIN users u ON u.id = f.user_id
       ${where}
       ORDER BY f.last_name, f.first_name
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findDepartments() {
    return this.rows('SELECT id, name, college, campus FROM departments ORDER BY name');
  }

  departmentExists(id) {
    return this.row('SELECT id FROM departments WHERE id = ?', [id]);
  }

  findProfile(facultyId) {
    return this.row(
      `SELECT f.*, d.name AS department, d.college, u.email,
              (SELECT pg.name FROM programs pg WHERE pg.id = f.program_id) AS program,
              -- Schools this member heads (migration 071), read back out of
              -- schools.head_faculty_id rather than stored on the faculty row.
              (SELECT GROUP_CONCAT(s.name ORDER BY s.sort_order, s.name SEPARATOR ', ')
                 FROM schools s WHERE s.head_faculty_id = f.id) AS head_of_schools,
              -- f.campus is the faculty member's own choice; fall back to the
              -- department's campus for anyone who has not set one yet.
              COALESCE(f.campus, d.campus) AS campus
       FROM faculty f
       JOIN departments d ON f.department_id = d.id
       LEFT JOIN users u ON u.id = f.user_id
       WHERE f.id = ?`,
      [facultyId]
    );
  }

  findById(facultyId) {
    return this.row('SELECT id, department_id FROM faculty WHERE id = ?', [facultyId]);
  }

  /**
   * The researcher's submissions, each carrying the in-house review activity
   * published for its own (year, quarter, submission_type) window. The join is
   * what lets the profile answer "when is this being presented?" — the schedule
   * lives on the call calendar, never on the submission itself.
   */
  findProposals(facultyId) {
    return this.rows(
      `SELECT rp.id, rp.title, rp.submission_type, rp.status, rp.stage,
              rp.progress_percent, rp.cycle_year, rp.quarter, rp.created_at,
              DATE_FORMAT(cs.activity_start, '%Y-%m-%d') AS review_start,
              DATE_FORMAT(cs.activity_end,   '%Y-%m-%d') AS review_end,
              DATE_FORMAT(cs.deadline_date,  '%Y-%m-%d') AS review_deadline,
              cs.host AS review_host
       FROM research_proposals rp
       LEFT JOIN call_schedules cs
              ON cs.cycle_year      = rp.cycle_year
             AND cs.quarter         = rp.quarter
             AND cs.submission_type = rp.submission_type
             AND cs.is_published    = 1
       WHERE rp.instructor_id = ? AND rp.deleted_at IS NULL
       ORDER BY rp.created_at DESC`,
      [facultyId]
    );
  }

  findPublications(facultyId) {
    return this.rows(
      `SELECT id, title, publication_type, journal_name, volume_no, issue_no,
              publisher, isbn, index_type, status, publication_status, publication_year, url, created_at
       FROM publications
       WHERE instructor_id = ? AND deleted_at IS NULL
       ORDER BY publication_year DESC, created_at DESC`,
      [facultyId]
    );
  }

  findCompletePapers(facultyId) {
    return this.rows(
      `SELECT rp.id, rp.title, rp.status, rp.cycle_year, rp.quarter,
              (SELECT GROUP_CONCAT(sa.name ORDER BY sa.sort_order SEPARATOR ', ')
                 FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'co') AS co_authors
       FROM research_proposals rp
       WHERE rp.instructor_id = ? AND rp.deleted_at IS NULL AND rp.submission_type = 'complete_paper'
       ORDER BY rp.cycle_year DESC, rp.quarter DESC, rp.created_at DESC`,
      [facultyId]
    );
  }

  /**
   * External dissemination: papers this researcher presented at conferences
   * outside the institution. In-house review presentations are not here —
   * those come off the call schedule joined onto the proposals above.
   */
  findConferences(facultyId) {
    return this.rows(
      `SELECT d.id, d.title, d.venue_or_outlet, d.event_date, d.url, d.description, d.conference_status,
              d.proposal_id, d.publication_id, rp.title AS proposal_title
       FROM dissemination_records d
       LEFT JOIN research_proposals rp ON rp.id = d.proposal_id
       WHERE d.instructor_id = ? AND d.type = 'conference_presentation' AND d.deleted_at IS NULL
       ORDER BY d.event_date DESC, d.created_at DESC`,
      [facultyId]
    );
  }

  async createAccount({ email, passwordHash }, conn) {
    const result = await this.run(
      "INSERT INTO users(email,password,role,is_active,created_at,updated_at) VALUES(?,?,'faculty',1,NOW(),NOW())",
      [email, passwordHash],
      conn
    );
    return result.insertId;
  }

  async createProfile(values, conn) {
    const result = await this.run(
      `INSERT INTO faculty(user_id,department_id,employee_id,first_name,middle_name,last_name,
       academic_rank,specialization,highest_degree,phone,bio,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
      [
        values.userId, values.departmentId, values.employeeId, values.firstName,
        values.middleName, values.lastName, values.academicRank, values.specialization,
        values.highestDegree, values.phone, values.bio,
      ],
      conn
    );
    return result.insertId;
  }

  findUserByEmail(email) {
    return this.row('SELECT id FROM users WHERE email = ?', [email]);
  }

  patch(facultyId, { clause, params }) {
    return this.run(`UPDATE faculty SET ${clause} WHERE id = ?`, [...params, facultyId]);
  }
}

module.exports = new FacultyRepository();
