import { readContext, safeLocation } from './login-api';

describe('readContext', () => {
  it('reads tenant, realm and only the forwarded OAuth parameters', () => {
    const query = new URLSearchParams('tenant=acme&realm=main&client_id=spa&state=s1&code_challenge=c&evil=1');
    expect(readContext(query, 'auth')).toEqual({ tenant: 'acme', realm: 'main', params: { client_id: 'spa', state: 's1', code_challenge: 'c' } });
  });

  it('keeps only the token on the reset page', () => {
    const query = new URLSearchParams('tenant=acme&realm=main&token=t1&client_id=spa');
    expect(readContext(query, 'reset-password')?.params).toEqual({ token: 't1' });
  });

  it.each(['realm=main', 'tenant=acme', 'tenant=../x&realm=main', 'tenant=acme&realm=a/b'])('refuses %s', (q) => {
    expect(readContext(new URLSearchParams(q), 'auth')).toBeNull();
  });
});

describe('safeLocation', () => {
  it.each([
    ['/tenants/a/realms/b/protocol/openid-connect/auth?x=1', '/tenants/a/realms/b/protocol/openid-connect/auth?x=1'],
    ['https://app.example/cb?code=1', 'https://app.example/cb?code=1'],
    ['http://localhost:4200/callback', 'http://localhost:4200/callback'],
    ['//evil.example/x', null],
    ['javascript:alert(1)', null],
    ['data:text/html,x', null],
  ])('%s → %s', (input, expected) => {
    expect(safeLocation(input)).toBe(expected);
  });
});
