import { slugify } from '~/data/utils/urlSlug';

/** The longest old link the lookup accepts. Real stored links are well under this. */
export const MAX_LEGACY_LINK_LENGTH = 300;

/** The parts of a post a link is built from. `url` is the link stored on the post. */
export interface PostLinkSource {
  _id: string;
  title?: string | null;
  url?: string | null;
}

/** The topic part of a stored `/post/<topic>/...` link, or '' when there isn't one. */
function storedTopic(stored: string | null | undefined): string {
  if (typeof stored !== 'string' || !stored.startsWith('/post/')) return '';
  return stored.slice('/post/'.length).split('/')[0] ?? '';
}

/**
 * The link a post opens at: `/post/<topic>/<title>/<post id>` (#927).
 *
 * Built on every read rather than taken from the stored `url`: older posts stored the raw
 * title (a `?` or a web address in it broke the link) or a short code from the first app in
 * place of the id. Topic and title go through `slugify`, so both are only letters, digits
 * and `-`, and the post page loads the post by the id at the end. The stored value is left
 * as it is; `legacyPostLink` still matches it for old links that were shared.
 */
export function buildPostLink(post: PostLinkSource): string {
  const topic = slugify(storedTopic(post.url), 'topic');
  const title = slugify(post.title ?? '', 'post');
  return `/post/${topic}/${title}/${post._id}`;
}

/**
 * The stored values an old link can match, or null when it can't be one.
 *
 * Only `/post/...` strings up to `MAX_LEGACY_LINK_LENGTH` are accepted. Besides the link as
 * given, it tries the decoded form (old links held spaces, `:` and other characters a
 * browser encodes) and both without a trailing slash. Every value is matched exactly,
 * never as a pattern.
 */
export function legacyLinkCandidates(input: unknown): string[] | null {
  if (typeof input !== 'string') return null;
  if (input.length === 0 || input.length > MAX_LEGACY_LINK_LENGTH) return null;
  if (!input.startsWith('/post/')) return null;

  const candidates = new Set<string>([input]);
  try {
    candidates.add(decodeURIComponent(input));
  } catch {
    // A malformed escape: only the link as given can match.
  }
  for (const value of [...candidates]) {
    const trimmed = value.replace(/\/+$/, '');
    if (trimmed.length > '/post/'.length) candidates.add(trimmed);
  }
  return [...candidates];
}

/**
 * The post id an old link ends with, if any. Links with the raw title in them still end
 * with the real id: `...living-in?/<id>`, or `.../https:/www.goodfire.ai/<id>` once the
 * browser has collapsed the `//`. Those can't match the stored link exactly any more, but
 * the id at the end is enough.
 */
export function trailingPostId(link: string): string | null {
  const match = /(?:^|[/?])([a-f0-9]{24})\/?$/i.exec(link);
  return match ? match[1].toLowerCase() : null;
}
