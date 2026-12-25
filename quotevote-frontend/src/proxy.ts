import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  isGuestReadableRoute,
} from '@/lib/dashboard-routes';
import { clearAuthCookie, resolveJwtSession } from '@/lib/auth/jwtSession';
import { REFRESH_COOKIE_NAME } from '@/lib/auth';
import { requestRefresh } from '@/lib/auth/session';
import { env } from '@/config/env';
import {
  isLegacyPostAddress,
  lookupLegacyPostLink,
  restoreLegacyQuery,
} from '@/lib/legacyPostLink';
import type { RefreshOutcome } from '@/types/login';

// Routes that authenticated users should be redirected away from
const AUTH_ROUTES = ['/auths/login', '/auths/signup', '/auths/request-access', '/auths/forgot-password'];

// Auth sub-routes that remain accessible even when logged in
const AUTH_ALWAYS_ACCESSIBLE = ['/auths/error-page', '/auths/investor-thanks', '/auths/password-reset'];

// The landing page's own route (#87). Visitors without a session get it at `/`, so it can be
// static and rendered on the server; it isn't an address of its own.
const LANDING_ROUTE = '/landing';

// Authenticated route prefixes (require login unless guest-readable)
const PROTECTED_PREFIXES = ['/post', '/profile', '/notifications', '/settings', '/control-panel', '/manage-invites'];

function redirectToLogin(request: NextRequest, pathname: string): NextResponse {
  const loginUrl = new URL('/auths/login', request.url);
  loginUrl.searchParams.set('callbackUrl', pathname);
  const response = NextResponse.redirect(loginUrl);
  clearAuthCookie(response);
  return response;
}

// How long a renewal may hold up a page before the proxy carries on as if the backend were
// down, like the old-link lookup and the server data fetches.
const RENEWAL_TIMEOUT_MS = 3000;

/**
 * A member whose 15-minute sign-in expired while they were away still holds a refresh
 * token. Renew it here, before deciding to redirect to sign-in (#804). Null when there's
 * no refresh cookie, otherwise whether the backend renewed it, refused it or didn't answer.
 */
async function renewFromCookie(request: NextRequest): Promise<RefreshOutcome | null> {
  const refreshToken = request.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!refreshToken) return null;
  return requestRefresh(env.serverUrl, refreshToken, { timeoutMs: RENEWAL_TIMEOUT_MS });
}

/** The new access token from a renewal, or null when there wasn't one. */
function renewedToken(outcome: RefreshOutcome | null): string | null {
  return outcome?.status === 'renewed' ? outcome.data.accessToken ?? null : null;
}

/** Sends the renewed token back as the `qv-token` cookie the client reads. */
function withRenewedToken(response: NextResponse, token: string | null): NextResponse {
  if (token) response.cookies.set('qv-token', token, { path: '/', sameSite: 'lax' });
  return response;
}

// Next.js 16 renamed the `middleware` file convention to `proxy` (same matcher and
// behavior). It runs on the Node.js runtime.
export async function proxy(request: NextRequest) {
  // Quote.Vote has no Server Actions, so a request with a Next-Action header never comes
  // from the app. Scanners send them, and Next.js logs each one as an error with a stack
  // trace. Turn them away here, before Next.js handles them.
  if (request.headers.has('next-action')) {
    return new NextResponse(null, { status: 400 });
  }

  const { pathname } = request.nextUrl;

  if (pathname === LANDING_ROUTE) {
    return NextResponse.redirect(new URL(`/${request.nextUrl.search}`, request.url));
  }

  const token = request.cookies.get('qv-token')?.value;
  let session = await resolveJwtSession(token);

  // `/` is the feed for members and the landing page for visitors (#87). Visitors are served
  // the static landing route at the same address, so its content is in the HTML. A member
  // whose sign-in expired while away is renewed first (#804), so they get their feed.
  if (pathname === '/') {
    const renewal = session.status === 'valid' ? null : await renewFromCookie(request);
    const renewedHome = renewedToken(renewal);
    if (renewedHome) session = await resolveJwtSession(renewedHome);
    if (session.status === 'valid') return withRenewedToken(NextResponse.next(), renewedHome);

    const response = NextResponse.rewrite(
      new URL(`${LANDING_ROUTE}${request.nextUrl.search}`, request.url)
    );
    // Cookies that no longer give a session go, so the next visit doesn't ask the backend again.
    // When the backend didn't answer, the refresh token may still be good, so they stay and the
    // next visit tries again.
    const hasAuthCookie = Boolean(token || request.cookies.get(REFRESH_COOKIE_NAME));
    if (hasAuthCookie && renewal?.status !== 'unavailable') clearAuthCookie(response);
    return response;
  }

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  let renewed: string | null = null;
  if (isProtected && session.status !== 'valid') {
    renewed = renewedToken(await renewFromCookie(request));
    if (renewed) session = await resolveJwtSession(renewed);
  }

  // An old post link that was shared before links were built from the post (#927): ask the
  // backend which post it belongs to, as this viewer, and send them to that post's link.
  // Only `/post/...` paths the backend built are followed, so this never leaves the site.
  const search = restoreLegacyQuery(request.nextUrl.search);
  if (isLegacyPostAddress(pathname, search)) {
    const viewerToken = renewed ?? (session.status === 'valid' ? token : null);
    const link = await lookupLegacyPostLink(env.graphqlEndpoint, `${pathname}${search}`, viewerToken);
    if (link) {
      return withRenewedToken(NextResponse.redirect(new URL(link, request.url), 307), renewed);
    }
  }

  if (isProtected) {
    if (session.status !== 'valid') {
      if (!isGuestReadableRoute(pathname)) {
        return redirectToLogin(request, pathname);
      }

      // Guest-readable route with a bad/expired cookie: clear it and continue.
      if (session.status === 'expired' || session.status === 'invalid') {
        const response = NextResponse.next();
        clearAuthCookie(response);
        return response;
      }

      return NextResponse.next();
    }

    if (pathname.startsWith('/control-panel')) {
      // Only authorize admin from a cryptographically verified token.
      // Without JWT_SECRET, defer to the page + API (never trust unsigned claims).
      if (session.verified && !session.admin) {
        return withRenewedToken(NextResponse.redirect(new URL('/', request.url)), renewed);
      }
    }
    if (renewed) return withRenewedToken(NextResponse.next(), renewed);
  }

  if (pathname.startsWith('/auths')) {
    const isAlwaysAccessible = AUTH_ALWAYS_ACCESSIBLE.some((route) => pathname.startsWith(route));
    const isAuthRoute = AUTH_ROUTES.some((route) => pathname.startsWith(route));

    if (isAuthRoute && !isAlwaysAccessible) {
      if (session.status === 'valid') {
        return NextResponse.redirect(new URL('/', request.url));
      }

      // Expired / invalid / missing cookies must not block the login page.
      if (session.status === 'expired' || session.status === 'invalid') {
        const response = NextResponse.next();
        clearAuthCookie(response);
        return response;
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // `/` and the landing route (#87); the matcher must be literal strings.
    '/',
    '/landing',
    '/post/:path*',
    '/profile/:path*',
    '/notifications/:path*',
    '/settings/:path*',
    '/control-panel/:path*',
    '/manage-invites/:path*',
    '/auths/:path*',
    // Any path, but only when the request carries a Next-Action header (see above).
    { source: '/:path*', has: [{ type: 'header', key: 'next-action' }] },
  ],
};
