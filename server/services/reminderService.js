const cron = require('node-cron');
const db = require('../config/db');
const NotificationService = require('./notificationService');
const { logger } = require('../utils/logger');

const STAGE_LABELS = {
  draft: 'Draft', submitted: 'Submitted', research_hearing: 'Research Hearing',
  in_house_review: 'In-House Review', revision: 'Revision', approved: 'Approved',
  ongoing: 'Ongoing', completed: 'Completed', rejected: 'Rejected',
};

async function fetchManagerIds() {
  const [rows] = await db.query(
    "SELECT id FROM users WHERE role IN ('admin','coordinator') AND is_active = 1 AND deleted_at IS NULL"
  );
  return rows.map(r => r.id);
}

async function alreadySent(reminderType, entityType, entityId) {
  const [existing] = await db.query(
    'SELECT id FROM reminder_log WHERE reminder_type = ? AND entity_type = ? AND entity_id = ? AND reminder_date = CURDATE()',
    [reminderType, entityType, entityId]
  );
  return existing.length > 0;
}

async function markSent(reminderType, entityType, entityId) {
  await db.query(
    'INSERT IGNORE INTO reminder_log (reminder_type, entity_type, entity_id, reminder_date) VALUES (?, ?, ?, CURDATE())',
    [reminderType, entityType, entityId]
  );
}

async function remindMilestonesDueSoon() {
  const [rows] = await db.query(
    `SELECT pm.id, pm.title, pm.due_date, pm.proposal_id, rp.title AS proposal_title, u.id AS user_id
     FROM proposal_milestones pm
     JOIN research_proposals rp ON pm.proposal_id = rp.id
     JOIN faculty i ON rp.instructor_id = i.id
     JOIN users u ON i.user_id = u.id
     WHERE pm.status != 'done' AND pm.deleted_at IS NULL
       AND pm.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 3 DAY)`
  );

  for (const row of rows) {
    if (await alreadySent('milestone_upcoming', 'milestone', row.id)) continue;
    await NotificationService.notify({
      userId: row.user_id,
      title: 'Milestone Due Soon',
      message: `"${row.title}" on "${row.proposal_title}" is due ${row.due_date.toISOString().slice(0, 10)}.`,
      icon: 'fa-calendar-alt',
      link: `/research/${row.proposal_id}`,
      category: 'progress_reminders',
    });
    await markSent('milestone_upcoming', 'milestone', row.id);
  }
}

async function remindOverdueMilestones() {
  const [rows] = await db.query(
    `SELECT pm.id, pm.title, pm.due_date, pm.proposal_id, rp.title AS proposal_title, u.id AS user_id,
            DATEDIFF(CURDATE(), pm.due_date) AS days_overdue
     FROM proposal_milestones pm
     JOIN research_proposals rp ON pm.proposal_id = rp.id
     JOIN faculty i ON rp.instructor_id = i.id
     JOIN users u ON i.user_id = u.id
     WHERE pm.status != 'done' AND pm.deleted_at IS NULL AND pm.due_date < CURDATE()`
  );

  const managerIds = await fetchManagerIds();

  for (const row of rows) {
    if (await alreadySent('milestone_overdue', 'milestone', row.id)) continue;

    await NotificationService.notify({
      userId: row.user_id,
      title: 'Milestone Overdue',
      message: `"${row.title}" on "${row.proposal_title}" was due ${row.due_date.toISOString().slice(0, 10)} and is still open.`,
      icon: 'fa-calendar-times',
      link: `/research/${row.proposal_id}`,
      category: 'progress_reminders',
    });

    if (row.days_overdue >= 14) {
      await NotificationService.notifyBulk(managerIds, {
        title: 'Milestone Significantly Overdue',
        message: `"${row.title}" on "${row.proposal_title}" is ${row.days_overdue} days overdue.`,
        icon: 'fa-calendar-times',
        link: `/research/${row.proposal_id}`,
        category: 'proposal_updates',
      });
    }

    await markSent('milestone_overdue', 'milestone', row.id);
  }
}

const SUBMISSION_TYPE_LABELS = { proposal: 'R&D Proposal Hearing', complete_paper: 'In-House Review' };
const QUARTER_LABELS = { 1: '1st Quarter', 2: '2nd Quarter', 3: '3rd Quarter', 4: '4th Quarter' };

// Fixed countdown points rather than "any deadline within N days" — the job
// runs daily, so a range would mail every faculty member every morning for two
// weeks straight and get muted. Each schedule therefore produces at most five
// notices, and the dedupe row is keyed on the schedule so a manual re-run of
// the job on the same date is a no-op.
const CALL_REMINDER_DAYS = [14, 7, 3, 1, 0];

async function remindCallDeadlines() {
  const [schedules] = await db.query(
    `SELECT id, cycle_year, quarter, submission_type,
            DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
            DATEDIFF(deadline_date, CURDATE()) AS days_left
     FROM call_schedules
     WHERE is_published = 1 AND deadline_date IS NOT NULL
       AND DATEDIFF(deadline_date, CURDATE()) IN (?)`,
    [CALL_REMINDER_DAYS]
  );

  for (const cs of schedules) {
    if (await alreadySent('call_deadline_upcoming', 'call_schedule', cs.id)) continue;

    // Only faculty who have nothing in this window yet. A draft doesn't count:
    // it isn't submitted, so its owner still needs the nudge.
    const [recipients] = await db.query(
      `SELECT u.id
       FROM faculty i
       JOIN users u ON i.user_id = u.id
       WHERE u.role = 'faculty' AND u.is_active = 1 AND u.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM research_proposals rp
           WHERE rp.instructor_id = i.id AND rp.deleted_at IS NULL
             AND rp.cycle_year = ? AND rp.quarter = ? AND rp.submission_type = ?
             AND rp.stage <> 'draft'
         )`,
      [cs.cycle_year, cs.quarter, cs.submission_type]
    );

    const window = `${QUARTER_LABELS[cs.quarter]} ${cs.cycle_year} ${SUBMISSION_TYPE_LABELS[cs.submission_type] || cs.submission_type}`;
    const when = cs.days_left === 0
      ? 'closes today'
      : `closes in ${cs.days_left} day${cs.days_left === 1 ? '' : 's'} (${cs.deadline_date})`;

    await NotificationService.notifyBulk(recipients.map(r => r.id), {
      title: 'Submission Deadline Approaching',
      message: `The call for ${window} ${when}.`,
      icon: 'fa-bullhorn',
      link: '/research/call',
      category: 'announcements',
    });

    await markSent('call_deadline_upcoming', 'call_schedule', cs.id);
  }
}

async function remindStalledEthicsReviews() {
  const [rows] = await db.query(
    `SELECT per.proposal_id, rp.title, DATEDIFF(CURDATE(), per.submission_date) AS days_pending
     FROM proposal_ethics_reviews per
     JOIN research_proposals rp ON per.proposal_id = rp.id
     WHERE per.status = 'pending' AND DATEDIFF(CURDATE(), per.submission_date) >= 14`
  );

  const managerIds = await fetchManagerIds();

  for (const row of rows) {
    if (await alreadySent('ethics_pending', 'proposal', row.proposal_id)) continue;
    await NotificationService.notifyBulk(managerIds, {
      title: 'Ethics Review Pending',
      message: `The ethics protocol for "${row.title}" has been pending review for ${row.days_pending} days.`,
      icon: 'fa-shield-alt',
      link: `/research/${row.proposal_id}`,
      category: 'proposal_updates',
    });
    await markSent('ethics_pending', 'proposal', row.proposal_id);
  }
}

async function remindStalledProposals() {
  const [rows] = await db.query(
    `SELECT id, title, stage, DATEDIFF(CURDATE(), stage_changed_at) AS days_in_stage
     FROM research_proposals
     WHERE stage NOT IN ('draft', 'completed', 'rejected') AND deleted_at IS NULL
       AND stage_changed_at IS NOT NULL AND DATEDIFF(CURDATE(), stage_changed_at) >= 30`
  );

  const managerIds = await fetchManagerIds();

  for (const row of rows) {
    if (await alreadySent('stage_stalled', 'proposal', row.id)) continue;
    await NotificationService.notifyBulk(managerIds, {
      title: 'Proposal Stalled',
      message: `"${row.title}" has been in ${STAGE_LABELS[row.stage] || row.stage} for ${row.days_in_stage} days.`,
      icon: 'fa-hourglass-half',
      link: `/research/${row.id}`,
      category: 'proposal_updates',
    });
    await markSent('stage_stalled', 'proposal', row.id);
  }
}

// ── Review assignments ──────────────────────────────────────────────────
// A seated panel is only useful if it files. These nudge the reviewer, not
// the proponent, and dedupe through reminder_log like every other type.
async function remindReviewsDueSoon() {
  const [rows] = await db.query(
    `SELECT a.id, a.reviewer_id, a.due_date, a.proposal_id, rp.title AS proposal_title
       FROM review_assignments a
       JOIN research_proposals rp ON rp.id = a.proposal_id
      WHERE a.status = 'pending' AND rp.deleted_at IS NULL
        AND a.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 2 DAY)`
  );

  for (const row of rows) {
    if (await alreadySent('review_due', 'review_assignment', row.id)) continue;
    await NotificationService.notify({
      userId: row.reviewer_id,
      title: 'Review Due Soon',
      message: `Your review of "${row.proposal_title}" is due ${row.due_date.toISOString().slice(0, 10)}.`,
      icon: 'fa-clipboard-check',
      link: '/reviews',
      category: 'proposal_updates',
    });
    await markSent('review_due', 'review_assignment', row.id);
  }
}

async function remindOverdueReviews() {
  const [rows] = await db.query(
    `SELECT a.id, a.reviewer_id, a.due_date, a.proposal_id, rp.title AS proposal_title,
            DATEDIFF(CURDATE(), a.due_date) AS days_overdue
       FROM review_assignments a
       JOIN research_proposals rp ON rp.id = a.proposal_id
      WHERE a.status = 'pending' AND rp.deleted_at IS NULL
        AND a.due_date IS NOT NULL AND a.due_date < CURDATE()`
  );

  for (const row of rows) {
    if (await alreadySent('review_overdue', 'review_assignment', row.id)) continue;
    await NotificationService.notify({
      userId: row.reviewer_id,
      title: 'Review Overdue',
      message: `Your review of "${row.proposal_title}" is ${row.days_overdue} day(s) overdue.`,
      icon: 'fa-triangle-exclamation',
      link: '/reviews',
      category: 'proposal_updates',
    });
    await markSent('review_overdue', 'review_assignment', row.id);
  }
}

const ReminderService = {
  async runDailyReminders() {
    await remindCallDeadlines();
    await remindMilestonesDueSoon();
    await remindOverdueMilestones();
    await remindStalledEthicsReviews();
    await remindStalledProposals();
    await remindReviewsDueSoon();
    await remindOverdueReviews();
  },

  start() {
    // 7am server time by default — REMINDER_CRON lets ops move it without a deploy.
    cron.schedule(process.env.REMINDER_CRON || '0 7 * * *', () => {
      this.runDailyReminders().catch(err => logger.error('Reminder job failed', { error: err.message }));
    });
  },
};

module.exports = ReminderService;
