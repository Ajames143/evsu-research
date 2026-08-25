const NotificationInboxService = require('../services/notificationInboxService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const NotificationController = {
  list: handle(async (req, res) => {
    res.json(await NotificationInboxService.list(req.user.id, req.query));
  }),

  markAllRead: handle(async (req, res) => {
    await NotificationInboxService.markAllRead(req.user.id);
    res.json({ success: true });
  }),

  markRead: handle(async (req, res) => {
    await NotificationInboxService.markRead(toId(req.params.id), req.user.id);
    res.json({ success: true });
  }),

  remove: handle(async (req, res) => {
    await NotificationInboxService.remove(toId(req.params.id), req.user.id);
    res.json({ success: true });
  }),
};

module.exports = NotificationController;
