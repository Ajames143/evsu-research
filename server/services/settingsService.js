const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const path   = require('path');
const settings = require('../repositories/settingsRepository');
const { revokeSessions } = require('../middleware/auth');
const { validateMagicBytes } = require('../middleware/upload');
const { PHOTO_DIR } = require('../middleware/photoUpload');
const { removeFile } = require('../infrastructure/fileStore');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { validatePassword } = require('../utils/password');
const { ACADEMIC_RANKS } = require('../constants/workflow');
const { safeExternalUrl } = require('../utils/url');

/** bcrypt work factor, matching the rest of the system. */
const BCRYPT_ROUNDS = 12;

const MAX_NAME_LENGTH  = 100;
const MAX_BIO_LENGTH   = 300;
const MAX_FOCUS_LENGTH = 300;

const SettingsService = {
  /** Everything the settings screen shows about the signed-in user. */
  async profile(userId) {
    const account = await settings.findAccount(userId);
    const faculty = await settings.findProfile(userId);
    const prefs   = await settings.findNotificationPrefs(userId);

    return {
      // The photo lives on faculty, not users — merged in for the client's convenience.
      user: account ? { ...account, photo: faculty?.photo || null } : null,
      faculty: faculty || null,
      notification_prefs: prefs || null,
    };
  },

  async updateProfile(userId, body) {
    const { first_name, last_name, academic_rank, highest_degree, bio, current_research_focus,
            google_scholar_url, orcid, scopus_url, h_index, citation_count } = body;

    if (!first_name || !last_name) throw new BadRequestError('First and last name are required.');
    if (first_name.trim().length > MAX_NAME_LENGTH || last_name.trim().length > MAX_NAME_LENGTH) {
      throw new BadRequestError(`Name fields must be ${MAX_NAME_LENGTH} characters or less.`);
    }

    const sets   = ['first_name=?', 'last_name=?', 'bio=?', 'current_research_focus=?', 'updated_at=NOW()'];
    const params = [
      first_name.trim(), last_name.trim(),
      (bio || '').substring(0, MAX_BIO_LENGTH),
      (current_research_focus || '').trim().substring(0, MAX_FOCUS_LENGTH),
    ];

    // Rank is a fixed roster — reject anything off it so the value stays
    // consistent with what the admin-side faculty form writes.
    if (academic_rank !== undefined) {
      if (academic_rank && !ACADEMIC_RANKS.includes(academic_rank)) {
        throw new BadRequestError('Invalid academic rank selection.');
      }
      sets.push('academic_rank=?');
      params.push(academic_rank || null);
    }

    if (highest_degree !== undefined) {
      if (highest_degree !== null && typeof highest_degree !== 'string') {
        throw new BadRequestError('Highest degree must be text.');
      }
      const degree = highest_degree?.trim() || null;
      if (degree && degree.length > 150) {
        throw new BadRequestError('Highest degree must be 150 characters or less.');
      }
      sets.push('highest_degree=?');
      params.push(degree);
    }

    if (google_scholar_url !== undefined) {
      sets.push('google_scholar_url=?');
      params.push(safeExternalUrl(google_scholar_url, 'Google Scholar URL', { maxLength: 255 }));
    }
    if (orcid !== undefined) {
      sets.push('orcid=?');
      params.push(orcid ? orcid.substring(0, 50) : null);
    }
    if (scopus_url !== undefined) {
      sets.push('scopus_url=?');
      params.push(safeExternalUrl(scopus_url, 'Scopus URL', { maxLength: 255 }));
    }

    // Self-reported impact metrics (see migration 062) — not live-synced from
    // Google Scholar/Scopus/ORCID. Touching either one stamps today's date so
    // the display can show how fresh the self-reported number is.
    let metricsTouched = false;

    if (h_index !== undefined) {
      if (h_index === null || h_index === '') {
        sets.push('h_index=?');
        params.push(null);
      } else {
        const n = Number(h_index);
        if (!Number.isInteger(n) || n < 0) {
          throw new BadRequestError('H-index must be a non-negative whole number.');
        }
        sets.push('h_index=?');
        params.push(n);
      }
      metricsTouched = true;
    }

    if (citation_count !== undefined) {
      if (citation_count === null || citation_count === '') {
        sets.push('citation_count=?');
        params.push(null);
      } else {
        const n = Number(citation_count);
        if (!Number.isInteger(n) || n < 0) {
          throw new BadRequestError('Citation count must be a non-negative whole number.');
        }
        sets.push('citation_count=?');
        params.push(n);
      }
      metricsTouched = true;
    }

    if (metricsTouched) {
      sets.push('metrics_updated_at=CURDATE()');
    }

    const result = await settings.updateProfile(userId, sets, params);

    // The profile lives on `faculty`. A user without that row matched zero rows
    // and still got "Profile updated successfully." back.
    if (result.affectedRows === 0) {
      throw new NotFoundError('No profile record found for your account. Ask an administrator to create one.');
    }
  },

  /**
   * Replace the profile photo. The old file is removed once the new one is
   * accepted, so a rejected upload never costs the user their current picture.
   */
  async replacePhoto(userId, file) {
    if (!file) throw new BadRequestError('No photo file provided.');

    if (!validateMagicBytes(file.path, file.mimetype)) {
      throw new BadRequestError('File content does not match its type. Upload rejected.');
    }

    // The photo lives on faculty, not users. A user without a faculty record
    // (an admin with no profile, say) has nowhere to store one.
    const existing = await settings.findPhoto(userId);
    if (!existing) throw new BadRequestError('Only users with a faculty profile can upload a photo.');

    if (existing.photo) removeFile(path.join(PHOTO_DIR, existing.photo));

    await settings.setPhoto(userId, file.filename);
    return file.filename;
  },

  /**
   * Change the password, then end every other session opened under the old one.
   *
   * Returns a freshly signed token for the tab that made the change, so the
   * user is not logged out of the one they are actively using.
   */
  async changePassword(user, { current_password, new_password, new_password_confirm }) {
    if (!current_password || !new_password || !new_password_confirm) {
      throw new BadRequestError('All password fields are required.');
    }

    const passwordError = validatePassword(new_password);
    if (passwordError) throw new BadRequestError(passwordError);
    if (new_password !== new_password_confirm) throw new BadRequestError('New passwords do not match.');

    const account = await settings.findPasswordHash(user.id);
    if (!account || !(await bcrypt.compare(current_password, account.password))) {
      throw new BadRequestError('Current password is incorrect.');
    }

    await settings.setPassword(user.id, await bcrypt.hash(new_password, BCRYPT_ROUNDS));
    await revokeSessions(user.id);

    const tokenVersion = await settings.findTokenVersion(user.id);
    const { iat: _iat, exp: _exp, ...claims } = user;

    return jwt.sign(
      { ...claims, tv: tokenVersion },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );
  },

  saveNotificationPrefs(userId, body) {
    const {
      proposal_updates   = true,
      progress_reminders = true,
      announcements      = true,
    } = body;

    return settings.saveNotificationPrefs(userId, {
      proposalUpdates:   proposal_updates ? 1 : 0,
      progressReminders: progress_reminders ? 1 : 0,
      announcements:     announcements ? 1 : 0,
    });
  },
};

module.exports = SettingsService;
