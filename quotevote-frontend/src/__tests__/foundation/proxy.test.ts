/**
 * Proxy (route gate) + JWT session tests for auth redirect / admin gate behavior.
 *
 * Uses the Node environment so Web Crypto / HMAC verification matches
 * production Edge crypto (jsdom's crypto.subtle is unreliable in CI).
 *
 * @jest-environment node
 */

jest.mock('next/server', () => {
  // Stands in for `new NextResponse(body, init)`; the proxy builds one to turn a request away.
  const NextResponse = jest.fn((_body: unknown, init?: { status?: number }) => ({
    type: 'response',
    status: init?.status,
  }))
  return { NextResponse: Object.assign(NextResponse, {
    redirect: jest.fn((url: { toString: () => string }) => ({
      type: 'redirect',
      url: url.toString(),
      cookies: { set: jest.fn() },
    })),
    next: jest.fn(() => ({
      type: 'next',
      cookies: { set: jest.fn() },
    })),
    rewrite: jest.fn((url: { toString: () => string }) => ({
      type: 'rewrite',
      url: url.toString(),
      cookies: { set: jest.fn() },
    })),
  }) }
})

import { createHmac } from 'crypto'
import { config, proxy } from '@/proxy'
import { NextResponse } from 'next/server'
import { resolveJwtSession } from '@/lib/auth/jwtSession'

function createMockRequest(
  pathname: string,
  tokenValue?: string,
  refreshValue?: string,
  headers: Record<string, string> = {}
) {
  const parsedUrl = new URL(pathname, 'http://localhost:3000')
  const cookies: Record<string, string | undefined> = {
    'qv-token': tokenValue,
    'qv-refresh': refreshValue,
  }
  return {
    nextUrl: {
      pathname: parsedUrl.pathname,
      search: parsedUrl.search,
      searchParams: parsedUrl.searchParams,
    },
    url: parsedUrl.toString(),
    headers: new Headers(headers),
    cookies: {
      get: (name: string) => (cookies[name] ? { value: cookies[name] } : undefined),
    },
  } as unknown as import('next/server').NextRequest
}

function b64urlJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj))
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function b64urlBytes(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

/** Unsigned JWT-shaped token (invalid signature). */
function unsignedToken(payload: Record<string, unknown>): string {
  return `${b64urlJson({ alg: 'none', typ: 'JWT' })}.${b64urlJson(payload)}.x`
}

/** HS256 JWT signed with Node crypto (avoids jose SignJWT jsdom issues). */
function signedToken(payload: Record<string, unknown>, secret: string): string {
  const header = b64urlJson({ alg: 'HS256', typ: 'JWT' })
  const body = b64urlJson(payload)
  const data = `${header}.${body}`
  const sig = createHmac('sha256', secret).update(data).digest()
  return `${data}.${b64urlBytes(sig)}`
}

describe('resolveJwtSession', () => {
  const originalSecret = process.env.JWT_SECRET

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
  })

  it('returns missing for empty token', async () => {
    expect(await resolveJwtSession(undefined)).toEqual({ status: 'missing' })
  })

  it('returns invalid for malformed token', async () => {
    delete process.env.JWT_SECRET
    expect(await resolveJwtSession('not-a-jwt')).toEqual({ status: 'invalid' })
  })

  it('returns expired when payload exp is in the past (no secret)', async () => {
    delete process.env.JWT_SECRET
    const token = unsignedToken({ exp: Math.floor(Date.now() / 1000) - 60, admin: true })
    expect(await resolveJwtSession(token)).toEqual({ status: 'expired' })
  })

  it('never trusts admin without signature verification', async () => {
    delete process.env.JWT_SECRET
    const token = unsignedToken({
      exp: Math.floor(Date.now() / 1000) + 3600,
      admin: true,
    })
    expect(await resolveJwtSession(token)).toEqual({
      status: 'valid',
      admin: false,
      verified: false,
    })
  })

  it('verifies signed tokens when JWT_SECRET is set', async () => {
    process.env.JWT_SECRET = 'test_secret'
    const token = signedToken(
      { admin: true, exp: Math.floor(Date.now() / 1000) + 3600 },
      'test_secret',
    )

    expect(await resolveJwtSession(token)).toEqual({
      status: 'valid',
      admin: true,
      verified: true,
    })
  })

  it('rejects tokens with invalid signature when JWT_SECRET is set', async () => {
    process.env.JWT_SECRET = 'test_secret'
    const token = signedToken(
      { admin: true, exp: Math.floor(Date.now() / 1000) + 3600 },
      'wrong_secret',
    )

    expect(await resolveJwtSession(token)).toEqual({ status: 'invalid' })
  })
})

/** The backend's answer to the old-link lookup (#927). */
function lookupAnswer(link: unknown) {
  return { ok: true, json: async () => ({ data: { legacyPostLink: link } }) } as Response
}

/**
 * A backend that never answers `/auth/refresh`: the fetch only settles when its signal aborts.
 * `AbortSignal.timeout` hands back a signal the test aborts, standing in for the timer.
 */
function hangingRefresh() {
  const controller = new AbortController()
  const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
  global.fetch = jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal
        if (!signal) return // no timeout: this would hang for good
        if (signal.aborted) reject(signal.reason)
        signal.addEventListener('abort', () => reject(signal.reason))
      })
  ) as unknown as typeof fetch
  const timeOut = () => controller.abort(new DOMException('timed out', 'TimeoutError'))
  return { timeout, timeOut }
}

describe('Middleware', () => {
  const originalSecret = process.env.JWT_SECRET
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
    delete process.env.JWT_SECRET
    // No real network: an old-link lookup finds nothing unless a test says otherwise.
    global.fetch = jest.fn().mockResolvedValue(lookupAnswer(null))
  })

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
    global.fetch = originalFetch
  })

  describe('Old post links (#927)', () => {
    const postId = '687876a4b049060026d0256b'
    const built = `/post/hot-takes/not-a-nicholas-winding-refn-fan/${postId}`
    const fetchMock = () => global.fetch as jest.Mock

    function sentAddress(): string {
      const [, init] = fetchMock().mock.calls[0]
      return JSON.parse(init.body).variables.url
    }

    it.each([
      ['a short code where the id goes', '/post/hot-takes/not-a-nicholas-winding-refn-fan/WA9t4_'],
      [
        'a title cut off at ?',
        '/post/neighborhood/what-makes-a-neighborhood-worth-living-in?/6aa5daac654f650027857754',
      ],
      [
        'extra parts from a web address',
        '/post/singularity/https:/www.goodfire.ai//68f80c41e1ca530026dcc664',
      ],
      ['a trailing slash', `/post/hot-takes/title/${postId}/`],
    ])('redirects %s to the post link', async (_kind, address) => {
      fetchMock().mockResolvedValueOnce(lookupAnswer(built))
      const response = await proxy(createMockRequest(address))
      const sent = new URL(address, 'http://localhost:3000')
      expect(sentAddress()).toBe(`${sent.pathname}${sent.search}`)
      expect(response).toMatchObject({ type: 'redirect', url: `http://localhost:3000${built}` })
      expect(NextResponse.redirect).toHaveBeenCalledWith(expect.anything(), 307)
    })

    it('sends the member token, so hidden posts stay hidden', async () => {
      process.env.JWT_SECRET = 'test_secret'
      const token = signedToken({ exp: Math.floor(Date.now() / 1000) + 3600 }, 'test_secret')
      await proxy(createMockRequest('/post/x/y/WA9t4_', token))
      const [, init] = fetchMock().mock.calls[0]
      expect(init.headers.authorization).toBe(`Bearer ${token}`)
    })

    it('leaves the page to show not found when nothing matches', async () => {
      const response = await proxy(createMockRequest('/post/x/y/WA9t4_'))
      expect(fetchMock()).toHaveBeenCalledTimes(1)
      expect(response).toMatchObject({ type: 'next' })
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it.each([
      ['a normal post link', `/post/hot-takes/title/${postId}`],
      ['a topic page path', '/post/hot-takes'],
      ['an unknown last part that is not a short code', '/post/x/y/not-a-code'],
      ['the posts list', '/post'],
    ])('does not look anything up for %s', async (_kind, address) => {
      await proxy(createMockRequest(address))
      expect(fetchMock()).not.toHaveBeenCalled()
    })

    it.each([
      'https://evil.com/post/x/y/687876a4b049060026d0256b',
      '//evil.com/post/x/y/687876a4b049060026d0256b',
      '/\\\\evil.com',
      '/post/x/y/687876a4b049060026d0256b?next=//evil.com',
      '/post/x//687876a4b049060026d0256b',
      '/profile/someone',
      42,
    ])('never follows an answer that is not a plain post link (%s)', async (answer) => {
      fetchMock().mockResolvedValueOnce(lookupAnswer(answer))
      const response = await proxy(createMockRequest('/post/x//evil.com'))
      expect(NextResponse.redirect).not.toHaveBeenCalled()
      expect(response).toMatchObject({ type: 'next' })
    })

    it('stays on the site for addresses that try to point elsewhere', async () => {
      for (const address of ['/post/x//evil.com', '/post/x/%2F%2Fevil.com/WA9t4_']) {
        fetchMock().mockResolvedValueOnce(lookupAnswer(built))
        const response = (await proxy(createMockRequest(address))) as { url?: string }
        expect(response.url).toBe(`http://localhost:3000${built}`)
      }
    })

    it('carries on normally when the lookup fails or times out', async () => {
      fetchMock().mockRejectedValueOnce(new Error('timeout'))
      const response = await proxy(createMockRequest('/post/x/y/WA9t4_'))
      expect(response).toMatchObject({ type: 'next' })
    })
  })

  describe('Protected route gates', () => {
    it('redirects unauthenticated users from /settings to /auths/login', async () => {
      await proxy(createMockRequest('/settings'))
      expect(NextResponse.redirect).toHaveBeenCalled()
      const redirectUrl = (NextResponse.redirect as jest.Mock).mock.calls[0][0] as URL
      expect(redirectUrl.pathname).toBe('/auths/login')
      expect(redirectUrl.searchParams.get('callbackUrl')).toBe('/settings')
    })

    it('redirects unauthenticated users from /notifications to /auths/login', async () => {
      await proxy(createMockRequest('/notifications'))
      expect(NextResponse.redirect).toHaveBeenCalled()
    })

    it('allows unauthenticated users to view public post pages', async () => {
      await proxy(createMockRequest('/post/general/sample-title/abc123'))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('allows unauthenticated users to view public profiles', async () => {
      await proxy(createMockRequest('/profile/testuser'))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('allows users with a non-expired unsigned session through protected routes when secret unset', async () => {
      const token = unsignedToken({ exp: Math.floor(Date.now() / 1000) + 3600 })
      await proxy(createMockRequest('/settings', token))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('redirects expired cookie from /settings to login and clears cookie', async () => {
      const token = unsignedToken({ exp: Math.floor(Date.now() / 1000) - 10 })
      await proxy(createMockRequest('/settings', token))
      expect(NextResponse.redirect).toHaveBeenCalled()
      const res = (NextResponse.redirect as jest.Mock).mock.results[0].value as {
        cookies: { set: jest.Mock }
      }
      expect(res.cookies.set).toHaveBeenCalledWith(
        'qv-token',
        '',
        expect.objectContaining({ maxAge: 0 }),
      )
    })
  })

  describe('Renewing an expired sign-in (#804)', () => {
    const originalFetch = global.fetch
    const expired = () => unsignedToken({ exp: Math.floor(Date.now() / 1000) - 10 })
    const fresh = () => unsignedToken({ exp: Math.floor(Date.now() / 1000) + 900 })

    afterEach(() => {
      global.fetch = originalFetch
    })

    const mockRefresh = (ok: boolean, accessToken?: string, status = ok ? 200 : 401) => {
      global.fetch = jest.fn().mockResolvedValue({
        ok,
        status,
        json: async () => (ok ? { accessToken, refreshToken: 'refresh-1' } : { message: 'no' }),
      }) as unknown as typeof fetch
    }

    it('renews with the refresh cookie instead of redirecting, and sets the new cookie', async () => {
      const renewed = fresh()
      mockRefresh(true, renewed)

      await proxy(createMockRequest('/settings', expired(), 'refresh-1'))

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/auth\/refresh$/),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ refreshToken: 'refresh-1' }) })
      )
      expect(NextResponse.redirect).not.toHaveBeenCalled()
      const res = (NextResponse.next as jest.Mock).mock.results[0].value as {
        cookies: { set: jest.Mock }
      }
      expect(res.cookies.set).toHaveBeenCalledWith(
        'qv-token',
        renewed,
        expect.objectContaining({ path: '/' }),
      )
    })

    it('renews when the token cookie is gone but the refresh cookie remains', async () => {
      mockRefresh(true, fresh())

      await proxy(createMockRequest('/notifications', undefined, 'refresh-1'))

      expect(NextResponse.redirect).not.toHaveBeenCalled()
      expect(NextResponse.next).toHaveBeenCalled()
    })

    it('redirects to sign-in and clears both cookies when renewal is refused', async () => {
      mockRefresh(false)

      await proxy(createMockRequest('/settings', expired(), 'refresh-1'))

      expect(NextResponse.redirect).toHaveBeenCalled()
      const res = (NextResponse.redirect as jest.Mock).mock.results[0].value as {
        cookies: { set: jest.Mock }
      }
      for (const name of ['qv-token', 'qv-refresh']) {
        expect(res.cookies.set).toHaveBeenCalledWith(name, '', expect.objectContaining({ maxAge: 0 }))
      }
    })

    it('does not call the backend for a valid session or without a refresh cookie', async () => {
      global.fetch = jest.fn() as unknown as typeof fetch

      await proxy(createMockRequest('/settings', fresh(), 'refresh-1'))
      await proxy(createMockRequest('/settings', expired()))

      expect(global.fetch).not.toHaveBeenCalled()
    })

    it('gives up on a renewal the backend never answers and sends the member to sign-in', async () => {
      const { timeout, timeOut } = hangingRefresh()
      try {
        const pending = proxy(createMockRequest('/settings', expired(), 'refresh-1'))
        timeOut()
        await pending

        expect(timeout).toHaveBeenCalledWith(3000)
        expect(NextResponse.redirect).toHaveBeenCalled()
        expect(NextResponse.next).not.toHaveBeenCalled()
      } finally {
        timeout.mockRestore()
      }
    })
  })

  describe('Home page: the feed for members, the landing page for visitors (#87)', () => {
    const expired = () => unsignedToken({ exp: Math.floor(Date.now() / 1000) - 10 })
    const fresh = () => unsignedToken({ exp: Math.floor(Date.now() / 1000) + 900 })
    const mockRefresh = (ok: boolean, accessToken?: string, status = ok ? 200 : 401) => {
      global.fetch = jest.fn().mockResolvedValue({
        ok,
        status,
        json: async () => (ok ? { accessToken, refreshToken: 'refresh-1' } : { message: 'no' }),
      }) as unknown as typeof fetch
    }
    const rewritten = () =>
      (NextResponse.rewrite as jest.Mock).mock.results[0].value as {
        url: string
        cookies: { set: jest.Mock }
      }
    const expectCookiesCleared = (res: { cookies: { set: jest.Mock } }) => {
      for (const name of ['qv-token', 'qv-refresh']) {
        expect(res.cookies.set).toHaveBeenCalledWith(name, '', expect.objectContaining({ maxAge: 0 }))
      }
    }

    it('serves visitors the static landing route at /, without asking the backend', async () => {
      global.fetch = jest.fn() as unknown as typeof fetch

      await proxy(createMockRequest('/'))

      expect(rewritten().url).toBe('http://localhost:3000/landing')
      expect(rewritten().cookies.set).not.toHaveBeenCalled()
      expect(NextResponse.next).not.toHaveBeenCalled()
      expect(global.fetch).not.toHaveBeenCalled()
    })

    it("keeps the visitor's search in the address", async () => {
      await proxy(createMockRequest('/?q=housing'))
      expect(rewritten().url).toBe('http://localhost:3000/landing?q=housing')
    })

    it('leaves / to members with a valid sign-in', async () => {
      await proxy(createMockRequest('/', fresh()))

      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.rewrite).not.toHaveBeenCalled()
    })

    it('checks the signature when JWT_SECRET is set', async () => {
      process.env.JWT_SECRET = 'home-secret'
      const exp = Math.floor(Date.now() / 1000) + 900

      await proxy(createMockRequest('/', signedToken({ exp }, 'home-secret')))
      expect(NextResponse.next).toHaveBeenCalledTimes(1)
      expect(NextResponse.rewrite).not.toHaveBeenCalled()

      await proxy(createMockRequest('/', signedToken({ exp }, 'another-secret')))
      expect(rewritten().url).toBe('http://localhost:3000/landing')
    })

    it('renews an expired sign-in and gives the member their feed', async () => {
      const renewed = fresh()
      mockRefresh(true, renewed)

      await proxy(createMockRequest('/', expired(), 'refresh-1'))

      expect(NextResponse.rewrite).not.toHaveBeenCalled()
      const res = (NextResponse.next as jest.Mock).mock.results[0].value as {
        cookies: { set: jest.Mock }
      }
      expect(res.cookies.set).toHaveBeenCalledWith(
        'qv-token',
        renewed,
        expect.objectContaining({ path: '/' }),
      )
    })

    it('shows the landing page and clears the cookies when renewal is refused', async () => {
      mockRefresh(false)

      await proxy(createMockRequest('/', expired(), 'refresh-1'))

      expect(rewritten().url).toBe('http://localhost:3000/landing')
      expectCookiesCleared(rewritten())
    })

    it('shows the landing page but keeps the cookies when the backend fails', async () => {
      mockRefresh(false, undefined, 503)

      await proxy(createMockRequest('/', expired(), 'refresh-1'))

      expect(rewritten().url).toBe('http://localhost:3000/landing')
      expect(rewritten().cookies.set).not.toHaveBeenCalled()
    })

    it('shows the landing page after 3 seconds when the backend never answers, keeping the cookies', async () => {
      const { timeout, timeOut } = hangingRefresh()
      try {
        const pending = proxy(createMockRequest('/', expired(), 'refresh-1'))
        timeOut()
        await pending

        expect(timeout).toHaveBeenCalledWith(3000)
        expect(rewritten().url).toBe('http://localhost:3000/landing')
        expect(rewritten().cookies.set).not.toHaveBeenCalled()
      } finally {
        timeout.mockRestore()
      }
    })

    it.each([
      ['an expired token and no refresh cookie', () => createMockRequest('/', expired())],
      ['a malformed token', () => createMockRequest('/', 'not-a-jwt')],
    ])('shows the landing page and clears the cookies for %s', async (_label, request) => {
      global.fetch = jest.fn() as unknown as typeof fetch

      await proxy(request())

      expect(rewritten().url).toBe('http://localhost:3000/landing')
      expectCookiesCleared(rewritten())
      expect(global.fetch).not.toHaveBeenCalled()
    })

    it('sends /landing itself to /, keeping the search', async () => {
      await proxy(createMockRequest('/landing?q=housing'))

      expect(NextResponse.redirect).toHaveBeenCalledWith(
        expect.objectContaining({ href: 'http://localhost:3000/?q=housing' })
      )
      expect(NextResponse.rewrite).not.toHaveBeenCalled()
    })

    it('runs for / and /landing', () => {
      expect(config.matcher).toEqual(expect.arrayContaining(['/', '/landing']))
    })
  })

  describe('Auth page redirect', () => {
    it('allows login when cookie is expired (does not bounce to /)', async () => {
      const token = unsignedToken({ exp: Math.floor(Date.now() / 1000) - 10 })
      await proxy(createMockRequest('/auths/login', token))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('allows login when cookie is malformed', async () => {
      await proxy(createMockRequest('/auths/login', 'garbage'))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('allows login with no cookie', async () => {
      await proxy(createMockRequest('/auths/login'))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('redirects valid session away from login', async () => {
      const token = unsignedToken({ exp: Math.floor(Date.now() / 1000) + 3600 })
      await proxy(createMockRequest('/auths/login', token))
      expect(NextResponse.redirect).toHaveBeenCalled()
      const redirectUrl = (NextResponse.redirect as jest.Mock).mock.calls[0][0] as URL
      expect(redirectUrl.pathname).toBe('/')
    })

    it('does NOT redirect from /auths/password-reset with a valid session', async () => {
      const token = unsignedToken({ exp: Math.floor(Date.now() / 1000) + 3600 })
      await proxy(createMockRequest('/auths/password-reset', token))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })
  })

  describe('Admin control panel', () => {
    it('does not grant admin from forged unsigned admin claim', async () => {
      process.env.JWT_SECRET = 'test_secret'
      const forged = unsignedToken({
        exp: Math.floor(Date.now() / 1000) + 3600,
        admin: true,
      })
      await proxy(createMockRequest('/control-panel', forged))
      // Invalid signature → treated as invalid → login redirect
      expect(NextResponse.redirect).toHaveBeenCalled()
      const redirectUrl = (NextResponse.redirect as jest.Mock).mock.calls[0][0] as URL
      expect(redirectUrl.pathname).toBe('/auths/login')
    })

    it('allows verified admin tokens through control-panel', async () => {
      process.env.JWT_SECRET = 'test_secret'
      const token = signedToken(
        { admin: true, exp: Math.floor(Date.now() / 1000) + 3600 },
        'test_secret',
      )

      await proxy(createMockRequest('/control-panel', token))
      expect(NextResponse.next).toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
    })

    it('redirects verified non-admin away from control-panel', async () => {
      process.env.JWT_SECRET = 'test_secret'
      const token = signedToken(
        { admin: false, exp: Math.floor(Date.now() / 1000) + 3600 },
        'test_secret',
      )

      await proxy(createMockRequest('/control-panel', token))
      expect(NextResponse.redirect).toHaveBeenCalled()
      const redirectUrl = (NextResponse.redirect as jest.Mock).mock.calls[0][0] as URL
      expect(redirectUrl.pathname).toBe('/')
    })
  })

  describe('Server Action probes', () => {
    const probe = { 'next-action': '3bdec034ec2f2b25721cb7b2fe24d19f8e2e7476' }

    it('turns away a request with a Next-Action header on a public page', async () => {
      const response = await proxy(createMockRequest('/', undefined, undefined, probe))
      expect(response).toEqual({ type: 'response', status: 400 })
      expect(NextResponse.next).not.toHaveBeenCalled()
    })

    it('turns it away even with a valid sign-in, before any session work', async () => {
      process.env.JWT_SECRET = 'test_secret'
      const token = signedToken(
        { admin: true, exp: Math.floor(Date.now() / 1000) + 3600 },
        'test_secret',
      )
      const fetchSpy = jest.spyOn(global, 'fetch')

      const response = await proxy(createMockRequest('/control-panel', token, 'refresh', probe))
      expect(response).toEqual({ type: 'response', status: 400 })
      expect(NextResponse.next).not.toHaveBeenCalled()
      expect(NextResponse.redirect).not.toHaveBeenCalled()
      expect(fetchSpy).not.toHaveBeenCalled()
      fetchSpy.mockRestore()
    })

    it('leaves ordinary requests alone', async () => {
      await proxy(createMockRequest('/auths/login', undefined, undefined, { accept: 'text/html' }))
      expect(NextResponse).not.toHaveBeenCalled()
      expect(NextResponse.next).toHaveBeenCalled()
    })

    it('runs on every path, but only for requests with the header', () => {
      expect(config.matcher).toContainEqual({
        source: '/:path*',
        has: [{ type: 'header', key: 'next-action' }],
      })
    })
  })
})
