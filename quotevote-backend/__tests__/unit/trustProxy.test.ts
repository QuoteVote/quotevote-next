import { parseTrustProxy, visitorIp } from '~/data/utils/trustProxy';

describe('parseTrustProxy', () => {
  it.each([
    ['1', 1],
    [' 2 ', 2],
  ])('trusts %p proxies', (value, hops) => {
    expect(parseTrustProxy(value)).toBe(hops);
  });

  it.each([undefined, '', '0', 'true', '-1', '1.5', 'loopback'])('stays off for %p', (value) => {
    expect(parseTrustProxy(value)).toBe(false);
  });
});

describe('visitorIp', () => {
  const req = (trustProxy: unknown, ip = '203.0.113.7') => ({
    ip,
    app: { get: (name: string) => (name === 'trust proxy' ? trustProxy : undefined) },
  });

  it('returns the visitor address when Express trusts the proxy', () => {
    expect(visitorIp(req(1))).toBe('203.0.113.7');
  });

  it.each([false, 0, undefined])('skips the address when trust proxy is %p', (trustProxy) => {
    expect(visitorIp(req(trustProxy))).toBeUndefined();
  });

  it('skips a missing request or address', () => {
    expect(visitorIp(undefined)).toBeUndefined();
    expect(visitorIp(req(1, ''))).toBeUndefined();
  });
});
