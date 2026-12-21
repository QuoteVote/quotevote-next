import sgMail from '@sendgrid/mail';
import {
  backupAlertRecipients,
  backupFailureReason,
  formatBackupAlert,
  sendBackupFailureAlert,
} from '~/data/utils/backupAlert';

jest.mock('@sendgrid/mail', () => ({
  __esModule: true,
  default: { setApiKey: jest.fn(), send: jest.fn(), client: { setDefaultRequest: jest.fn() } },
}));

const failure = {
  database: 'quotevote',
  startedAt: new Date('2026-12-18T02:00:00.000Z'),
  reason: 'mongodump exited with code 1',
};

const configured: NodeJS.ProcessEnv = {
  BACKUP_ALERT_EMAILS: 'ops@quotevote.test, Lead@quotevote.test',
  SENDGRID_API_KEY: 'SG.test',
  SENDGRID_SENDER_EMAIL: 'noreply@quotevote.test',
  NODE_ENV: 'test',
};

describe('backup failure alerts (#870)', () => {
  describe('backupAlertRecipients', () => {
    it('reads a comma-separated list, trimmed, lower-cased and without duplicates', () => {
      expect(backupAlertRecipients(' a@x.test ,B@x.test, a@x.test ')).toEqual([
        'a@x.test',
        'b@x.test',
      ]);
    });

    it('drops anything that is not a plain address', () => {
      expect(backupAlertRecipients('not-an-email, , x@y, "Name" <n@x.test>, ok@x.test')).toEqual([
        'ok@x.test',
      ]);
    });

    it('is empty when unset', () => {
      expect(backupAlertRecipients(undefined)).toEqual([]);
      expect(backupAlertRecipients('')).toEqual([]);
    });
  });

  describe('backupFailureReason', () => {
    it('hides connection strings', () => {
      const reason = backupFailureReason(
        new Error('could not reach mongodb+srv://admin:hunter2@cluster.example.net/quotevote')
      );
      expect(reason).toBe('could not reach <database address>');
      expect(reason).not.toContain('hunter2');
    });

    it('hides user:password pairs outside a connection string', () => {
      const reason = backupFailureReason(new Error('auth failed for admin:hunter2@db1:27017'));
      expect(reason).not.toContain('hunter2');
      expect(reason).toContain('<credentials>@');
    });

    it('hides key=value secrets', () => {
      const reason = backupFailureReason(new Error('bad passphrase=abc123 and token: xyz'));
      expect(reason).toBe('bad passphrase=<hidden> and token=<hidden>');
    });

    it('collapses line breaks and cuts long reasons short', () => {
      const reason = backupFailureReason(new Error(`line one\nline two ${'x'.repeat(400)}`));
      expect(reason.startsWith('line one line two')).toBe(true);
      expect(reason.length).toBe(300);
      expect(reason.endsWith('…')).toBe(true);
    });

    it('falls back for non-errors and empty messages', () => {
      expect(backupFailureReason('boom')).toBe('unknown error');
      expect(backupFailureReason(new Error('   '))).toBe('unknown error');
    });
  });

  describe('formatBackupAlert', () => {
    it('says which database, when and why, and nothing else', () => {
      const { subject, text } = formatBackupAlert(failure);
      expect(subject).toBe('Quote.Vote backup failed: quotevote');
      expect(text).toContain('Started: 2026-12-18T02:00:00.000Z');
      expect(text).toContain('Reason: mongodump exited with code 1');
      expect(text).toContain('Earlier backups were not removed.');
    });
  });

  describe('sendBackupFailureAlert', () => {
    beforeEach(() => jest.clearAllMocks());

    it('sends one message per maintainer, so addresses stay private', async () => {
      const send = jest.fn().mockResolvedValue(undefined);
      await expect(sendBackupFailureAlert(failure, configured, send)).resolves.toBe('sent');

      expect(sgMail.setApiKey).toHaveBeenCalledWith('SG.test');
      expect(send).toHaveBeenCalledTimes(1);
      const message = send.mock.calls[0][0];
      expect(message.from).toBe('Quote.Vote backups <noreply@quotevote.test>');
      expect(message.subject).toBe('Quote.Vote backup failed: quotevote');
      expect(message.personalizations).toEqual([
        { to: [{ email: 'ops@quotevote.test' }] },
        { to: [{ email: 'lead@quotevote.test' }] },
      ]);
    });

    it.each<[string, NodeJS.ProcessEnv]>([
      ['no recipients', { ...configured, BACKUP_ALERT_EMAILS: '' }],
      ['no API key', { ...configured, SENDGRID_API_KEY: ' ' }],
      ['no sender', { ...configured, SENDGRID_SENDER_EMAIL: undefined }],
    ])('sends nothing with %s', async (_label, env) => {
      const send = jest.fn();
      await expect(sendBackupFailureAlert(failure, env, send)).resolves.toBe('not-configured');
      expect(send).not.toHaveBeenCalled();
    });

    it('reports a failed send without throwing', async () => {
      const send = jest.fn().mockRejectedValue(new Error('provider down'));
      await expect(sendBackupFailureAlert(failure, configured, send)).resolves.toBe('failed');
    });
  });
});
