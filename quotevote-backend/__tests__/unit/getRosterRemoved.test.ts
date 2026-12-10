/**
 * `getRoster` was an unused query that still read rosters through Mongoose (#851). The
 * buddy list is served by `getBuddyList` on Prisma, so the old query is gone and a
 * request for it fails validation before any resolver runs.
 */
import { graphql } from 'graphql';
import { schema } from '~/data/schema';

describe('getRoster is not in the API (#851)', () => {
  it('has no getRoster query', () => {
    expect(Object.keys(schema.getQueryType()?.getFields() ?? {})).not.toContain('getRoster');
  });

  it('refuses a getRoster request', async () => {
    const result = await graphql({
      schema,
      source: '{ getRoster { _id buddyId } }',
      contextValue: { userId: '507f1f77bcf86cd799439011' },
    });

    expect(result.data).toBeUndefined();
    expect(result.errors?.[0]?.message).toMatch(/Cannot query field "getRoster"/);
  });

  it('keeps the buddy list query', () => {
    expect(Object.keys(schema.getQueryType()?.getFields() ?? {})).toContain('getBuddyList');
  });
});
