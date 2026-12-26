/**
 * acceptTerms and termsStatus (#723).
 */
import { Prisma } from '@prisma/client';
import { termsResolver, termsStatusFor } from '~/data/resolvers/termsResolver';
import { CURRENT_TERMS_HASH, CURRENT_TERMS_VERSION } from '~/data/utils/termsPolicy';
import type { GraphQLContext } from '~/types/graphql';

const userId = '507f1f77bcf86cd799439011';

function contextWith(upsert = jest.fn().mockResolvedValue({ id: 'acc' }), signedIn = true) {
  return {
    user: signedIn ? { _id: userId } : null,
    prisma: { termsAcceptance: { upsert, findFirst: jest.fn().mockResolvedValue(null) } },
  } as unknown as GraphQLContext;
}

describe('acceptTerms (#723)', () => {
  it('records the current version with the server hash, under reacceptance', async () => {
    const upsert = jest.fn().mockResolvedValue({ id: 'acc' });
    const status = await termsResolver.Mutation.acceptTerms(
      null,
      { termsVersion: CURRENT_TERMS_VERSION },
      contextWith(upsert)
    );

    expect(upsert).toHaveBeenCalledWith({
      where: { userId_termsVersion: { userId, termsVersion: CURRENT_TERMS_VERSION } },
      create: {
        userId,
        termsVersion: CURRENT_TERMS_VERSION,
        termsHash: CURRENT_TERMS_HASH,
        source: 'reacceptance',
      },
      update: {},
    });
    expect(status).toMatchObject({ currentVersion: CURRENT_TERMS_VERSION, accepted: true });
  });

  it('refuses a version that is not the current one, without writing', async () => {
    const upsert = jest.fn();
    await expect(
      termsResolver.Mutation.acceptTerms(null, { termsVersion: '2020-01-01' }, contextWith(upsert))
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('treats two accepts at once as one', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });
    await expect(
      termsResolver.Mutation.acceptTerms(
        null,
        { termsVersion: CURRENT_TERMS_VERSION },
        contextWith(jest.fn().mockRejectedValue(conflict))
      )
    ).resolves.toMatchObject({ accepted: true });
  });

  it('needs a signed-in member', async () => {
    await expect(
      termsResolver.Mutation.acceptTerms(
        null,
        { termsVersion: CURRENT_TERMS_VERSION },
        contextWith(undefined, false)
      )
    ).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
  });
});

describe('termsStatus (#723)', () => {
  it('reports the coming re-acceptance, and accepted until it takes effect', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-25T12:00:00Z') });
    try {
      await expect(termsResolver.Query.termsStatus(null, {}, contextWith())).resolves.toEqual({
        currentVersion: CURRENT_TERMS_VERSION,
        requiredVersion: '2026-12-25',
        effectiveFrom: new Date('2027-01-24T12:00:00Z'),
        accepted: true,
        noticePending: true,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('reports accepted while no re-acceptance is set', async () => {
    await expect(termsStatusFor(contextWith(), userId, null)).resolves.toEqual({
      currentVersion: CURRENT_TERMS_VERSION,
      requiredVersion: null,
      effectiveFrom: null,
      accepted: true,
      noticePending: false,
    });
  });

  it('reports not accepted once a re-acceptance is in force', async () => {
    const policy = { version: CURRENT_TERMS_VERSION, effectiveFrom: new Date('2027-01-01') };
    await expect(
      termsStatusFor(contextWith(), userId, policy, new Date('2027-01-02'))
    ).resolves.toMatchObject({
      requiredVersion: CURRENT_TERMS_VERSION,
      accepted: false,
      noticePending: true,
    });
  });

  it('clears the notice once the member has accepted, before the date too', async () => {
    const context = contextWith();
    const findFirst = (context.prisma.termsAcceptance as unknown as { findFirst: jest.Mock })
      .findFirst;
    findFirst.mockResolvedValue({ id: 'acc' });
    const policy = { version: CURRENT_TERMS_VERSION, effectiveFrom: new Date('2027-01-24') };
    await expect(
      termsStatusFor(context, userId, policy, new Date('2026-12-25'))
    ).resolves.toMatchObject({ accepted: true, noticePending: false });
    expect(findFirst).toHaveBeenCalledWith({
      where: { userId, termsVersion: { gte: CURRENT_TERMS_VERSION } },
      select: { id: true },
    });
  });
});
