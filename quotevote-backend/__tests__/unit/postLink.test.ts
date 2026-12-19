process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';

import { graphql } from 'graphql';
import { schema } from '~/data/schema';
import {
  buildPostLink,
  legacyLinkCandidates,
  MAX_LEGACY_LINK_LENGTH,
  trailingPostId,
} from '~/data/utils/postLink';
import { checkRateLimit } from '~/data/utils/rateLimiter';

jest.mock('~/data/utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

jest.mock('~/data/utils/rateLimiter', () => ({
  ...jest.requireActual('~/data/utils/rateLimiter'),
  checkRateLimit: jest.fn().mockResolvedValue(true),
}));

jest.mock('~/data/resolvers/utils/posts', () => ({
  ...jest.requireActual('~/data/resolvers/utils/posts'),
  attachPostDetail: jest.fn(async (_prisma: unknown, post: Record<string, unknown>) => ({
    ...post,
    _id: post.id,
  })),
}));

// #927: older posts stored links that don't open them. Links are now built from the post,
// and old links that were shared are matched against the stored value.

const postId = '687876a4b049060026d0256b';

describe('buildPostLink (#927)', () => {
  const link = (title: string | null, url: string | null = '/post/hot-takes/x/WA9t4_') =>
    buildPostLink({ _id: postId, title, url });

  it.each([
    ['Not a Nicholas Winding Refn fan', '/post/hot-takes/not-a-nicholas-winding-refn-fan/'],
    [
      'What makes a neighborhood worth living in?',
      '/post/hot-takes/what-makes-a-neighborhood-worth-living-in/',
    ],
    ['https://www.goodfire.ai/', '/post/hot-takes/https-www-goodfire-ai/'],
    ['50% off #deals & more / today', '/post/hot-takes/50-off-deals-more-today/'],
    ["“Quoted” \\ 'single'", '/post/hot-takes/quoted-single/'],
    ['  padded  ', '/post/hot-takes/padded/'],
    ['Привет мир', '/post/hot-takes/привет-мир/'],
    ['Votes 🗳️ matter', '/post/hot-takes/votes-matter/'],
    ['/.', '/post/hot-takes/post/'],
    ['', '/post/hot-takes/post/'],
    [null, '/post/hot-takes/post/'],
  ])('builds a working link for the title %j', (title, prefix) => {
    expect(link(title)).toBe(`${prefix}${postId}`);
  });

  it('ends with the post id, so the short code in an old link is never used', () => {
    expect(link('Title')).toMatch(new RegExp(`/${postId}$`));
    expect(link('Title')).not.toContain('WA9t4_');
  });

  it('keeps a long title in one path segment', () => {
    const built = link('word '.repeat(200));
    expect(built.split('/')).toHaveLength(5);
  });

  it('cleans the topic too, and falls back when the stored link has none', () => {
    expect(link('T', '/post/Odd Topic?!/t/1')).toBe(`/post/odd-topic/t/${postId}`);
    expect(link('T', null)).toBe(`/post/topic/t/${postId}`);
    expect(link('T', '')).toBe(`/post/topic/t/${postId}`);
    expect(link('T', 'https://evil.example/post/x')).toBe(`/post/topic/t/${postId}`);
  });

  it('gives the same link as before for a post whose stored link is already clean', () => {
    const stored = `/post/housing/turning-empty-offices-into-homes/${postId}`;
    expect(
      buildPostLink({ _id: postId, title: 'Turning empty offices into homes', url: stored })
    ).toBe(stored);
  });

  it('only ever builds a relative /post/ path with three clean parts', () => {
    for (const title of ['//evil.com', '\\\\evil.com', 'javascript:alert(1)', '../../admin']) {
      const built = link(title, '//evil.com/post/x');
      expect(built).toMatch(/^\/post\/[\p{L}\p{N}-]+\/[\p{L}\p{N}-]+\/[a-f0-9]{24}$/u);
    }
  });
});

describe('legacyLinkCandidates (#927)', () => {
  it('rejects anything that is not a /post/ string within the limit', () => {
    expect(legacyLinkCandidates(undefined)).toBeNull();
    expect(legacyLinkCandidates(42)).toBeNull();
    expect(legacyLinkCandidates({ $ne: null })).toBeNull();
    expect(legacyLinkCandidates('')).toBeNull();
    expect(legacyLinkCandidates('/profile/x')).toBeNull();
    expect(legacyLinkCandidates('https://quote.vote/post/x/y/z')).toBeNull();
    expect(legacyLinkCandidates(`/post/${'a'.repeat(MAX_LEGACY_LINK_LENGTH)}`)).toBeNull();
  });

  it('adds the decoded form and the form without a trailing slash', () => {
    expect(legacyLinkCandidates('/post/tag/not%20a%20fan/WA9t4_/')).toEqual([
      '/post/tag/not%20a%20fan/WA9t4_/',
      '/post/tag/not a fan/WA9t4_/',
      '/post/tag/not%20a%20fan/WA9t4_',
      '/post/tag/not a fan/WA9t4_',
    ]);
  });

  it('decodes characters a browser encodes in an old link, such as :', () => {
    expect(legacyLinkCandidates('/post/qa/smoke%3A-sundays%3F/WA9t4_')).toContain(
      '/post/qa/smoke:-sundays?/WA9t4_'
    );
  });

  it('keeps a malformed escape as given', () => {
    expect(legacyLinkCandidates('/post/tag/100%/WA9t4_')).toEqual(['/post/tag/100%/WA9t4_']);
  });
});

describe('trailingPostId (#927)', () => {
  const id = '6aa5daac654f650027857754';

  it.each([
    [`/post/neighborhood/worth-living-in?/${id}`],
    [`/post/singularity/https:/www.goodfire.ai/${id}`],
    [`/post/tech//${id}/`],
    [`/post/a/b/${id.toUpperCase()}`],
  ])('finds the id at the end of %s', (link) => {
    expect(trailingPostId(link)).toBe(id);
  });

  it.each([['/post/a/b/WA9t4_'], [`/post/a/b/x${id}`], [`/post/a/${id}/more`], ['/post/a/b']])(
    'finds nothing in %s',
    (link) => {
      expect(trailingPostId(link)).toBeNull();
    }
  );
});

describe('Post.url and legacyPostLink (#927)', () => {
  const stored = '/post/singularity/https://www.goodfire.ai//68f80c41e1ca530026dcc664';
  const record = {
    id: postId,
    userId: '60d5ec49ad414d7a8d5464a1',
    title: 'https://www.goodfire.ai/',
    url: stored,
    deleted: false,
  };

  type Viewer = { _id: string; admin: boolean } | null;

  function run(source: string, prisma: unknown, user: Viewer = null, variables = {}) {
    return graphql({
      schema,
      source,
      variableValues: variables,
      contextValue: {
        user,
        userId: user?._id ?? null,
        prisma,
        req: { ip: '203.0.113.9', headers: {}, app: { get: () => 1 } },
      },
    });
  }

  beforeEach(() => jest.mocked(checkRateLimit).mockClear());

  it('returns the built link from Post.url, not the stored one', async () => {
    const prisma = { post: { findUnique: jest.fn().mockResolvedValue(record) } };
    const result = await run(`{ post(postId: "${postId}") { url } }`, prisma);
    expect(result.errors).toBeUndefined();
    expect((result.data as { post: { url: string } }).post.url).toBe(
      `/post/singularity/https-www-goodfire-ai/${postId}`
    );
  });

  const LOOKUP = 'query($url: String!) { legacyPostLink(url: $url) }';

  function lookupPrisma(found: typeof record | null) {
    return {
      post: {
        findFirst: jest.fn().mockResolvedValue(found ? { id: found.id } : null),
        findUnique: jest.fn().mockResolvedValue(found),
      },
    };
  }

  it('turns an old shared link into the post link', async () => {
    const prisma = lookupPrisma(record);
    const result = await run(LOOKUP, prisma, null, { url: stored });
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      legacyPostLink: `/post/singularity/https-www-goodfire-ai/${postId}`,
    });
  });

  it('matches the stored link exactly, with no pattern', async () => {
    const prisma = lookupPrisma(null);
    await run(LOOKUP, prisma, null, { url: '/post/a.*/(b)+/[c]?' });
    const where = prisma.post.findFirst.mock.calls[0][0].where;
    expect(where).toEqual({ url: { in: ['/post/a.*/(b)+/[c]?'] } });
    expect(JSON.stringify(where)).not.toMatch(/contains|regex|startsWith|mode/);
  });

  it('falls back to the id at the end when the stored link no longer matches', async () => {
    const prisma = lookupPrisma(null);
    prisma.post.findUnique.mockResolvedValue(record);
    const result = await run(LOOKUP, prisma, null, {
      url: `/post/singularity/https:/www.goodfire.ai/${postId}`,
    });
    expect(result.data).toEqual({
      legacyPostLink: `/post/singularity/https-www-goodfire-ai/${postId}`,
    });
    expect(prisma.post.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: postId } })
    );
  });

  it('applies the same rules on the id fallback: a deleted post gives null', async () => {
    const prisma = lookupPrisma(null);
    prisma.post.findUnique.mockResolvedValue({ ...record, deleted: true });
    const result = await run(LOOKUP, prisma, null, { url: `/post/x/y?/${postId}` });
    expect(result.data).toEqual({ legacyPostLink: null });
  });

  it('gives null for a link that matches nothing', async () => {
    const result = await run(LOOKUP, lookupPrisma(null), null, { url: '/post/x/y/AAAAAA' });
    expect(result.data).toEqual({ legacyPostLink: null });
  });

  it('gives the same null for a deleted post as for no match', async () => {
    const prisma = lookupPrisma({ ...record, deleted: true });
    const result = await run(LOOKUP, prisma, null, { url: stored });
    expect(result.data).toEqual({ legacyPostLink: null });
  });

  it('rejects long or non-/post/ input before touching the database or the limit', async () => {
    for (const url of [`/post/${'a'.repeat(400)}`, '/elsewhere', '//evil.com/post/x']) {
      const prisma = lookupPrisma(record);
      const result = await run(LOOKUP, prisma, null, { url });
      expect(result.data).toEqual({ legacyPostLink: null });
      expect(prisma.post.findFirst).not.toHaveBeenCalled();
    }
    expect(checkRateLimit).not.toHaveBeenCalled();
  });

  it('rate limits by member when signed in and by address when signed out', async () => {
    await run(LOOKUP, lookupPrisma(record), { _id: 'member1', admin: false }, { url: stored });
    expect(checkRateLimit).toHaveBeenLastCalledWith(
      expect.anything(),
      'member1',
      'legacyPostLink',
      30,
      60_000
    );
    await run(LOOKUP, lookupPrisma(record), null, { url: stored });
    expect(checkRateLimit).toHaveBeenLastCalledWith(
      expect.anything(),
      'ip:203.0.113.9',
      'legacyPostLink',
      30,
      60_000
    );
  });

  it('stops at the limit without looking the link up', async () => {
    jest.mocked(checkRateLimit).mockRejectedValueOnce(new Error('Rate limit exceeded'));
    const prisma = lookupPrisma(record);
    const result = await run(LOOKUP, prisma, null, { url: stored });
    expect(result.errors?.[0]?.message).toMatch(/rate limit/i);
    expect(prisma.post.findFirst).not.toHaveBeenCalled();
  });
});
