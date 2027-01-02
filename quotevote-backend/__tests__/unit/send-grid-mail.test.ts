/**
 * Unit Tests for SendGrid Email Utility */

import sendGridEmail, {
  SENDGRID_TEMPLATE_IDS,
  EmailData,
  redactEmailAddresses,
} from '../../app/data/utils/send-grid-mail';

// jest.mock() replaces real modules with test doubles
// This prevents actual emails from being sent during tests
jest.mock('@sendgrid/mail');
jest.mock('../../app/data/utils/logger');
jest.mock('../../app/types/environment');

import sgMail from '@sendgrid/mail';
import { logger } from '../../app/data/utils/logger';
import { parseEnvironmentConfig } from '../../app/types/environment';
import { EnvironmentConfig } from '../../app/types/environment';

describe('send-grid-mail', () => {
  const originalEnv = process.env;
  let mockConfig: EnvironmentConfig;

  // This ensures each test starts with a clean slate
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();

    // Set up test environment variables
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      PORT: '4000',
      MONGODB_URI: 'mongodb://localhost:27017/test',
      JWT_SECRET: 'test-secret',
      SENDGRID_API_KEY: 'test-api-key-123',
      SENDGRID_SENDER_EMAIL: 'test@quote.vote',
    };
    delete process.env.SENDGRID_MOCK_BASE_URL;

    (sgMail as unknown as { client: { setDefaultRequest: jest.Mock } }).client = {
      setDefaultRequest: jest.fn(),
    };

    mockConfig = {
      email: {
        sendgrid: {
          apiKey: 'test-api-key-123',
          senderEmail: 'test@quote.vote',
        },
      },
    } as EnvironmentConfig;

    (parseEnvironmentConfig as jest.Mock).mockReturnValue(mockConfig);
  });

  // Clean up to prevent tests from affecting each other
  afterEach(() => {
    process.env = originalEnv;
  });

  it('sends each body once, in `content` only, and passes Reply-To on (#945)', async () => {
    (sgMail.send as jest.Mock).mockResolvedValue([{ statusCode: 202 }]);
    await sendGridEmail({
      to: 'team@example.com',
      subject: 'Hello',
      text: 'plain',
      html: '<p>html</p>',
      replyTo: { email: 'visitor@example.com' },
    });
    const sent = (sgMail.send as jest.Mock).mock.calls[0][0];
    expect(sent.content).toEqual([
      { type: 'text/plain', value: 'plain' },
      { type: 'text/html', value: '<p>html</p>' },
    ]);
    // @sendgrid/mail appends these to `content`, so they must not be set as well.
    expect(sent).not.toHaveProperty('text');
    expect(sent).not.toHaveProperty('html');
    expect(sent.replyTo).toEqual({ email: 'visitor@example.com' });
  });

  describe('SENDGRID_TEMPLATE_IDS', () => {
    it('should export all required template IDs', () => {
      expect(SENDGRID_TEMPLATE_IDS).toHaveProperty('INVITE_REQUEST_RECEIVED_CONFIRMATION');
      expect(SENDGRID_TEMPLATE_IDS).toHaveProperty('INVITATION_APPROVE');
      expect(SENDGRID_TEMPLATE_IDS).toHaveProperty('INVITATION_DECLINE');
      expect(SENDGRID_TEMPLATE_IDS).toHaveProperty('PASSWORD_RESET');
    });

    it('should have string values for all template IDs', () => {
      Object.values(SENDGRID_TEMPLATE_IDS).forEach((templateId) => {
        expect(typeof templateId).toBe('string');
        expect(templateId.length).toBeGreaterThan(0);
      });
    });
  });

  describe('sendGridEmail', () => {
    describe('successful email sending', () => {
      it('should send a simple HTML email successfully', async () => {
        // Arrange: Set up test data
        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Test Email',
          html: '<p>This is a test</p>',
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        // Act: Call the function we're testing
        const result = await sendGridEmail(emailData);

        // Assert: Verify the results
        expect(result.success).toBe(true);
        expect(result.message).toBe('Email sent successfully');

        expect(sgMail.setApiKey).toHaveBeenCalledWith('test-api-key-123');
        expect(sgMail.send).toHaveBeenCalledTimes(1);

        expect(logger.info).toHaveBeenCalledWith('Email sent successfully', {
          email: 'custom',
          subject: 'Test Email',
        });
      });

      it('should send a template-based email with dynamic data', async () => {
        const emailData: EmailData = {
          to: 'user@example.com',
          templateId: SENDGRID_TEMPLATE_IDS.PASSWORD_RESET,
          dynamicTemplateData: {
            resetLink: 'https://quote.vote/reset/abc123',
            userName: 'John Doe',
          },
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        const result = await sendGridEmail(emailData);

        expect(result.success).toBe(true);

        // Test that the sent message includes our dynamic data
        const sendCall = mockSend.mock.calls[0][0];
        expect(sendCall).toMatchObject({
          to: 'user@example.com',
          templateId: SENDGRID_TEMPLATE_IDS.PASSWORD_RESET,
        });
      });

      it('should use default sender email when from is not provided', async () => {
        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        await sendGridEmail(emailData);

        // Access the first call's first argument
        const sendCall = mockSend.mock.calls[0][0] as unknown as Record<string, unknown>;
        expect(sendCall.from).toContain('test@quote.vote');
      });

      it('should redirect SendGrid client to mock base URL when env is set', async () => {
        process.env.SENDGRID_MOCK_BASE_URL = 'http://127.0.0.1:4010';

        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        await sendGridEmail(emailData);

        const client = (sgMail as unknown as { client: { setDefaultRequest: jest.Mock } }).client;
        expect(client.setDefaultRequest).toHaveBeenCalledWith('baseUrl', 'http://127.0.0.1:4010/');
      });

      it('should ignore SENDGRID_MOCK_BASE_URL when NODE_ENV is production', async () => {
        process.env.NODE_ENV = 'production';
        process.env.SENDGRID_MOCK_BASE_URL = 'http://127.0.0.1:4010';

        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        await sendGridEmail(emailData);

        const client = (sgMail as unknown as { client: { setDefaultRequest: jest.Mock } }).client;
        expect(client.setDefaultRequest).not.toHaveBeenCalled();
      });

      it('should use custom from address when provided', async () => {
        const emailData: EmailData = {
          to: 'test@example.com',
          from: 'custom@quote.vote',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        await sendGridEmail(emailData);

        const sendCall = mockSend.mock.calls[0][0] as unknown as Record<string, unknown>;
        expect(sendCall.from).toBe('custom@quote.vote');
      });

      it('should send a text-only email successfully', async () => {
        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Text Test',
          text: 'This is plain text',
        };
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);

        const result = await sendGridEmail(emailData);
        expect(result.success).toBe(true);
        const sendCall = mockSend.mock.calls[0][0] as unknown as {
          content: Array<{ type: string }>;
        };
        expect(sendCall.content[0].type).toBe('text/plain');
      });
    });

    // Test error cases (when things go wrong)
    describe('error handling', () => {
      it('should throw error when SENDGRID_API_KEY is not set', async () => {
        // Arrange: mock the config to not have sendgrid
        (parseEnvironmentConfig as jest.Mock).mockReturnValue({
          ...mockConfig,
          email: {
            ...mockConfig.email,
            sendgrid: undefined,
          },
        });

        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        // Use async/await with try/catch OR Jest's rejects matcher
        await expect(sendGridEmail(emailData)).rejects.toThrow(
          'SendGrid API key or sender email is not configured'
        );

        // Verify error was logged
        expect(logger.error).toHaveBeenCalledWith(
          'SendGrid API key or sender email is not configured'
        );
      });

      it('should throw error when recipient email is missing', async () => {
        const emailData = {
          subject: 'Test',
          html: '<p>Test</p>',
        } as EmailData; // Cast to bypass TypeScript checking for this test

        await expect(sendGridEmail(emailData)).rejects.toThrow('Recipient email (to) is required');
      });

      it('should return error result when SendGrid API fails', async () => {
        const emailData: EmailData = {
          to: 'invalid@example.com',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        // Simulate SendGrid API error
        const mockError = {
          message: 'Invalid API key',
          response: {
            body: {
              errors: [
                {
                  message: 'The provided authorization grant is invalid',
                  field: null,
                  help: null,
                },
              ],
            },
          },
        };

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockRejectedValue(mockError);

        const result = await sendGridEmail(emailData);

        // Assert: Check error result structure
        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid API key');
        expect(result.details).toEqual(mockError.response.body);

        // Verify error logging
        expect(logger.error).toHaveBeenCalledWith(
          'Error sending email',
          expect.objectContaining({
            error: 'Invalid API key',
          })
        );

        expect(logger.error).toHaveBeenCalledWith(
          'SendGrid API Error',
          expect.objectContaining({
            errors: expect.arrayContaining([
              expect.objectContaining({
                message: 'The provided authorization grant is invalid',
              }),
            ]),
          })
        );
      });

      it('should handle network errors without response body', async () => {
        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Test',
          html: '<p>Test</p>',
        };

        const networkError = new Error('Network timeout');

        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockRejectedValue(networkError);

        const result = await sendGridEmail(emailData);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Network timeout');
        expect(result.details).toBeNull();
      });

      it('should handle SendGrid API errors without errors array', async () => {
        const emailData: EmailData = { to: 'test@example.com' };
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        const sgError = {
          message: 'Error',
          response: {
            body: {
              something: 'else',
            },
          },
        };
        mockSend.mockRejectedValue(sgError);

        const result = await sendGridEmail(emailData);
        expect(result.success).toBe(false);
      });

      it('should handle authorization grant is invalid error explicitly', async () => {
        const emailData: EmailData = { to: 'test@example.com' };
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        const sgError = {
          message: 'Forbidden',
          response: {
            body: {
              errors: [{ message: 'authorization grant is invalid' }],
            },
          },
        };
        mockSend.mockRejectedValue(sgError);

        const result = await sendGridEmail(emailData);
        expect(result.success).toBe(false);
        expect(logger.error).toHaveBeenCalledWith(
          expect.stringContaining('SendGrid API Key Error'),
          expect.any(Object)
        );
      });

      it('should handle unexpected non-SendGrid errors', async () => {
        const emailData: EmailData = { to: 'test@example.com' };
        // Throw a string or something that doesn't have 'message' in it
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockRejectedValue(null); // This will fail the isSendGridError guard

        const result = await sendGridEmail(emailData);
        expect(result.success).toBe(false);
        expect(result.error).toBe('An unexpected error occurred while sending email');
      });
    });

    // Test edge cases
    describe('edge cases', () => {
      it('should handle empty dynamicTemplateData', async () => {
        const emailData: EmailData = {
          to: 'test@example.com',
          templateId: SENDGRID_TEMPLATE_IDS.INVITATION_APPROVE,
          dynamicTemplateData: {},
        };
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);
        const result = await sendGridEmail(emailData);
        expect(result.success).toBe(true);
      });

      it('should log debug information before sending', async () => {
        const emailData: EmailData = {
          to: 'test@example.com',
          subject: 'Debug Test',
          html: '<p>Test</p>',
        };
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        mockSend.mockResolvedValue([{}, {}] as never);
        await sendGridEmail(emailData);
        expect(logger.debug).toHaveBeenCalledWith('sendGridEmail', {
          email: 'custom',
          subject: 'Debug Test',
          hasTemplateId: false,
        });
      });

      it('should hit the else branch for other SendGrid error messages', async () => {
        const emailData: EmailData = { to: 'test@example.com' };
        const mockSend = sgMail.send as jest.MockedFunction<typeof sgMail.send>;
        const sgError = {
          message: 'Error',
          response: {
            body: {
              errors: [{ message: 'some other error' }],
            },
          },
        };
        mockSend.mockRejectedValue(sgError);
        await sendGridEmail(emailData);
        expect(logger.error).not.toHaveBeenCalledWith(
          expect.stringContaining('SendGrid API Key Error'),
          expect.any(Object)
        );
      });
    });
  });
  // #854: the logs say which email it was and what happened, never who it went to.
  describe('no email addresses in the logs (#854)', () => {
    const RECIPIENT = 'member.private@example.com';
    const mockSend = () => sgMail.send as jest.MockedFunction<typeof sgMail.send>;

    /** Everything written to the log in this test, as one string. */
    const loggedText = (): string =>
      JSON.stringify(
        [logger.debug, logger.info, logger.warn, logger.error].flatMap(
          (fn) => (fn as jest.Mock).mock.calls
        )
      );

    it('logs a sent email by its template, without the recipient', async () => {
      mockSend().mockResolvedValue([{}, {}] as never);

      await sendGridEmail({
        to: RECIPIENT,
        templateId: SENDGRID_TEMPLATE_IDS.PASSWORD_RESET,
        dynamicTemplateData: { reset_url: 'https://beta.quote.vote/auths/password-reset?token=x' },
      });

      expect(logger.info).toHaveBeenCalledWith('Email sent successfully', {
        email: 'PASSWORD_RESET',
      });
      expect(logger.debug).toHaveBeenCalledWith('sendGridEmail', {
        email: 'PASSWORD_RESET',
        hasTemplateId: true,
      });
      expect(loggedText()).not.toContain(RECIPIENT);
      expect(loggedText()).not.toContain('token=x');
    });

    it('logs a provider error with the email type, code and message, and redacts any address in it', async () => {
      mockSend().mockRejectedValue({
        message: `Bad Request for ${RECIPIENT}`,
        code: 400,
        stack: `Error: Bad Request for ${RECIPIENT}\n    at send`,
        response: {
          body: {
            errors: [
              {
                message: `The to address ${RECIPIENT} is not valid.`,
                field: 'personalizations.0.to.0.email',
                help: null,
              },
            ],
          },
        },
      });

      const result = await sendGridEmail({
        to: RECIPIENT,
        subject: 'Your invitation to Quote is approved',
        templateId: SENDGRID_TEMPLATE_IDS.INVITATION_APPROVE,
      });

      expect(result).toMatchObject({ success: false, error: 'Bad Request for [email]' });
      expect(logger.error).toHaveBeenCalledWith(
        'Error sending email',
        expect.objectContaining({
          email: 'INVITATION_APPROVE',
          subject: 'Your invitation to Quote is approved',
          error: 'Bad Request for [email]',
          code: 400,
        })
      );
      expect(logger.error).toHaveBeenCalledWith('SendGrid API Error', {
        email: 'INVITATION_APPROVE',
        subject: 'Your invitation to Quote is approved',
        errors: [
          {
            message: 'The to address [email] is not valid.',
            field: 'personalizations.0.to.0.email',
            help: null,
          },
        ],
      });
      expect(loggedText()).not.toContain(RECIPIENT);
    });

    it('logs an unexpected error without the recipient', async () => {
      mockSend().mockRejectedValue(null);

      await sendGridEmail({ to: RECIPIENT, subject: 'Hello' });

      expect(logger.error).toHaveBeenCalledWith(
        'Unexpected error sending email',
        expect.objectContaining({ email: 'custom', subject: 'Hello' })
      );
      expect(loggedText()).not.toContain(RECIPIENT);
    });
  });

  describe('redactEmailAddresses', () => {
    it('replaces every address and leaves the rest', () => {
      expect(
        redactEmailAddresses('to a.b+c@example.co.uk and <x@y.io>, not @handle or user@localhost')
      ).toBe('to [email] and <[email]>, not @handle or user@localhost');
    });
  });
});
