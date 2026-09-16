const { BaseRepository } = require('../data/BaseRepository');
const { CERTIFICATE_TYPE_KEYS, CERTIFICATE_TYPES, SOURCE_COLUMNS } = require('../domain/certificate');

/*
 * A certificate points at exactly one record — a publication, a research
 * project, a technology transfer case or a creative work — so each source is a
 * LEFT JOIN and only the one the certificate uses comes back non-null.
 */
const CERTIFICATE_FROM = `
  FROM research_certificates rc
  LEFT JOIN publications p ON rc.publication_id = p.id
  LEFT JOIN research_proposals rp ON rc.proposal_id = rp.id
  LEFT JOIN tech_transfers tt ON rc.tech_transfer_id = tt.id
  LEFT JOIN dissemination_records dr ON rc.dissemination_id = dr.id
  JOIN faculty f ON rc.faculty_id = f.id
  LEFT JOIN departments d ON f.department_id = d.id
  LEFT JOIN users req_u ON rc.requested_by_user_id = req_u.id
  LEFT JOIN users appr_u ON rc.approved_by_user_id = appr_u.id
  LEFT JOIN faculty appr_f ON appr_u.id = appr_f.user_id
`;

/** The title of whatever the certificate certifies; usable in a WHERE clause. */
const SUBJECT_TITLE = 'COALESCE(p.title, rp.title, tt.title, dr.title)';

const CERTIFICATE_SELECT = `
  rc.*,
  ${SUBJECT_TITLE} AS subject_title,

  p.title AS publication_title,
  p.publication_type,
  p.journal_name,
  p.volume_no,
  p.issue_no,
  p.publisher,
  p.isbn,
  p.index_type,
  p.publication_year,
  p.publication_date,
  p.url AS publication_url,
  p.co_authors AS external_co_authors,
  (SELECT GROUP_CONCAT(CONCAT(cf.first_name, ' ', cf.last_name)
                       ORDER BY cf.last_name, cf.first_name SEPARATOR ', ')
     FROM publication_co_authors pca JOIN faculty cf ON cf.id = pca.faculty_id
    WHERE pca.publication_id = p.id) AS linked_co_authors,
  (SELECT GROUP_CONCAT(DISTINCT CONCAT_WS(', ', cd.name, cd.college) SEPARATOR '; ')
     FROM publication_co_authors pca
     JOIN faculty cf ON cf.id = pca.faculty_id
     JOIN departments cd ON cd.id = cf.department_id
    WHERE pca.publication_id = p.id) AS linked_co_author_departments,

  rp.title AS proposal_title,
  rp.status AS proposal_status,
  rp.funding_source,
  rp.cycle_year AS proposal_cycle_year,
  rp.start_date AS proposal_start_date,
  rp.end_date AS proposal_end_date,
  rp.completed_at AS proposal_completed_at,
  (SELECT GROUP_CONCAT(sa.name ORDER BY sa.sort_order SEPARATOR ', ')
     FROM submission_authors sa
    WHERE sa.proposal_id = rp.id AND NOT (sa.instructor_id <=> rc.faculty_id)) AS proposal_co_authors,
  (SELECT GROUP_CONCAT(DISTINCT CONCAT_WS(', ', sd.name, sd.college) SEPARATOR '; ')
     FROM submission_authors sa
     JOIN faculty sf ON sf.id = sa.instructor_id
     JOIN departments sd ON sd.id = sf.department_id
    WHERE sa.proposal_id = rp.id AND sa.instructor_id <> rc.faculty_id) AS proposal_co_author_departments,

  tt.title AS tech_transfer_title,
  tt.ip_status AS ip_stage,
  tt.ip_type,
  tt.ip_application_no,
  tt.ip_registration_no,
  tt.ip_filing_date,
  tt.ip_grant_date,

  dr.title AS creative_work_title,
  dr.venue_or_outlet AS creative_work_venue,
  dr.event_date AS creative_work_date,

  f.user_id AS faculty_user_id,
  f.first_name AS faculty_first_name,
  f.last_name AS faculty_last_name,
  f.middle_name AS faculty_middle_name,
  f.academic_rank AS faculty_rank,
  f.campus AS faculty_campus,
  d.name AS department_name,
  d.college AS department_college,
  req_u.email AS requester_email,
  CONCAT(appr_f.first_name, ' ', appr_f.last_name) AS approver_name
`;

const SIGNATORY_KEYS = [
  ['director_name', 'certificate_director_name', 'Director name on research certificates'],
  ['director_title', 'certificate_director_title', 'Director title on research certificates'],
  ['head_of_research_name', 'certificate_head_name', 'Head of Research / Coordinator name on research certificates'],
  ['head_of_research_title', 'certificate_head_title', 'Head of Research title on research certificates'],
  ['pickup_location', 'certificate_pickup_location', 'Default pickup location for printed certificates'],
];

const templateKey = (type, part) => `certificate_template_${type}_${part}`;

class CertificateRepository extends BaseRepository {
  constructor() {
    super('research_certificates');
  }

  count(where = '', params = []) {
    return this.value(`SELECT COUNT(*) AS total ${CERTIFICATE_FROM} ${where}`, params);
  }

  countPending(facultyId = null) {
    if (facultyId) {
      return this.value(
        "SELECT COUNT(*) FROM research_certificates WHERE status = 'pending' AND faculty_id = ? AND deleted_at IS NULL",
        [facultyId]
      );
    }
    return this.value(
      "SELECT COUNT(*) FROM research_certificates WHERE status = 'pending' AND deleted_at IS NULL"
    );
  }

  findPage(where = '', params = [], { perPage, offset }) {
    return this.rows(
      `SELECT ${CERTIFICATE_SELECT}
       ${CERTIFICATE_FROM}
       ${where}
       ORDER BY rc.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findDetailedById(id) {
    return this.row(
      `SELECT ${CERTIFICATE_SELECT}
       ${CERTIFICATE_FROM}
       WHERE rc.id = ? AND rc.deleted_at IS NULL`,
      [id]
    );
  }

  findByCertificateId(certId) {
    return this.row(
      `SELECT ${CERTIFICATE_SELECT}
       ${CERTIFICATE_FROM}
       WHERE rc.certificate_id = ? AND rc.deleted_at IS NULL`,
      [certId]
    );
  }

  findByPublicationId(pubId) {
    return this.rows(
      `SELECT rc.*,
              req_u.email AS requester_email
       FROM research_certificates rc
       LEFT JOIN users req_u ON rc.requested_by_user_id = req_u.id
       WHERE rc.publication_id = ? AND rc.deleted_at IS NULL
       ORDER BY rc.created_at DESC`,
      [pubId]
    );
  }

  /**
   * A request still in play for this record and certificate type. The type is
   * part of the match: an On-Going certificate for a project does not block a
   * Completed one once the project finishes.
   */
  findActiveBySource(sourceColumn, sourceId, certificateType) {
    if (!SOURCE_COLUMNS.includes(sourceColumn)) {
      throw new Error(`Unknown certificate source column: ${sourceColumn}`);
    }
    return this.row(
      `SELECT * FROM research_certificates
       WHERE ${sourceColumn} = ? AND certificate_type = ?
         AND status IN ('pending', 'approved', 'ready_for_pickup') AND deleted_at IS NULL
       LIMIT 1`,
      [sourceId, certificateType]
    );
  }

  findByFacultyId(facultyId) {
    return this.rows(
      `SELECT ${CERTIFICATE_SELECT}
       ${CERTIFICATE_FROM}
       WHERE rc.faculty_id = ? AND rc.deleted_at IS NULL
       ORDER BY rc.created_at DESC`,
      [facultyId]
    );
  }

  async create({
    certificateId,
    certificateType,
    sourceColumn,
    sourceId,
    facultyId,
    requestedByUserId,
    purpose,
    remarks,
    directorName,
    directorTitle,
    headOfResearchName,
    headOfResearchTitle,
    pickupLocation,
  }) {
    if (!SOURCE_COLUMNS.includes(sourceColumn)) {
      throw new Error(`Unknown certificate source column: ${sourceColumn}`);
    }
    const result = await this.run(
      `INSERT INTO research_certificates
         (certificate_id, certificate_type, ${sourceColumn}, faculty_id, requested_by_user_id, status,
          purpose, remarks, director_name, director_title, head_of_research_name,
          head_of_research_title, pickup_location, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        certificateId,
        certificateType,
        sourceId,
        facultyId,
        requestedByUserId,
        purpose,
        remarks,
        directorName,
        directorTitle,
        headOfResearchName,
        headOfResearchTitle,
        pickupLocation,
      ]
    );
    return result.insertId;
  }

  updateStatus(id, { status, adminNotes, rejectionReason, approvedByUserId, approvedAt, readyAt }) {
    return this.run(
      `UPDATE research_certificates
       SET status = ?,
           admin_notes = COALESCE(?, admin_notes),
           rejection_reason = ?,
           approved_by_user_id = COALESCE(?, approved_by_user_id),
           approved_at = COALESCE(?, approved_at),
           ready_at = COALESCE(?, ready_at),
           updated_at = NOW()
       WHERE id = ?`,
      [
        status,
        adminNotes,
        rejectionReason || null,
        approvedByUserId,
        approvedAt,
        readyAt,
        id,
      ]
    );
  }

  /** Soft-deletes a request; every read already skips rows with deleted_at set. */
  softDelete(id) {
    return this.run(
      'UPDATE research_certificates SET deleted_at = NOW(), updated_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
  }

  /** Records the template a certificate was issued with. */
  setTemplate(id, { path, name }) {
    return this.run(
      `UPDATE research_certificates
       SET template_file_path = ?, template_file_name = ?, updated_at = NOW()
       WHERE id = ?`,
      [path || null, name || null, id]
    );
  }

  async getCertificateSettings() {
    const rows = await this.rows(
      `SELECT setting_key, setting_value FROM system_settings
       WHERE setting_key LIKE 'certificate_%'`
    );
    const settings = {};
    for (const r of rows) {
      settings[r.setting_key] = r.setting_value;
    }

    const templates = {};
    for (const type of CERTIFICATE_TYPE_KEYS) {
      templates[type] = {
        path: settings[templateKey(type, 'path')] || null,
        name: settings[templateKey(type, 'name')] || null,
      };
    }

    return {
      director_name: settings.certificate_director_name || 'Roseanna H. Refuerzo, Ph.D.',
      director_title: settings.certificate_director_title || 'Director, Research Monitoring and Evaluation Office',
      head_of_research_name: settings.certificate_head_name || 'James Pedrera, M.Sc.',
      head_of_research_title: settings.certificate_head_title || 'Head of Research / Research Coordinator',
      pickup_location: settings.certificate_pickup_location || 'Research, Monitoring and Evaluation Office (RMEO), Admin Bldg., EVSU Main Campus',
      templates,
    };
  }

  async saveCertificateSettings(settings, userId) {
    for (const [field, key, description] of SIGNATORY_KEYS) {
      if (settings[field] !== undefined) {
        await this.upsertSetting(key, settings[field], description, userId);
      }
    }
  }

  /** Makes a template the active one for a certificate type; empty values clear it. */
  async saveTemplate(type, { path, name }, userId) {
    const { label } = CERTIFICATE_TYPES[type];
    await this.upsertSetting(templateKey(type, 'path'), path || '', `Word template for ${label} research certificates`, userId);
    await this.upsertSetting(templateKey(type, 'name'), name || '', `File name of the ${label} certificate template`, userId);
  }

  upsertSetting(key, value, description, userId) {
    return this.run(
      `INSERT INTO system_settings (setting_key, setting_value, description, updated_by, updated_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = NOW()`,
      [key, String(value ?? ''), description, userId]
    );
  }
}

module.exports = new CertificateRepository();
module.exports.SUBJECT_TITLE = SUBJECT_TITLE;
