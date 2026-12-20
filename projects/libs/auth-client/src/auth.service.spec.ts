import { decodeJwtPayload, safeReturnUrl } from './auth.service';
import { isAccountRequest, isApiRequest } from './auth.interceptor';

describe('safeReturnUrl', () => {
  it('keeps same-app paths', () => {
    expect(safeReturnUrl('/tenants/1?x=2')).toBe('/tenants/1?x=2');
  });

  it.each([undefined, null, '', 'https://evil.example/', '//evil.example/x', 'tenants', '/callback?code=1'])(
    'falls back to / for %s',
    (value) => {
      expect(safeReturnUrl(value)).toBe('/');
    },
  );
});

describe('decodeJwtPayload', () => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  it('reads base64url payloads, including non-ASCII text', () => {
    const payload = { sub: 'u1', name: 'بهنام', roles: ['a'] };
    const json = new TextEncoder().encode(JSON.stringify(payload));
    const base64 = btoa(String.fromCharCode(...json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(decodeJwtPayload(`h.${base64}.s`)).toEqual(payload);
    expect(decodeJwtPayload(`h.${encode({ a: 1 })}.s`)).toEqual({ a: 1 });
  });

  it('returns an empty object for malformed tokens', () => {
    expect(decodeJwtPayload('nope')).toEqual({});
    expect(decodeJwtPayload('a.%%%.c')).toEqual({});
  });
});

describe('isApiRequest', () => {
  it('matches same-origin API paths when no base URL is configured', () => {
    expect(isApiRequest('/api/v1/me', '')).toBe(true);
    expect(isApiRequest('https://other.example/api/v1/me', '')).toBe(false);
  });

  it('matches only the configured API origin and path prefix', () => {
    const base = 'https://id.example.com';
    expect(isApiRequest('https://id.example.com/api/v1/me', base)).toBe(true);
    expect(isApiRequest('https://id.example.com.evil.net/api', base)).toBe(false);
    expect(isApiRequest('https://cdn.example.com/x', base)).toBe(false);
  });
});

describe('isAccountRequest', () => {
  const issuer = 'https://id.example.com/tenants/acme/realms/main';
  it('matches the realm account API only', () => {
    expect(isAccountRequest(issuer + '/account', issuer)).toBe(true);
    expect(isAccountRequest(issuer + '/account/sessions', issuer)).toBe(true);
    expect(isAccountRequest(issuer + '/accounting', issuer)).toBe(false);
    expect(isAccountRequest('https://id.example.com/tenants/acme/realms/other/account', issuer)).toBe(false);
    expect(isAccountRequest(issuer + '/protocol/openid-connect/userinfo', issuer)).toBe(false);
  });
});
