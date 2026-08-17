const NotificationService = require('../services/notificationService');
const db = require('../config/db');
const { logger } = require('../utils/logger');

jest.mock('../config/db');
jest.mock('../utils/logger', () => ({
  logger: {
    error: jest.fn(),
  },
}));

describe('NotificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('notify', () => {
    it('should insert a notification into the database', async () => {
      db.query.mockResolvedValue([{ insertId: 1 }]);

      await NotificationService.notify({
        userId: 10,
        title: 'Test',
        message: 'Hello World',
        icon: 'fa-test',
        link: '/test',
      });

      expect(db.query).toHaveBeenCalledWith(
        'INSERT INTO notifications(user_id, title, message, icon, link, is_read, created_at) VALUES(?,?,?,?,?,0,NOW())',
        [10, 'Test', 'Hello World', 'fa-test', '/test']
      );
    });

    it('should log an error if db query fails', async () => {
      const error = new Error('DB Error');
      db.query.mockRejectedValue(error);

      await NotificationService.notify({ userId: 10, title: 'Test', message: 'Hello' });

      expect(logger.error).toHaveBeenCalledWith(
        'Failed to create notification',
        expect.objectContaining({ userId: 10, title: 'Test', error: 'DB Error' })
      );
    });
  });

  describe('notifyBulk', () => {
    it('should send notifications to multiple users', async () => {
      db.query.mockResolvedValue([{ insertId: 1 }]);
      
      const notifySpy = jest.spyOn(NotificationService, 'notify').mockResolvedValue();

      await NotificationService.notifyBulk([1, 2], { title: 'Bulk', message: 'Message' });

      expect(notifySpy).toHaveBeenCalledTimes(2);
      expect(notifySpy).toHaveBeenCalledWith({ userId: 1, title: 'Bulk', message: 'Message', icon: 'fa-bell', link: '', category: null });
      expect(notifySpy).toHaveBeenCalledWith({ userId: 2, title: 'Bulk', message: 'Message', icon: 'fa-bell', link: '', category: null });
    });
  });
});
