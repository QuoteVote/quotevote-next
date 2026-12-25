/**
 * Terms re-acceptance (#723): who is asked, when, and what they may still do.
 */
import { enforceTermsAcceptance, TERMS_ACCEPTANCE_REQUIRED } from '~/data/utils/termsAcceptance';
import { activeTermsReacceptance, TERMS_REACCEPTANCE } from '~/data/utils/termsPolicy';

const userId = '507f1f77bcf86cd799439011';
const policy = { version: '2026-12-01', effectiveFrom: new Date('2027-01-01T00:00:00Z') };
const afterEffective = new Date('2027-01-02T00:00:00Z');
const beforeEffective = new Date('2026-12-15T00:00:00Z');
const FEED = '{ posts { entities { _id } } }';

function prismaWith(acceptedVersions: string[]) {
  return {
    termsAcceptance: {
      findFirst: jest.fn(({ where }: { where: { termsVersion: { gte: string } } }) =>
        Promise.resolve(
          acceptedVersions.some((v) => v >= where.termsVersion.gte) ? { id: 'acc' } : null
        )
      ),
    },
  };
}

const enforce = (
  prisma: ReturnType<typeof prismaWith>,
  queries: unknown[],
  now = afterEffective,
  id: string | null = userId
) => enforceTermsAcceptance(prisma as never, id, queries, policy, now);

describe('Terms re-acceptance (#723)', () => {
  it('asks members to accept the 2026-12-25 Terms from January 24, 2027', () => {
    expect(TERMS_REACCEPTANCE).toEqual({
      version: '2026-12-25',
      effectiveFrom: new Date('2027-01-24T12:00:00Z'),
    });
    expect(
      activeTermsReacceptance(TERMS_REACCEPTANCE, new Date('2027-01-24T11:59:59Z'))
    ).toBeNull();
    expect(activeTermsReacceptance(TERMS_REACCEPTANCE, new Date('2027-01-24T12:00:00Z'))).toBe(
      TERMS_REACCEPTANCE
    );
  });

  it('asks nobody before then, with the configured policy', async () => {
    const prisma = prismaWith([]);
    await expect(
      enforceTermsAcceptance(
        prisma as never,
        userId,
        [FEED],
        undefined,
        new Date('2026-12-25T12:00:00Z')
      )
    ).resolves.toBeUndefined();
    expect(prisma.termsAcceptance.findFirst).not.toHaveBeenCalled();
  });

  it('from then, asks members who only accepted older Terms, not those on the new ones', async () => {
    const after = new Date('2027-01-25T00:00:00Z');
    await expect(
      enforceTermsAcceptance(prismaWith(['2026-10-15']) as never, userId, [FEED], undefined, after)
    ).rejects.toMatchObject({ extensions: { code: TERMS_ACCEPTANCE_REQUIRED } });
    await expect(
      enforceTermsAcceptance(prismaWith([]) as never, userId, [FEED], undefined, after)
    ).rejects.toMatchObject({ extensions: { code: TERMS_ACCEPTANCE_REQUIRED } });
    await expect(
      enforceTermsAcceptance(prismaWith(['2026-12-25']) as never, userId, [FEED], undefined, after)
    ).resolves.toBeUndefined();
  });

  it('asks nobody while no re-acceptance is set', async () => {
    const prisma = prismaWith([]);
    await expect(
      enforceTermsAcceptance(prisma as never, userId, [FEED], null, afterEffective)
    ).resolves.toBeUndefined();
    expect(prisma.termsAcceptance.findFirst).not.toHaveBeenCalled();
  });

  it('changes nothing before the effective date', async () => {
    const prisma = prismaWith([]);
    await expect(enforce(prisma, [FEED], beforeEffective)).resolves.toBeUndefined();
    expect(prisma.termsAcceptance.findFirst).not.toHaveBeenCalled();
    expect(activeTermsReacceptance(policy, beforeEffective)).toBeNull();
  });

  it('refuses any other request from a member who has not accepted', async () => {
    await expect(enforce(prismaWith([]), [FEED])).rejects.toMatchObject({
      extensions: { code: TERMS_ACCEPTANCE_REQUIRED },
    });
    await expect(enforce(prismaWith(['2026-10-15']), [FEED])).rejects.toMatchObject({
      extensions: { code: TERMS_ACCEPTANCE_REQUIRED },
    });
  });

  it('lets a member who accepted the required version, or a later one, through', async () => {
    await expect(enforce(prismaWith(['2026-12-01']), [FEED])).resolves.toBeUndefined();
    // An editorial change after it bumps the version without asking again.
    await expect(enforce(prismaWith(['2027-02-10']), [FEED])).resolves.toBeUndefined();
  });

  it('still lets the member check where they stand and accept', async () => {
    const prisma = prismaWith([]);
    await expect(enforce(prisma, ['{ termsStatus { accepted } }'])).resolves.toBeUndefined();
    await expect(
      enforce(prisma, ['mutation { acceptTerms(termsVersion: "2026-12-01") { accepted } }'])
    ).resolves.toBeUndefined();
    expect(prisma.termsAcceptance.findFirst).not.toHaveBeenCalled();
  });

  it('does not let an allowed field carry another one through', async () => {
    await expect(
      enforce(prismaWith([]), ['{ termsStatus { accepted } posts { entities { _id } } }'])
    ).rejects.toMatchObject({ extensions: { code: TERMS_ACCEPTANCE_REQUIRED } });
    await expect(
      enforce(prismaWith([]), ['{ termsStatus { accepted } }', FEED])
    ).rejects.toMatchObject({ extensions: { code: TERMS_ACCEPTANCE_REQUIRED } });
    await expect(enforce(prismaWith([]), ['not graphql {'])).rejects.toMatchObject({
      extensions: { code: TERMS_ACCEPTANCE_REQUIRED },
    });
  });

  it('leaves guests alone', async () => {
    const prisma = prismaWith([]);
    await expect(enforce(prisma, [FEED], afterEffective, null)).resolves.toBeUndefined();
    expect(prisma.termsAcceptance.findFirst).not.toHaveBeenCalled();
  });
});
