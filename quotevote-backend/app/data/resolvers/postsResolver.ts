import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';
import { ActivityEventTypeValues } from '~/data/utils/constants';
import { POST_RECORD_SELECT } from '~/data/utils/postPrismaMapper';
import { TAG_RECORD_SELECT } from '~/data/utils/tagPrismaMapper';
import { parseSearchQuery } from '../utils/parseSearchQuery';
import { escapeRegExp, isObjectId } from './utils/common';
import { createdRange } from '~/data/utils/dateRange';
import type { GraphQLContext, PostDetail, PostQueryArgs } from '~/types/graphql';
import { attachPostDetail, attachPostRelations, updateTrending } from './utils/posts';
import { addUserToPostRoom } from './utils/messages';
import { logActivity } from './utils/activities';
import { POST_TITLE_MAX_LENGTH, validateAddPostContent } from './utils/postInput';
import { logger } from '~/data/utils/logger';
import { hasRole, requireRole } from '~/data/utils/requireRole';
import { recordStaffAction } from '~/data/utils/staffActions';
import { slugify } from '~/data/utils/urlSlug';
import {
  buildPostLink,
  legacyLinkCandidates,
  trailingPostId,
  type PostLinkSource,
} from '~/data/utils/postLink';
import { checkRateLimit } from '~/data/utils/rateLimiter';
import { visitorIp } from '~/data/utils/trustProxy';
import type * as Common from '~/types/common';

function requireUserId(context: GraphQLContext): string {
  if (!context.user?._id) {
    throw new GraphQLError('Authentication required', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  return context.user._id.toString();
}

/**
 * Whether a post has a report from someone other than `staffId` (#839), so a moderator
 * can't report a post and then remove it on their own report. `reportPost` adds to
 * `reported` and `reportedBy` together, so a `reported` count above the list's length
 * comes from older reports with no reporter recorded, and those still count.
 */
function reportedByOthers(
  post: { reported: number | null; reportedBy: string[] },
  staffId: string
): boolean {
  const reporters = Array.isArray(post.reportedBy) ? post.reportedBy : [];
  if (reporters.some((id) => id !== staffId)) return true;
  return (post.reported ?? 0) > reporters.length;
}

/**
 * Whether a staff member may remove someone else's post (#616): admins any post,
 * moderators a post someone else reported, unless its author is staff.
 */
async function mayRemoveOthersPost(
  context: GraphQLContext,
  staffId: string,
  post: { userId: string; reported: number | null; reportedBy: string[] }
): Promise<boolean> {
  if (hasRole(context.user, 'admin')) return true;
  if (!hasRole(context.user, 'moderator')) return false;
  if (!reportedByOthers(post, staffId)) return false;

  const author = await context.prisma.user.findUnique({
    where: { id: post.userId },
    select: { isAdmin: true, isModerator: true, isInviteApprover: true },
  });
  return !(author?.isAdmin || author?.isModerator || author?.isInviteApprover);
}

function assertActorMatches(actorId: string, userId: string, action: string): void {
  if (actorId !== userId) {
    throw new GraphQLError(`Not authorized to ${action} on behalf of another user`, {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

function toggleUserOnList(list: string[], userId: string, remove?: boolean | null): string[] {
  if (remove) {
    return list.filter((id) => id !== userId);
  }
  return list.includes(userId) ? list : [...list, userId];
}

function buildPostUrl(tagUrl: string | null | undefined, title: string, postId: string): string {
  const slug = slugify(title, 'post');
  return `/post${tagUrl ?? ''}/${slug}/${postId}`;
}

async function returnPostEntity(
  prisma: GraphQLContext['prisma'],
  postId: string
): Promise<Common.Post> {
  const updatedPost = await prisma.post.findUniqueOrThrow({
    where: { id: postId },
    select: POST_RECORD_SELECT,
  });
  const [entity] = await attachPostRelations(prisma, [updatedPost]);
  return entity;
}

/**
 * Build a Prisma where/orderBy from PostQueryArgs.
 *
 * Supports:
 *  - `@username`  → filter posts by the user's id
 *  - `#hashtag`   → case-insensitive contains on `title` and `text`, then a
 *    `#tag\\b` boundary check so `#foo` does not match `#foobar`
 *    (Prisma Mongo has no regex operator)
 *  - plain text   → case-insensitive contains on `title` and `text`, ordered
 *    by `created`. Mongo `$text` / `textScore` ranking is not available
 *    through Prisma (same tradeoff as user search).
 *  - date range, interactions, userId, tagId, approved filters
 */
async function buildPostQuery(
  args: PostQueryArgs,
  prisma: GraphQLContext['prisma'],
  followingIds: readonly string[] = []
): Promise<{
  where: Prisma.PostWhereInput;
  orderBy: Prisma.PostOrderByWithRelationInput[];
  earlyEmpty: boolean;
  hashtags: readonly string[];
}> {
  const where: Prisma.PostWhereInput = { deleted: { not: true } };
  let orderBy: Prisma.PostOrderByWithRelationInput[] = [{ created: 'desc' }];
  const andConditions: Prisma.PostWhereInput[] = [];

  const searchKey = args.searchKey?.trim() ?? '';
  let hashtags: readonly string[] = [];

  if (searchKey) {
    const parsed = parseSearchQuery(searchKey);

    if (parsed.usernames.length > 0) {
      const userDocs = await prisma.user.findMany({
        where: {
          OR: parsed.usernames.map((username) => ({
            username: { equals: username, mode: 'insensitive' },
          })),
        },
        select: { id: true },
      });

      if (userDocs.length === 0) {
        return { where, orderBy, earlyEmpty: true, hashtags };
      }

      const userIds = userDocs.map((u) => u.id);
      where.userId = userIds.length === 1 ? userIds[0] : { in: userIds };
    }

    if (parsed.hashtags.length > 0) {
      hashtags = parsed.hashtags;
      for (const tag of parsed.hashtags) {
        andConditions.push({
          OR: [
            { title: { contains: `#${tag}`, mode: 'insensitive' } },
            { text: { contains: `#${tag}`, mode: 'insensitive' } },
          ],
        });
      }
    }

    if (parsed.textQuery) {
      andConditions.push({
        OR: [
          // `contains` is a regex on MongoDB, so the text is escaped (#880).
          { title: { contains: escapeRegExp(parsed.textQuery), mode: 'insensitive' } },
          { text: { contains: escapeRegExp(parsed.textQuery), mode: 'insensitive' } },
        ],
      });
    }
  }

  if (args.startDateRange || args.endDateRange) {
    // A date-only end covers the whole day (#882).
    where.created = createdRange(args.startDateRange, args.endDateRange);
  }

  if (args.userId) {
    if (!isObjectId(args.userId)) {
      throw new GraphQLError('Invalid userId format', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    where.userId = args.userId;
  }

  if (args.tagId) {
    if (!isObjectId(args.tagId)) {
      throw new GraphQLError('Invalid tagId format', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    where.tagId = args.tagId;
  }

  if (args.approved !== undefined) {
    where.approved = args.approved ? { gt: 0 } : null;
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  if (args.sortOrder === 'asc') {
    orderBy = [{ created: 'asc' }];
  } else if (args.sortOrder === 'desc') {
    orderBy = [{ created: 'desc' }];
  }

  if (args.interactions) {
    orderBy = [{ dayPoints: 'desc' }, { created: 'desc' }];
  }

  // Following filter: only posts from users the signed-in user follows.
  if (args.friendsOnly) {
    if (followingIds.length === 0) {
      return { where, orderBy, earlyEmpty: true, hashtags };
    }
    andConditions.push({ userId: { in: [...followingIds] } });
    where.AND = andConditions;
  }

  return { where, orderBy, earlyEmpty: false, hashtags };
}

/** Prisma `contains` cannot express `#tag\\b`, so apply the boundary after the query. */
function matchesHashtagBoundary(title: string, text: string, tag: string): boolean {
  const pattern = new RegExp(`#${escapeRegExp(tag)}\\b`, 'i');
  return pattern.test(title) || pattern.test(text);
}

/** The most posts one `posts` or `topPosts` request returns; a larger `limit` is clamped (#838). */
export const MAX_POSTS_LIMIT = 100;
/** How many posts a `#hashtag` search reads per batch, and at most in all (#838). */
export const HASHTAG_SCAN_BATCH = 200;
export const HASHTAG_SCAN_MAX = 2000;

/**
 * A `#hashtag` search: Prisma's `contains` matches a superset of `#tag\\b`, so posts are read
 * in batches, in feed order, and checked against the word boundary in code. The scan stops
 * when the posts run out or after HASHTAG_SCAN_MAX posts, so one request reads a bounded
 * number of posts. The total counts the matches among the posts read.
 */
async function scanHashtagPosts(
  prisma: GraphQLContext['prisma'],
  where: Prisma.PostWhereInput,
  orderBy: Prisma.PostOrderByWithRelationInput[],
  hashtags: readonly string[],
  offset: number,
  limit: number
): Promise<{
  page: Prisma.PostGetPayload<{ select: typeof POST_RECORD_SELECT }>[];
  total: number;
}> {
  const page: Prisma.PostGetPayload<{ select: typeof POST_RECORD_SELECT }>[] = [];
  let total = 0;
  for (let read = 0; read < HASHTAG_SCAN_MAX; read += HASHTAG_SCAN_BATCH) {
    const batch = await prisma.post.findMany({
      where,
      orderBy,
      skip: read,
      take: Math.min(HASHTAG_SCAN_BATCH, HASHTAG_SCAN_MAX - read),
      select: POST_RECORD_SELECT,
    });
    for (const post of batch) {
      if (!hashtags.every((tag) => matchesHashtagBoundary(post.title, post.text, tag))) continue;
      if (total >= offset && page.length < limit) page.push(post);
      total += 1;
    }
    if (batch.length < HASHTAG_SCAN_BATCH) break;
  }
  return { page, total };
}

/** A post as the field resolvers below receive it. */
type PostParent = {
  reported?: number | null;
  reportedBy?: string[] | null;
  bookmarkedBy?: string[] | null;
};

/**
 * Who reported a post is for moderators and admins (#748). Anyone else sees only
 * whether they reported it themselves, so reporters can't be singled out.
 */
function visibleReporters(post: PostParent, context: GraphQLContext): string[] {
  const reporters = Array.isArray(post.reportedBy) ? post.reportedBy : [];
  if (hasRole(context.user, 'moderator')) return reporters;
  const viewerId = context.user?._id?.toString();
  return viewerId && reporters.includes(viewerId) ? [viewerId] : [];
}

/**
 * Bookmarks are private (#855): a member sees only whether they bookmarked the post
 * themselves, so who saved a post can't be traced back to their profile.
 */
function visibleBookmarks(post: PostParent, context: GraphQLContext): string[] {
  const viewerId = context.user?._id?.toString();
  const bookmarks = Array.isArray(post.bookmarkedBy) ? post.bookmarkedBy : [];
  return viewerId && bookmarks.includes(viewerId) ? [viewerId] : [];
}

/** How many members reported a post. Older posts may only have one of the two fields. */
function reportCount(post: PostParent): number {
  const listed = Array.isArray(post.reportedBy) ? post.reportedBy.length : 0;
  return Math.max(post.reported ?? 0, listed);
}

/** How many old-link lookups one member, or one address when signed out, gets a minute. */
export const LEGACY_LINK_LOOKUPS_PER_MINUTE = 30;

export const postsResolver = {
  Post: {
    // Built from the post instead of read from the stored link, so every post opens (#927).
    url: (post: PostLinkSource): string => buildPostLink(post),
    reportedBy: (post: PostParent, _args: unknown, context: GraphQLContext): string[] =>
      visibleReporters(post, context),
    reportCount: (post: PostParent): number => reportCount(post),
    bookmarkedBy: (post: PostParent, _args: unknown, context: GraphQLContext): string[] =>
      visibleBookmarks(post, context),
  },
  // The post summary on chat rooms carries the same link.
  PostDetails: {
    url: (post: PostLinkSource): string => buildPostLink(post),
  },
  Query: {
    posts: async (
      _parent: unknown,
      args: PostQueryArgs,
      context: GraphQLContext
    ): Promise<Common.PaginatedResult<Common.Post>> => {
      const limit = Math.min(Math.max(args.limit ?? 15, 0), MAX_POSTS_LIMIT);
      const offset = Math.max(args.offset ?? 0, 0);

      const { where, orderBy, earlyEmpty, hashtags } = await buildPostQuery(
        args,
        context.prisma,
        context.user?._followingId ?? []
      );

      if (earlyEmpty) {
        return {
          entities: [],
          pagination: { total_count: 0, limit, offset },
        };
      }

      // `contains` is a superset of `#tag\\b`. Filter before paging so `#foo`
      // does not return `#foobar` and limit/offset still describe that set.
      if (hashtags.length > 0) {
        const { page, total } = await scanHashtagPosts(
          context.prisma,
          where,
          orderBy,
          hashtags,
          offset,
          limit
        );

        if (page.length === 0) {
          return {
            entities: [],
            pagination: { total_count: total, limit, offset },
          };
        }

        const entities = await attachPostRelations(context.prisma, page);

        return {
          entities,
          pagination: { total_count: total, limit, offset },
        };
      }

      const [totalPosts, posts] = await Promise.all([
        context.prisma.post.count({ where }),
        context.prisma.post.findMany({
          where,
          orderBy,
          skip: offset,
          take: limit,
          select: POST_RECORD_SELECT,
        }),
      ]);

      if (posts.length === 0) {
        return {
          entities: [],
          pagination: { total_count: totalPosts, limit, offset },
        };
      }

      const entities = await attachPostRelations(context.prisma, posts);

      return {
        entities,
        pagination: { total_count: totalPosts, limit, offset },
      };
    },

    // The schema keeps `topPosts` as an alias for `posts`.
    topPosts: (
      parent: unknown,
      args: PostQueryArgs,
      context: GraphQLContext
    ): Promise<Common.PaginatedResult<Common.Post>> =>
      postsResolver.Query.posts(parent, args, context),

    // Like legacy, a deleted or unknown post returns null rather than an error.
    post: async (
      _parent: unknown,
      args: { postId: string },
      context: GraphQLContext
    ): Promise<PostDetail | null> => {
      if (!isObjectId(args.postId)) return null;

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: POST_RECORD_SELECT,
      });
      if (!post || post.deleted === true) return null;

      return attachPostDetail(context.prisma, post);
    },

    /**
     * The link an old, already shared post link should open, or null (#927).
     *
     * Old links are recognised by the link stored on the post, matched exactly (never as a
     * pattern). A link that no longer matches but still ends with a post id (the browser
     * collapsed its `//`, or a `?` moved the id into the query) falls back to that id. The
     * post is then opened through `post`, so the same rules apply as opening it by id, and a
     * post the viewer can't open gives the same null as a link that matches nothing.
     */
    legacyPostLink: async (
      _parent: unknown,
      args: { url: string },
      context: GraphQLContext
    ): Promise<string | null> => {
      const candidates = legacyLinkCandidates(args.url);
      if (!candidates) return null;

      const userId = context.user?._id?.toString();
      const ip = userId ? undefined : visitorIp(context.req);
      const key = userId ?? (ip ? `ip:${ip}` : null);
      if (key) {
        await checkRateLimit(
          context.prisma,
          key,
          'legacyPostLink',
          LEGACY_LINK_LOOKUPS_PER_MINUTE,
          60_000
        );
      }

      const match = await context.prisma.post.findFirst({
        where: { url: { in: candidates } },
        select: { id: true },
      });
      const postId = match?.id ?? trailingPostId(candidates[candidates.length - 1]);
      if (!postId) return null;

      const post = await postsResolver.Query.post(null, { postId }, context);
      return post ? buildPostLink(post) : null;
    },
  },
  Mutation: {
    addPost: async (
      _parent: unknown,
      args: { post: Common.PostInput },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      const actorId = requireUserId(context);
      const { post } = args;

      if (!post?.title?.trim() || !post?.text?.trim()) {
        throw new GraphQLError('Post title and text are required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const tagId = post.tagId ?? post.groupId;
      if (!tagId || !isObjectId(tagId)) {
        throw new GraphQLError('Valid groupId or tagId is required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      // Prefer the session user; reject spoofed authors (hardening vs legacy).
      if (post.userId && isObjectId(post.userId) && post.userId !== actorId) {
        throw new GraphQLError('Not authorized to create a post as another user', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      // addPost checks: title and content length, body links, citation URL, attribution length.
      const title = post.title.trim();
      if (title.length > POST_TITLE_MAX_LENGTH) {
        throw new GraphQLError(`Title can be at most ${POST_TITLE_MAX_LENGTH} characters`, {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      const { text, citationUrl, attribution } = validateAddPostContent({
        text: post.text,
        citationUrl: post.citationUrl,
        attribution: post.attribution,
      });

      const tag = await context.prisma.tag.findUnique({
        where: { id: tagId },
        select: TAG_RECORD_SELECT,
      });
      if (!tag) {
        throw new GraphQLError('Tag not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      const created = await context.prisma.post.create({
        data: {
          userId: actorId,
          tagId,
          title,
          text,
          url: '',
          citationUrl,
          attribution,
          // MongoDB leaves an unset list field absent. Write it so every new post has the array
          // from the start (reportPost also tolerates posts that don't).
          reportedBy: [],
          created: new Date(),
          pointTimestamp: new Date(),
        },
        select: { id: true },
      });

      const url = buildPostUrl(tag.url, title, created.id);

      let messageRoomId: string | undefined;
      try {
        const room = await addUserToPostRoom(context.prisma, created.id, actorId);
        messageRoomId = room.id;
      } catch (err) {
        logger.warn('addPost: failed to create post message room', {
          postId: created.id,
          userId: actorId,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      await context.prisma.post.update({
        where: { id: created.id },
        data: {
          url,
          ...(messageRoomId ? { messageRoomId } : {}),
        },
        select: { id: true },
      });

      await logActivity(
        context.prisma,
        ActivityEventTypeValues.POSTED,
        { userId: actorId, postId: created.id },
        title
      );

      return returnPostEntity(context.prisma, created.id);
    },

    deletePost: async (
      _parent: unknown,
      args: { postId: string },
      context: GraphQLContext
    ): Promise<{ _id: string }> => {
      const userId = requireUserId(context);

      if (!isObjectId(args.postId)) {
        return { _id: args.postId };
      }

      const existing = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { id: true, userId: true, deleted: true, reported: true, reportedBy: true },
      });
      if (!existing) {
        return { _id: args.postId };
      }

      const isAuthor = existing.userId === userId;
      if (!isAuthor && !(await mayRemoveOthersPost(context, userId, existing))) {
        throw new GraphQLError('Not authorized to delete this post', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      if (!existing.deleted) {
        await context.prisma.post.update({
          where: { id: args.postId },
          data: { deleted: true },
          select: { id: true },
        });
        // Removing someone else's post is a staff decision. The author is the
        // target, so the log shows whose post it was; the post id goes in the detail.
        if (!isAuthor) {
          await recordStaffAction(
            context,
            'content_removed',
            existing.userId,
            `post ${args.postId}`
          );
        }
      }

      return { _id: args.postId };
    },

    approvePost: async (
      _parent: unknown,
      args: { postId: string; userId: string; remove?: boolean | null },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      const actorId = requireUserId(context);

      if (!args.postId || !args.userId) {
        throw new GraphQLError('Post ID and User ID are required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      if (!isObjectId(args.postId) || !isObjectId(args.userId)) {
        throw new GraphQLError('Invalid ID format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      assertActorMatches(actorId, args.userId, 'approve');

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { deleted: true, approvedBy: true, rejectedBy: true },
      });
      if (!post || post.deleted) {
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      await context.prisma.post.update({
        where: { id: args.postId },
        data: {
          approvedBy: toggleUserOnList(post.approvedBy ?? [], args.userId, args.remove),
          rejectedBy: (post.rejectedBy ?? []).filter((id) => id !== args.userId),
        },
        select: { id: true },
      });

      return returnPostEntity(context.prisma, args.postId);
    },

    rejectPost: async (
      _parent: unknown,
      args: { postId: string; userId: string; remove?: boolean | null },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      const actorId = requireUserId(context);

      if (!args.postId || !args.userId) {
        throw new GraphQLError('Post ID and User ID are required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      if (!isObjectId(args.postId) || !isObjectId(args.userId)) {
        throw new GraphQLError('Invalid ID format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      assertActorMatches(actorId, args.userId, 'reject');

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { deleted: true, approvedBy: true, rejectedBy: true },
      });
      if (!post || post.deleted) {
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      await context.prisma.post.update({
        where: { id: args.postId },
        data: {
          rejectedBy: toggleUserOnList(post.rejectedBy ?? [], args.userId, args.remove),
          approvedBy: (post.approvedBy ?? []).filter((id) => id !== args.userId),
        },
        select: { id: true },
      });

      return returnPostEntity(context.prisma, args.postId);
    },

    updatePostBookmark: async (
      _parent: unknown,
      args: { postId: string; userId: string },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      const actorId = requireUserId(context);

      if (!args.postId || !args.userId) {
        throw new GraphQLError('Post ID and User ID are required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      if (!isObjectId(args.postId) || !isObjectId(args.userId)) {
        throw new GraphQLError('Invalid ID format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      assertActorMatches(actorId, args.userId, 'bookmark');

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { deleted: true, bookmarkedBy: true, dayPoints: true },
      });
      if (!post || post.deleted) {
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      const bookmarkedBy = post.bookmarkedBy ?? [];
      const alreadyBookmarked = bookmarkedBy.includes(args.userId);

      if (alreadyBookmarked) {
        await context.prisma.post.update({
          where: { id: args.postId },
          data: {
            bookmarkedBy: bookmarkedBy.filter((id) => id !== args.userId),
            dayPoints: Math.max((post.dayPoints ?? 0) - 1, 0),
          },
          select: { id: true },
        });
      } else {
        await context.prisma.post.update({
          where: { id: args.postId },
          data: { bookmarkedBy: [...bookmarkedBy, args.userId] },
          select: { id: true },
        });
        await updateTrending(context.prisma, args.postId);
      }

      return returnPostEntity(context.prisma, args.postId);
    },

    updateFeaturedSlot: async (
      _parent: unknown,
      args: { postId: string; featuredSlot?: number | null },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      requireRole(context, 'admin');

      if (!args.postId || !isObjectId(args.postId)) {
        throw new GraphQLError('Invalid postId', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const slot = args.featuredSlot ?? null;
      if (slot !== null && (slot < 1 || slot > 12 || !Number.isInteger(slot))) {
        throw new GraphQLError('featuredSlot must be between 1 and 12', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { deleted: true },
      });
      if (!post || post.deleted) {
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      // A freed slot removes the field instead of setting it to null (#964). The posts
      // collection has a unique, sparse index on featuredSlot from legacy: sparse skips
      // posts without the field, but a stored null counts as a value, so a second post
      // set to null fails with a duplicate key error.
      const clearSlot = { unset: true } as const;

      if (slot !== null) {
        // Application-enforced exclusivity (Prisma has no unique on featuredSlot).
        await context.prisma.post.updateMany({
          where: { featuredSlot: slot },
          data: { featuredSlot: clearSlot },
        });
      }

      await context.prisma.post.update({
        where: { id: args.postId },
        data: { featuredSlot: slot === null ? clearSlot : slot },
        select: { id: true },
      });

      return returnPostEntity(context.prisma, args.postId);
    },

    toggleVoting: async (
      _parent: unknown,
      args: { postId: string },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      const userId = requireUserId(context);
      const isAdmin = context.user?.admin === true;

      if (!args.postId || !isObjectId(args.postId)) {
        throw new GraphQLError('Invalid postId', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { userId: true, deleted: true, enableVoting: true },
      });
      if (!post || post.deleted) {
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      if (post.userId !== userId && !isAdmin) {
        throw new GraphQLError('Not authorized to toggle voting on this post', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      await context.prisma.post.update({
        where: { id: args.postId },
        data: { enableVoting: !post.enableVoting },
        select: { id: true },
      });

      return returnPostEntity(context.prisma, args.postId);
    },

    reportPost: async (
      _parent: unknown,
      args: { postId: string; userId: string },
      context: GraphQLContext
    ): Promise<Common.Post> => {
      if (!context?.user?._id) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      if (!args.postId || !args.userId) {
        throw new GraphQLError('Post ID and User ID are required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (!isObjectId(args.postId) || !isObjectId(args.userId)) {
        throw new GraphQLError('Invalid ID format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const actorId = context.user._id.toString();
      if (actorId !== args.userId) {
        throw new GraphQLError('Not authorized to report on behalf of another user', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      const post = await context.prisma.post.findUnique({
        where: { id: args.postId },
        select: { userId: true, deleted: true },
      });
      if (!post || post.deleted) {
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      if (post.userId === args.userId) {
        throw new GraphQLError('Cannot report your own post', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      // One atomic MongoDB update does both the duplicate check and the write, so concurrent
      // requests from the same user can't double count `reported`. Prisma's list filters cannot
      // match a post whose `reportedBy` field is absent (posts made before `addPost` wrote `[]`,
      // and legacy posts), which turned a valid report into "Post not found". MongoDB's `$ne`
      // does match an absent field, and `$push` / `$inc` create absent fields, so this one
      // update goes through a raw command. The collection name is the Post model's `@@map`.
      const result = (await context.prisma.$runCommandRaw({
        update: 'posts',
        updates: [
          {
            q: { _id: { $oid: args.postId }, reportedBy: { $ne: args.userId } },
            u: {
              $push: { reportedBy: args.userId },
              $inc: { reported: 1 },
              $currentDate: { updatedAt: true },
            },
          },
        ],
      })) as { nModified?: number };
      if (!result.nModified) {
        const latest = await context.prisma.post.findUnique({
          where: { id: args.postId },
          select: { reportedBy: true },
        });
        if (latest?.reportedBy?.includes(args.userId)) {
          throw new GraphQLError('You have already reported this post', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        throw new GraphQLError('Post not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      return returnPostEntity(context.prisma, args.postId);
    },
  },
};
