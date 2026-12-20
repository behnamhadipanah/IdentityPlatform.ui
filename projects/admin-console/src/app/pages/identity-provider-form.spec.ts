import { EMPTY_PROVIDER, providerFormValue, suggestAlias, toProviderInput } from './identity-provider-form';
import { IdentityProvider } from '@ip/api-client';

describe('identity provider form', () => {
  const value = {
    ...EMPTY_PROVIDER,
    alias: ' corp ',
    displayName: '',
    issuer: ' https://idp.example ',
    authorizationUrl: 'https://idp.example/auth',
    tokenUrl: 'https://idp.example/token',
    jwksUrl: 'https://idp.example/certs',
    clientId: ' web ',
    clientSecret: 's3cret',
    scopes: 'openid, profile  email',
  };

  it('builds a create body with alias, secret and normalised scopes', () => {
    const input = toProviderInput(value, true);
    expect(input.alias).toBe('corp');
    expect(input.displayName).toBe('corp');
    expect(input.oidc.issuer).toBe('https://idp.example');
    expect(input.oidc.clientId).toBe('web');
    expect(input.oidc.clientSecret).toBe('s3cret');
    expect(input.oidc.scopes).toBe('openid profile email');
    expect(input.oidc.userInfoUrl).toBeNull();
  });

  it('leaves the alias out on update and keeps the secret when the field is empty', () => {
    const input = toProviderInput({ ...value, clientSecret: '' }, false);
    expect('alias' in input).toBe(false);
    expect('clientSecret' in input.oidc).toBe(false);
  });

  it('starts editing with an empty secret field', () => {
    const provider = {
      alias: 'corp', displayName: 'Corp', enabled: true, hideOnLogin: false, trustEmail: true, syncMode: 'force', displayOrder: 2,
      redirectUri: 'x', type: 'oidc', id: '1', createdAt: '', updatedAt: '',
      oidc: { issuer: 'i', authorizationUrl: 'a', tokenUrl: 't', jwksUrl: 'k', userInfoUrl: null, clientId: 'c', clientAuthMethod: 'client_secret_post', scopes: 'openid', usernameClaim: 'email', hasClientSecret: true },
    } satisfies IdentityProvider;
    const form = providerFormValue(provider);
    expect(form.clientSecret).toBe('');
    expect(form.userInfoUrl).toBe('');
    expect(form.trustEmail).toBe(true);
  });

  it('suggests an alias from the display name', () => {
    expect(suggestAlias('Corp SSO (Azure)')).toBe('corp-sso-azure');
    expect(suggestAlias('  Google  ')).toBe('google');
  });
});
