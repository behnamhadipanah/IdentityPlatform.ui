import { EMPTY_PROVIDER, formatCertificates, parseCertificates, providerFormValue, suggestAlias, toProviderInput } from './identity-provider-form';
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
    expect(input.type).toBe('oidc');
    expect(input.saml).toBeUndefined();
    expect(input.oidc!.issuer).toBe('https://idp.example');
    expect(input.oidc!.clientId).toBe('web');
    expect(input.oidc!.clientSecret).toBe('s3cret');
    expect(input.oidc!.scopes).toBe('openid profile email');
    expect(input.oidc!.userInfoUrl).toBeNull();
  });

  it('leaves the alias out on update and keeps the secret when the field is empty', () => {
    const input = toProviderInput({ ...value, clientSecret: '' }, false);
    expect('alias' in input).toBe(false);
    expect('type' in input).toBe(false);
    expect('clientSecret' in input.oidc!).toBe(false);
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

  const cert = 'MIIB' + 'A'.repeat(100);

  it('builds a SAML body without OIDC settings', () => {
    const input = toProviderInput(
      {
        ...EMPTY_PROVIDER, type: 'saml', alias: 'okta', samlEntityId: ' http://www.okta.com/x ', samlSingleSignOnUrl: 'https://okta.test/sso',
        samlCertificates: formatCertificates([cert, 'MIIC']), samlNameIdFormat: 'email', samlPrincipalAttribute: ' ', samlEmailAttribute: 'mail',
      },
      true,
    );
    expect(input.type).toBe('saml');
    expect(input.oidc).toBeUndefined();
    expect(input.saml).toMatchObject({
      entityId: 'http://www.okta.com/x', singleSignOnUrl: 'https://okta.test/sso', signingCertificates: [cert, 'MIIC'], metadataUrl: null,
      nameIdFormat: 'email', wantAssertionsSigned: true, principalAttribute: null, emailAttribute: 'mail',
    });
  });

  it('keeps the stored certificates when the field is empty', () => {
    const input = toProviderInput({ ...EMPTY_PROVIDER, type: 'saml', samlCertificates: '  ' }, false);
    expect('signingCertificates' in input.saml!).toBe(false);
  });

  it('reads PEM blocks or blank-line separated base64', () => {
    expect(parseCertificates(formatCertificates([cert]))).toEqual([cert]);
    expect(parseCertificates('AAA\nBBB\n\nCCC\n')).toEqual(['AAABBB', 'CCC']);
    expect(parseCertificates('')).toEqual([]);
  });

  it('fills the SAML fields when editing a SAML provider', () => {
    const provider = {
      alias: 'okta', displayName: 'Okta', enabled: true, hideOnLogin: false, trustEmail: false, syncMode: 'import', displayOrder: 0,
      redirectUri: 'https://ip/broker/okta/endpoint', type: 'saml', id: '1', createdAt: '', updatedAt: '', oidc: null,
      saml: {
        entityId: 'e', singleSignOnUrl: 's', signingCertificates: [cert], metadataUrl: null, metadataRefreshedAt: null, nameIdFormat: 'persistent',
        wantAssertionsSigned: false, principalAttribute: 'uid', usernameAttribute: null, emailAttribute: 'email', firstNameAttribute: 'firstName',
        lastNameAttribute: 'lastName', serviceProviderEntityId: 'https://ip', serviceProviderMetadataUrl: 'https://ip/broker/okta/endpoint/descriptor',
      },
    } satisfies IdentityProvider;
    const form = providerFormValue(provider);
    expect(form.type).toBe('saml');
    expect(form.samlEntityId).toBe('e');
    expect(form.samlPrincipalAttribute).toBe('uid');
    expect(form.samlMetadataUrl).toBe('');
    expect(form.samlWantAssertionsSigned).toBe(false);
    expect(parseCertificates(form.samlCertificates)).toEqual([cert]);
    expect(form.issuer).toBe('');
  });
});
