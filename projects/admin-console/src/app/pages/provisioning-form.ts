import { Client, RegisterClient } from '@ip/api-client';

/** The scope a client needs in its client_credentials token to call the realm's SCIM API. */
export const SCIM_SCOPE = 'scim';

/** SCIM base URL of a realm. */
export function scimBaseUrl(issuer: string): string {
  return `${issuer}/scim/v2`;
}

/** True when the client can get a token for the SCIM API. */
export function canProvision(client: Client): boolean {
  return client.enabled && client.type === 'confidential' && client.allowedGrantTypes.includes('client_credentials') && client.allowedScopes.includes(SCIM_SCOPE);
}

/** A confidential client that only gets SCIM tokens for itself. */
export function scimClient(clientId: string): RegisterClient {
  return {
    clientId: clientId.trim(),
    type: 'confidential',
    displayName: 'SCIM provisioning',
    allowedGrantTypes: ['client_credentials'],
    allowedScopes: [SCIM_SCOPE],
    redirectUris: [],
  };
}
