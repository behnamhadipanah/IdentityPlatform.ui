import { Client } from '@ip/api-client';
import { canProvision, scimBaseUrl, scimClient } from './provisioning-form';

describe('SCIM provisioning', () => {
  const client = {
    id: '1', clientId: 'okta', type: 'confidential', enabled: true, allowedGrantTypes: ['client_credentials'], allowedScopes: ['scim'],
  } as unknown as Client;

  it('builds the base URL from the issuer', () => {
    expect(scimBaseUrl('https://id.example/tenants/a/realms/main')).toBe('https://id.example/tenants/a/realms/main/scim/v2');
  });

  it('needs an enabled confidential client with client credentials and the scim scope', () => {
    expect(canProvision(client)).toBe(true);
    expect(canProvision({ ...client, allowedScopes: ['openid'] })).toBe(false);
    expect(canProvision({ ...client, allowedGrantTypes: ['authorization_code'] })).toBe(false);
    expect(canProvision({ ...client, type: 'public' })).toBe(false);
    expect(canProvision({ ...client, enabled: false })).toBe(false);
  });

  it('registers a client that only gets SCIM tokens', () => {
    expect(scimClient(' entra ')).toEqual(expect.objectContaining({
      clientId: 'entra', type: 'confidential', allowedGrantTypes: ['client_credentials'], allowedScopes: ['scim'],
    }));
  });
});
