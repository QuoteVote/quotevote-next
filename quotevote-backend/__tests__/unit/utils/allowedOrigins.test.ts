import { allowedOrigins } from '~/data/utils/allowedOrigins';

describe('allowedOrigins', () => {
  it('allows only the local site when nothing is set', () => {
    expect(allowedOrigins({})).toEqual(['http://localhost:3000']);
  });

  it('allows CLIENT_URL as its origin', () => {
    expect(allowedOrigins({ CLIENT_URL: 'https://www.example.org/' })).toEqual([
      'https://www.example.org',
    ]);
  });

  it('adds the extra origins after CLIENT_URL, trimmed and without paths', () => {
    expect(
      allowedOrigins({
        CLIENT_URL: 'https://www.example.org',
        CORS_EXTRA_ORIGINS: ' https://beta.example.org/ , https://example.org/some/path',
      })
    ).toEqual(['https://www.example.org', 'https://beta.example.org', 'https://example.org']);
  });

  it('drops empty, invalid and non-http entries, and repeats', () => {
    expect(
      allowedOrigins({
        CLIENT_URL: 'https://www.example.org',
        CORS_EXTRA_ORIGINS:
          ',not a url,ftp://example.org,javascript:alert(1),https://www.example.org,',
      })
    ).toEqual(['https://www.example.org']);
  });

  it('keeps the port', () => {
    expect(allowedOrigins({ CLIENT_URL: 'http://localhost:3002' })).toEqual([
      'http://localhost:3002',
    ]);
  });

  it('reads process.env by default', () => {
    const saved = { ...process.env };
    process.env.CLIENT_URL = 'https://www.example.org';
    process.env.CORS_EXTRA_ORIGINS = 'https://beta.example.org';
    try {
      expect(allowedOrigins()).toEqual(['https://www.example.org', 'https://beta.example.org']);
    } finally {
      process.env = saved;
    }
  });
});
