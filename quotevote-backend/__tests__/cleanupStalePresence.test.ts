import {
  cleanupStalePresence,
  startPresenceCleanup,
} from '../app/data/utils/presence/cleanupStalePresence';
import { pubsub } from '../app/data/utils/pubsub';
import { logger } from '../app/data/utils/logger';

jest.mock('../app/data/utils/pubsub', () => ({
  pubsub: {
    publish: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock('../app/data/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
  },
}));

type CleanupPrismaClient = Parameters<typeof cleanupStalePresence>[0];

const now = new Date('2024-01-15T12:00:00.000Z');
const presenceId = '60d5ec49ad414d7a8d5464a1';
const userId = '60d5ec49ad414d7a8d5464a0';

describe('cleanupStalePresence', () => {
  const findMany = jest.fn();
  const updateMany = jest.fn();
  const prismaClient = {
    presence: { findMany, updateMany },
  } as unknown as CleanupPrismaClient;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(now);
    updateMany.mockResolvedValue({ count: 1 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('marks an invisible member offline without moving lastSeen or telling anyone (#853)', async () => {
    findMany.mockResolvedValue([
      {
        id: presenceId,
        userId,
        status: 'invisible',
        statusMessage: '',
        preferredStatus: 'invisible',
        preferredStatusMessage: '',
      },
    ]);

    await cleanupStalePresence(prismaClient);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: presenceId, lastHeartbeat: { lt: expect.any(Date) } },
      data: { status: 'offline' },
    });
    expect(pubsub.publish).not.toHaveBeenCalled();
  });

  it('uses a narrow select and preserves missing preferred values before marking presence offline', async () => {
    findMany.mockResolvedValue([
      {
        id: presenceId,
        userId,
        status: 'away',
        statusMessage: 'Back soon',
        preferredStatus: null,
        preferredStatusMessage: null,
      },
    ]);

    await cleanupStalePresence(prismaClient);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        lastHeartbeat: { lt: new Date(now.getTime() - 120000) },
        status: { not: 'offline' },
      },
      select: {
        id: true,
        userId: true,
        status: true,
        statusMessage: true,
        preferredStatus: true,
        preferredStatusMessage: true,
      },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: presenceId, lastHeartbeat: { lt: expect.any(Date) } },
      data: {
        status: 'offline',
        lastSeen: now,
        preferredStatus: 'away',
        preferredStatusMessage: 'Back soon',
      },
    });
    expect(pubsub.publish).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      '[Presence Cleanup] Marked 1 users as offline',
      { count: 1 }
    );
  });

  it('uses an empty preferred message when the current status message is missing', async () => {
    findMany.mockResolvedValue([
      {
        id: presenceId,
        userId,
        status: 'online',
        statusMessage: null,
        preferredStatus: null,
        preferredStatusMessage: null,
      },
    ]);

    await cleanupStalePresence(prismaClient);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: presenceId, lastHeartbeat: { lt: expect.any(Date) } },
      data: {
        status: 'offline',
        lastSeen: now,
        preferredStatus: 'online',
        preferredStatusMessage: '',
      },
    });
  });

  it('does not overwrite preferred values that are already present', async () => {
    findMany.mockResolvedValue([
      {
        id: presenceId,
        userId,
        status: 'away',
        statusMessage: 'Current message',
        preferredStatus: 'dnd',
        preferredStatusMessage: 'Focusing',
      },
    ]);

    await cleanupStalePresence(prismaClient);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: presenceId, lastHeartbeat: { lt: expect.any(Date) } },
      data: {
        status: 'offline',
        lastSeen: now,
      },
    });
  });

  it('skips a member who just sent a heartbeat and still processes the next stale member', async () => {
    const nextId = '60d5ec49ad414d7a8d5464a2';
    findMany.mockResolvedValue([
      { id: presenceId, status: 'away' },
      { id: nextId, status: 'dnd' },
    ]);
    updateMany.mockResolvedValueOnce({ count: 0 });

    await cleanupStalePresence(prismaClient);

    const lastHeartbeat = { lt: new Date(now.getTime() - 120000) };
    expect(updateMany.mock.calls.map(([args]) => args.where)).toEqual([
      { id: presenceId, lastHeartbeat },
      { id: nextId, lastHeartbeat },
    ]);
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(expect.any(String), { count: 1 });
  });

  it('does nothing when no stale presences are found', async () => {
    findMany.mockResolvedValue([]);

    await cleanupStalePresence(prismaClient);

    expect(updateMany).not.toHaveBeenCalled();
    expect(pubsub.publish).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('logs database errors without throwing', async () => {
    findMany.mockRejectedValue(new Error('DB Error'));

    await expect(cleanupStalePresence(prismaClient)).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(
      '[Presence Cleanup] Error: DB Error',
      expect.objectContaining({ stack: expect.any(String) })
    );
  });

  it('logs non-Error failures without throwing', async () => {
    findMany.mockRejectedValue('String Error');

    await expect(cleanupStalePresence(prismaClient)).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(
      '[Presence Cleanup] Error: String Error'
    );
  });

  it('runs immediately and schedules cleanup every 60 seconds', () => {
    findMany.mockResolvedValue([]);
    const intervalSpy = jest.spyOn(global, 'setInterval');

    startPresenceCleanup(prismaClient);

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(intervalSpy).toHaveBeenCalledWith(expect.any(Function), 60000);

    jest.advanceTimersByTime(60000);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith(
      '[Presence Cleanup] Started presence cleanup job'
    );
  });
});
