/**
 * Old post links (#927).
 *
 * Posts made with the first app stored links that don't open them: the raw title in the
 * link (a `?` cuts the id off into the query string, a web address adds extra parts), or a
 * 6-character code where the post id goes. The backend now builds every post's link, and
 * this lets links that were already shared still reach their post.
 */

const OBJECT_ID = /^[a-f0-9]{24}$/i;
/** The first app ended links with `nanoid(6)`. */
const SHORT_CODE = /^[A-Za-z0-9_-]{6}$/;
/** The only kind of address a lookup may redirect to: `/post/<topic>/<title>/<id>`. */
const POST_LINK = /^\/post\/[^/\\?#\s]+\/[^/\\?#\s]+\/[a-f0-9]{24}$/i;

export const LEGACY_LINK_LOOKUP_TIMEOUT_MS = 3000;

const LEGACY_POST_LINK_QUERY = "query LegacyPostLink($url: String!) { legacyPostLink(url: $url) }";

/**
 * The query string as the link had it. Next.js re-encodes the query, so the `?/<id>` an old
 * link ends with arrives as `?%2F<id>=`; undo that so the link can be matched again.
 */
export function restoreLegacyQuery(search: string): string {
  if (!search) return "";
  let decoded = search;
  try {
    decoded = decodeURIComponent(search);
  } catch {
    return search;
  }
  // A query with no `=` in the original comes back as one key with an empty value.
  return decoded.includes("/") &&
    decoded.endsWith("=") &&
    decoded.indexOf("=") === decoded.length - 1
    ? decoded.slice(0, -1)
    : decoded;
}

/**
 * Whether `/post/...` looks like an old link, so it's worth asking the backend about.
 * Every other address, including a normal post link, is left to the page without a lookup.
 */
export function isLegacyPostAddress(pathname: string, search: string): boolean {
  if (!pathname.startsWith("/post/")) return false;
  const parts = pathname.slice("/post/".length).split("/");
  const isPostLink = parts.length === 3 && parts.every(Boolean) && OBJECT_ID.test(parts[2]);
  if (isPostLink) return false;
  // A `?` in the title moved the rest of the link, id included, into the query string.
  if (search.includes("/")) return true;
  // A web address in the title (`https://x//<id>`) adds parts, or empty ones.
  if (parts.length > 3 || (parts.length === 3 && parts.some((p) => !p))) return true;
  // A short code from the first app where the id goes.
  return parts.length === 3 && SHORT_CODE.test(parts[2]);
}

/** Whether a value is a `/post/<topic>/<title>/<id>` path on this site, and nothing else. */
export function isPostLink(value: unknown): value is string {
  return typeof value === "string" && POST_LINK.test(value);
}

/**
 * Asks the backend which post an old link belongs to. Returns that post's link only if it
 * is a plain `/post/...` path on this site, otherwise null, also on any error or timeout.
 * The member's token goes along, so a post they can't open gives null like no match.
 */
export async function lookupLegacyPostLink(
  graphqlEndpoint: string,
  address: string,
  token: string | null | undefined
): Promise<string | null> {
  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(graphqlEndpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ query: LEGACY_POST_LINK_QUERY, variables: { url: address } }),
      cache: "no-store",
      signal: AbortSignal.timeout(LEGACY_LINK_LOOKUP_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { legacyPostLink?: unknown } | null };
    const link = body?.data?.legacyPostLink;
    return isPostLink(link) ? link : null;
  } catch {
    return null;
  }
}
