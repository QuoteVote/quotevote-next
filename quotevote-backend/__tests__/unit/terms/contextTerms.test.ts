/**
 * A direct request is refused at the request context once a re-acceptance is in force
 * (#723), whatever the client shows.
 */
import type { Request, Response } from 'express';
import { createHttpContext } from '~/context';
import * as auth from '~/data/utils/authentication';

jest.mock('~/data/utils/authentication');
jest.mock('~/data/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('~/data/utils/termsPolicy', () => ({
  ...jest.requireActual('~/data/utils/termsPolicy'),
  TERMS_REACCEPTANCE: { version: '2026-12-01', effectiveFrom: new Date('2026-01-01') },
}));

const userId = '507f1f77bcf86cd799439011';

function prismaFor(accepted: boolean) {
  return {
    user: {
      findUnique: jest.fn().mockResolvedValue({
        id: userId,
        username: 'member',
        email: 'member@example.com',
        accountStatus: 'active',
        followingIds: [],
        followerIds: [],
      }),
    },
    termsAcceptance: {
      findFirst: jest.fn().mockResolvedValue(accepted ? { id: 'acc' } : null),
    },
  };
}

const request = (query: string, prisma: ReturnType<typeof prismaFor>) =>
  createHttpContext(
    {
      req: { headers: { authorization: 'Bearer token' }, body: { query }, query: {} } as unknown as Request,
      res: {} as Response,
    },
    { prisma: prisma as never }
  );

beforeEach(() => {
  (auth.verifyToken as jest.Mock).mockResolvedValue({ userId });
});

describe('Terms re-acceptance at the request context (#723)', () => {
  it('refuses a direct request from a member who has not accepted', async () => {
    await expect(
      request('mutation { addPost(post: {}) { _id } }', prismaFor(false))
    ).rejects.toMatchObject({ extensions: { code: 'TERMS_ACCEPTANCE_REQUIRED' } });
  });

  it('lets the same member accept', async () => {
    const context = await request(
      'mutation { acceptTerms(termsVersion: "2026-12-01") { accepted } }',
      prismaFor(false)
    );
    expect(context.userId).toBe(userId);
  });

  it('lets a member who accepted through', async () => {
    const context = await request('mutation { addPost(post: {}) { _id } }', prismaFor(true));
    expect(context.userId).toBe(userId);
  });
});
