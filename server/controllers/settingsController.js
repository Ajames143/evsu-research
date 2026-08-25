const SettingsService = require('../services/settingsService');
const { handle } = require('../core/http/handlers');
const { removeFile } = require('../infrastructure/fileStore');

/** Session cookie settings, matching the ones auth issues on login. */
const SESSION_COOKIE = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge:   7 * 24 * 60 * 60 * 1000,
};

const SettingsController = {
  profile: handle(async (req, res) => {
    res.json(await SettingsService.profile(req.user.id));
  }),

  updateProfile: handle(async (req, res) => {
    await SettingsService.updateProfile(req.user.id, req.body);
    res.json({ message: 'Profile updated successfully.' });
  }),

  /** Multer has already written the file, so a rejected upload is cleaned up here. */
  uploadPhoto: handle(async (req, res, next) => {
    try {
      const photo = await SettingsService.replacePhoto(req.user.id, req.file);
      res.json({ message: 'Profile photo updated.', photo });
    } catch (err) {
      if (req.file?.path) removeFile(req.file.path);
      next(err);
    }
  }),

  changePassword: handle(async (req, res) => {
    const token = await SettingsService.changePassword(req.user, req.body);
    res.cookie('token', token, SESSION_COOKIE);
    res.json({ message: 'Password changed successfully. Other devices have been signed out.' });
  }),

  saveNotificationPrefs: handle(async (req, res) => {
    await SettingsService.saveNotificationPrefs(req.user.id, req.body);
    res.json({ message: 'Notification preferences saved.' });
  }),
};

module.exports = SettingsController;
