/**
 * The site addresses the API accepts browser requests from.
 *
 * CLIENT_URL is always first: it is also the address emails link to. CORS_EXTRA_ORIGINS adds
 * more, separated by commas, for a site served at two addresses while it moves from one to the
 * other. Each entry is reduced to its origin (scheme, host and port); entries that aren't
 * http(s) addresses are dropped.
 */
const DEFAULT_CLIENT_URL = 'http://localhost:3000';

const toOrigin = (value: string): string | null => {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
};

export function allowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const entries = [
    env.CLIENT_URL || DEFAULT_CLIENT_URL,
    ...(env.CORS_EXTRA_ORIGINS ?? '').split(','),
  ];
  const origins = entries.flatMap((entry) => {
    const origin = entry.trim() ? toOrigin(entry) : null;
    return origin ? [origin] : [];
  });
  return [...new Set(origins)];
}
