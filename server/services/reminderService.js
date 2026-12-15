const cron = require('node-cron');
const reminderRepository = require('../repositories/reminderRepository');
const userRepository = require('../repositories/userRepository');
const NotificationService = require('./notificationService');
const { logger } = require('../utils/logger');

const STAGE_LABELS = {
  draft: 'Draft', submitted: 'Submitted', research_hearing: 'For Research Hearing', review_completed: 'Review Completed', deferred: 'Deferred',
  in_house_review: 'In-House Review', revision: 'Revision', approved: 'Approved',
  ongoing: 'Ongoing', completed: 'Completed', rejected: 'Rejected',
};

// Who hears about work that has stopped moving.
const MANAGER_ROLES = ['admin', 'coordinator'];

// How long something sits before it is worth escalating to a manager.
const ETHICS_PENDING_DAYS = 14;
const STAGE_STALLED_DAYS = 30;
const MILESTONE_ESCALATION_DAYS = 14;

async function fetchManagerIds() {
  const rows = await userRepository.findActiveIdsByRoles(MANAGER_ROLES);
  return rows.map(r => r.id);
}

function alreadySent(reminderType, entityType, entityId) {
  return reminderRepository.findSentToday(reminderType, entityType, entityId);
}

function markSent(reminderType, entityType, entityId) {
  return reminderRepository.markSent(reminderType, entityType, entityId);
}

async function remindMilestonesDueSoon() {
  const rows = await reminderRepository.findMilestonesDueSoon();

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
  const rows = await reminderRepository.findOverdueMilestones();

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

    if (row.days_overdue >= MILESTONE_ESCALATION_DAYS) {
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
  const schedules = await reminderRepository.findCallsAtCountdown(CALL_REMINDER_DAYS);

  for (const cs of schedules) {
    if (await alreadySent('call_deadline_upcoming', 'call_schedule', cs.id)) continue;

    const recipients = await reminderRepository.findFacultyWithoutSubmission(
      cs.cycle_year, cs.quarter, cs.submission_type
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
  const rows = await reminderRepository.findStalledEthicsReviews(ETHICS_PENDING_DAYS);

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
  const rows = await reminderRepository.findStalledProposals(STAGE_STALLED_DAYS);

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
  const rows = await reminderRepository.findReviewsDueSoon();

  for (const row of rows) {
    if (await alreadySent('review_due', 'review_assignment', row.id)) continue;
    await NotificationService.notify({
      userId: row.reviewer_id,
      title: 'Review Due Soon',
      message: `Your review of "${row.proposal_title}" is due ${row.due_date.toISOString().slice(0, 10)}.`,
      icon: 'fa-clipboard-check',
      link: '/reviews?tab=mine',
      category: 'proposal_updates',
    });
    await markSent('review_due', 'review_assignment', row.id);
  }
}

async function remindOverdueReviews() {
  const rows = await reminderRepository.findOverdueReviews();

  for (const row of rows) {
    if (await alreadySent('review_overdue', 'review_assignment', row.id)) continue;
    await NotificationService.notify({
      userId: row.reviewer_id,
      title: 'Review Overdue',
      message: `Your review of "${row.proposal_title}" is ${row.days_overdue} day(s) overdue.`,
      icon: 'fa-triangle-exclamation',
      link: '/reviews?tab=mine',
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
