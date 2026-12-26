import type { PrismaClient } from '@prisma/client';
import {
  ACTIVITY_REF_SELECT,
  findHiddenActivityIds,
  type ActivityRef,
} from '~/data/resolvers/utils/hiddenActivities';

type Row = { id: string; deleted?: boolean | null };

function mockPrisma(rows: { post?: Row[]; vote?: Row[]; comment?: Row[]; quote?: Row[] } = {}) {
  const model = (list: Row[] = []) => ({ findMany: jest.fn().mockResolvedValue(list) });
  return {
    post: model(rows.post),
    vote: model(rows.vote),
    comment: model(rows.comment),
    quote: model(rows.quote),
  };
}

const asPrisma = (prisma: ReturnType<typeof mockPrisma>) =>
  prisma as unknown as Pick<PrismaClient, 'post' | 'vote' | 'comment' | 'quote'>;

const ref = (overrides: Partial<ActivityRef> & { id: string }): ActivityRef => ({
  postId: 'p1',
  voteId: null,
  commentId: null,
  quoteId: null,
  ...overrides,
});

describe('findHiddenActivityIds', () => {
  it('runs no queries when there are no activities', async () => {
    const prisma = mockPrisma();

    expect(await findHiddenActivityIds(asPrisma(prisma), [])).toEqual([]);
    expect(prisma.post.findMany).not.toHaveBeenCalled();
  });

  it('keeps activities on live posts, including legacy posts with no deleted flag', async () => {
    const prisma = mockPrisma({ post: [{ id: 'p1' }, { id: 'p2', deleted: false }] });

    const hidden = await findHiddenActivityIds(asPrisma(prisma), [
      ref({ id: 'a1', postId: 'p1' }),
      ref({ id: 'a2', postId: 'p2' }),
    ]);

    expect(hidden).toEqual([]);
  });

  it('hides activities on deleted, missing or no post', async () => {
    const prisma = mockPrisma({ post: [{ id: 'p1', deleted: true }] });

    const hidden = await findHiddenActivityIds(asPrisma(prisma), [
      ref({ id: 'a1', postId: 'p1' }),
      ref({ id: 'a2', postId: 'gone' }),
      ref({ id: 'a3', postId: null }),
    ]);

    expect(hidden).toEqual(['a1', 'a2', 'a3']);
  });

  it('hides an undone vote, a deleted comment and a deleted quote on a live post', async () => {
    const prisma = mockPrisma({
      post: [{ id: 'p1' }],
      vote: [{ id: 'v1', deleted: true }, { id: 'v2' }],
      comment: [{ id: 'c1', deleted: true }],
      quote: [{ id: 'q1', deleted: true }],
    });

    const hidden = await findHiddenActivityIds(asPrisma(prisma), [
      ref({ id: 'undone', voteId: 'v1' }),
      ref({ id: 'kept', voteId: 'v2' }),
      ref({ id: 'comment', commentId: 'c1' }),
      ref({ id: 'quote', quoteId: 'q1' }),
      ref({ id: 'missing-quote', quoteId: 'q2' }),
    ]);

    expect(hidden).toEqual(['undone', 'comment', 'quote', 'missing-quote']);
  });

  it('looks up each record once, reading only the id and deleted flag', async () => {
    const prisma = mockPrisma({ post: [{ id: 'p1' }], vote: [{ id: 'v1' }] });

    await findHiddenActivityIds(asPrisma(prisma), [
      ref({ id: 'a1', voteId: 'v1' }),
      ref({ id: 'a2', voteId: 'v1' }),
    ]);

    expect(prisma.post.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['p1'] } },
      select: { id: true, deleted: true },
    });
    expect(prisma.vote.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['v1'] } },
      select: { id: true, deleted: true },
    });
    expect(prisma.comment.findMany).not.toHaveBeenCalled();
    expect(prisma.quote.findMany).not.toHaveBeenCalled();
  });

  it('selects only what decides visibility', () => {
    expect(Object.keys(ACTIVITY_REF_SELECT).sort()).toEqual(
      ['commentId', 'id', 'postId', 'quoteId', 'voteId'].sort()
    );
  });
});
