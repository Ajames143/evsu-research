/**
 * Email Service
 *
 * Uses nodemailer with SMTP settings from .env.
 * Falls back gracefully (logs instead of sending) when EMAIL_ENABLED=false.
 *
 * Required .env variables:
 *   EMAIL_ENABLED=true
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORT=587
 *   SMTP_SECURE=false
 *   SMTP_USER=your@email.com
 *   SMTP_PASS=your_app_password
 *   EMAIL_FROM="EVSU Research <no-reply@evsu.edu.ph>"
 *   APP_URL=http://localhost:5173
 */
const { logger } = require('../utils/logger');

let transporter = null;

/**
 * Escape user-controlled text before embedding it in an HTML email body.
 * This prevents XSS / HTML-injection via proposal titles, names, etc.
 *
 * @param {*} value – any value; non-strings are coerced via String().
 * @returns {string} HTML-safe string.
 */
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

async function getTransporter() {
  if (transporter) return transporter;

  if (process.env.EMAIL_ENABLED !== 'true') return null;

  try {
    const nodemailer = require('nodemailer');
    transporter = nodemailer.createTransport({
      host:   process.env.SMTP_HOST || 'smtp.gmail.com',
      port:   parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    await transporter.verify();
    logger.info('Email service connected', { host: process.env.SMTP_HOST });
    return transporter;
  } catch (err) {
    logger.warn('Email service unavailable — running without email', { error: err.message });
    transporter = null;
    return null;
  }
}

/* ── HTML email template ── */
function buildHtml({ title, greeting, body, ctaText, ctaUrl }) {
  const appUrl = process.env.APP_URL || 'http://localhost:5173';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 16px;">
      <table width="560" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08);">
        <!-- Header -->
        <tr><td style="background:#8B1218;padding:24px 32px;">
          <h1 style="margin:0;color:#fff;font-size:18px;font-weight:700;">EVSU Research Portal</h1>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:32px;">
          <p style="margin:0 0 16px;font-size:15px;color:#374151;">${greeting}</p>
          <div style="font-size:14px;color:#6B7280;line-height:1.7;">${body}</div>
          ${ctaText && ctaUrl ? `
          <div style="margin-top:28px;text-align:center;">
            <a href="${ctaUrl}" style="display:inline-block;padding:12px 28px;background:#8B1218;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;">
              ${ctaText}
            </a>
          </div>` : ''}
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding:16px 32px;border-top:1px solid #E5E7EB;">
          <p style="margin:0;font-size:12px;color:#9CA3AF;text-align:center;">
            Eastern Visayas State University · Research &amp; Development Office<br>
            <a href="${appUrl}" style="color:#8B1218;text-decoration:none;">${appUrl}</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/* ── Core send function ── */
async function sendMail({ to, subject, html, text }) {
  const t = await getTransporter();
  if (!t) {
    logger.info('[Email skipped — not configured]', { to, subject });
    return false;
  }
  try {
    await t.sendMail({
      from:    process.env.EMAIL_FROM || '"EVSU Research" <no-reply@evsu.edu.ph>',
      to, subject, html,
      text: text || subject,
    });
    logger.info('Email sent', { to, subject });
    return true;
  } catch (err) {
    logger.error('Email send failed', { to, subject, error: err.message });
    return false;
  }
}

/* ── Named templates ── */
const EmailService = {
  /** Proposal status change notification */
  async proposalStatusChanged({ toEmail, toName, proposalTitle, proposalId, status }) {
    const STATUS_MESSAGES = {
      approved:     { subject: '🎉 Your proposal has been approved!', color: '#10B981', icon: '✅' },
      rejected:     { subject: '❌ Your proposal was not approved',    color: '#EF4444', icon: '❌' },
      revision:     { subject: '✏️ Revision requested for your proposal', color: '#F97316', icon: '✏️' },
      under_review: { subject: '👀 Your proposal is under review',   color: '#F59E0B', icon: '👀' },
      completed:    { subject: '🏁 Your research is marked as completed', color: '#8B5CF6', icon: '🏁' },
    };
    const cfg = STATUS_MESSAGES[status];
    if (!cfg) return false;

    const appUrl = process.env.APP_URL || 'http://localhost:5173';
    return sendMail({
      to: toEmail,
      subject: cfg.subject,
      html: buildHtml({
        title: cfg.subject,
        greeting: `Dear ${esc(toName)},`,
        body: `Your research proposal <strong>&quot;${esc(proposalTitle)}&quot;</strong> has been updated.<br><br>
               <strong>New Status:</strong> <span style="color:${cfg.color};font-weight:600;">${cfg.icon} ${esc(status.replace('_',' ').replace(/\b\w/g,c=>c.toUpperCase()))}</span><br><br>
               Please log in to the portal to view the full details and any reviewer comments.`,
        ctaText: 'View Proposal',
        ctaUrl: `${appUrl}/proposals/${proposalId}`,
      }),
    });
  },

  /** New proposal submitted — notify reviewers */
  async newProposalSubmitted({ toEmail, toName, proposerName, proposalTitle, proposalId }) {
    const appUrl = process.env.APP_URL || 'http://localhost:5173';
    return sendMail({
      to: toEmail,
      subject: '📋 New research proposal awaiting review',
      html: buildHtml({
        title: 'New Proposal Submitted',
        greeting: `Dear ${esc(toName)},`,
        body: `<strong>${esc(proposerName)}</strong> has submitted a research proposal for review.<br><br>
               <strong>Title:</strong> ${esc(proposalTitle)}<br><br>
               Please review it at your earliest convenience.`,
        ctaText: 'Review Proposal',
        ctaUrl: `${appUrl}/proposals/${proposalId}`,
      }),
    });
  },

  /** Call for Proposals / Complete Papers announcement (new window, or scheduled send) */
  async callScheduleAnnouncement({ toEmail, toName, windowLabel, deadlineText, wasUpdate }) {
    const appUrl = process.env.APP_URL || 'http://localhost:5173';
    const subject = wasUpdate ? `📅 ${windowLabel} schedule updated` : `📢 ${windowLabel} is now open`;
    return sendMail({
      to: toEmail,
      subject,
      html: buildHtml({
        title: subject,
        greeting: `Dear ${esc(toName)},`,
        body: wasUpdate
          ? `The schedule for <strong>${esc(windowLabel)}</strong> has changed.<br><br>${esc(deadlineText)}`
          : `<strong>${esc(windowLabel)}</strong> is now open for submission.<br><br>${esc(deadlineText)}`,
        ctaText: 'View Call for Proposals',
        ctaUrl: `${appUrl}/research/call`,
      }),
    });
  },

  /** Account welcome email */
  async welcomeUser({ toEmail, toName, role }) {
    const appUrl = process.env.APP_URL || 'http://localhost:5173';
    return sendMail({
      to: toEmail,
      subject: 'Welcome to EVSU Research Portal',
      html: buildHtml({
        title: 'Welcome!',
        greeting: `Welcome, ${esc(toName)}!`,
        body: `Your account has been created on the EVSU Research Monitoring &amp; Evaluation System.<br><br>
               Your role is <strong>${esc(role)}</strong>. You can now log in and start using the portal.`,
        ctaText: 'Go to Portal',
        ctaUrl: `${appUrl}/login`,
      }),
    });
  },

  /** Password reset (future use) */
  async passwordReset({ toEmail, toName, resetUrl }) {
    return sendMail({
      to: toEmail,
      subject: 'Reset your EVSU Research Portal password',
      html: buildHtml({
        title: 'Password Reset',
        greeting: `Dear ${esc(toName)},`,
        body: 'You requested a password reset. Click the button below to set a new password.<br><br>This link expires in 1 hour. If you did not request this, ignore this email.',
        ctaText: 'Reset Password',
        ctaUrl: resetUrl,
      }),
    });
  },

  /** Email address verification — sent after self-registration. */
  async verifyEmail({ toEmail, toName, verifyUrl }) {
    return sendMail({
      to: toEmail,
      subject: '✉️ Verify your EVSU Research Portal email address',
      html: buildHtml({
        title: 'Verify your email',
        greeting: `Welcome, ${esc(toName)}!`,
        body: `Thank you for registering on the EVSU Research Monitoring &amp; Evaluation Information System.<br><br>
Please verify your email address to activate your account. This link expires in 24 hours.<br><br>
If you did not create this account, you can safely ignore this email.`,
        ctaText: 'Verify Email Address',
        ctaUrl: verifyUrl,
      }),
    });
  },
};

module.exports = EmailService;
