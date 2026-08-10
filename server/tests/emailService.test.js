const EmailService = require('../services/emailService');
const { logger } = require('../utils/logger');

// Mock nodemailer
const mockSendMail = jest.fn().mockResolvedValue(true);
const mockVerify = jest.fn().mockResolvedValue(true);

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({
    verify: mockVerify,
    sendMail: mockSendMail,
  })),
}));

jest.mock('../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('EmailService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('When EMAIL_ENABLED is false', () => {
    beforeEach(() => {
      process.env.EMAIL_ENABLED = 'false';
    });

    it('should skip sending and return false', async () => {
      const result = await EmailService.welcomeUser({
        toEmail: 'test@evsu.edu.ph',
        toName: 'Test',
        role: 'instructor'
      });
      
      expect(result).toBe(false);
      expect(mockSendMail).not.toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining('[Email skipped'),
        expect.any(Object)
      );
    });
  });

  describe('When EMAIL_ENABLED is true', () => {
    beforeEach(() => {
      process.env.EMAIL_ENABLED = 'true';
      // Reset transporter cache by re-requiring if necessary, but in this case
      // we can't easily reset the internal `transporter` variable of the module,
      // so we rely on the first test to initialize it, or we just test the mock.
    });

    it('should send an email if configuration is valid', async () => {
      const result = await EmailService.welcomeUser({
        toEmail: 'test@evsu.edu.ph',
        toName: 'Test',
        role: 'instructor'
      });

      expect(result).toBe(true);
      expect(mockSendMail).toHaveBeenCalled();
      
      const sendArgs = mockSendMail.mock.calls[0][0];
      expect(sendArgs.to).toBe('test@evsu.edu.ph');
      expect(sendArgs.subject).toBe('Welcome to EVSU Research Portal');
      expect(sendArgs.html).toContain('Welcome, Test!');
    });
    
    it('should format proposal status emails correctly', async () => {
      await EmailService.proposalStatusChanged({
        toEmail: 'test@test.com',
        toName: 'John',
        proposalTitle: 'AI Research',
        proposalId: 1,
        status: 'approved'
      });
      
      const sendArgs = mockSendMail.mock.calls[0][0]; // Assuming it's called again, but since we clear mocks, it is the first call in this test
      expect(sendArgs.subject).toContain('approved');
      expect(sendArgs.html).toContain('AI Research');
    });
  });
});
