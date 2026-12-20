import { ClientAuthMethod, IdentityProvider, IdentityProviderInput, SyncMode } from '@ip/api-client';

/** Flat values of the identity provider form. */
export interface ProviderFormValue {
  alias: string;
  displayName: string;
  enabled: boolean;
  hideOnLogin: boolean;
  trustEmail: boolean;
  syncMode: SyncMode;
  displayOrder: number;
  issuer: string;
  authorizationUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  userInfoUrl: string;
  clientId: string;
  clientSecret: string;
  clientAuthMethod: ClientAuthMethod;
  scopes: string;
  usernameClaim: string;
}

export const EMPTY_PROVIDER: ProviderFormValue = {
  alias: '',
  displayName: '',
  enabled: true,
  hideOnLogin: false,
  trustEmail: false,
  syncMode: 'import',
  displayOrder: 0,
  issuer: '',
  authorizationUrl: '',
  tokenUrl: '',
  jwksUrl: '',
  userInfoUrl: '',
  clientId: '',
  clientSecret: '',
  clientAuthMethod: 'client_secret_basic',
  scopes: 'openid profile email',
  usernameClaim: 'preferred_username',
};

/** Form values for editing a provider. The secret field starts empty: leaving it empty keeps the stored secret. */
export function providerFormValue(provider: IdentityProvider): ProviderFormValue {
  return {
    alias: provider.alias,
    displayName: provider.displayName,
    enabled: provider.enabled,
    hideOnLogin: provider.hideOnLogin,
    trustEmail: provider.trustEmail,
    syncMode: provider.syncMode,
    displayOrder: provider.displayOrder,
    issuer: provider.oidc.issuer,
    authorizationUrl: provider.oidc.authorizationUrl,
    tokenUrl: provider.oidc.tokenUrl,
    jwksUrl: provider.oidc.jwksUrl,
    userInfoUrl: provider.oidc.userInfoUrl ?? '',
    clientId: provider.oidc.clientId,
    clientSecret: '',
    clientAuthMethod: provider.oidc.clientAuthMethod,
    scopes: provider.oidc.scopes,
    usernameClaim: provider.oidc.usernameClaim,
  };
}

/** Request body from the form. On update the alias is left out, and an empty secret keeps the stored one. */
export function toProviderInput(value: ProviderFormValue, creating: boolean): IdentityProviderInput {
  const scopes = value.scopes.split(/[\s,]+/).filter((s) => s.length > 0);
  const input: IdentityProviderInput = {
    displayName: value.displayName.trim() || value.alias.trim(),
    enabled: value.enabled,
    hideOnLogin: value.hideOnLogin,
    trustEmail: value.trustEmail,
    syncMode: value.syncMode,
    displayOrder: Number(value.displayOrder) || 0,
    oidc: {
      issuer: value.issuer.trim(),
      authorizationUrl: value.authorizationUrl.trim(),
      tokenUrl: value.tokenUrl.trim(),
      jwksUrl: value.jwksUrl.trim(),
      userInfoUrl: value.userInfoUrl.trim() || null,
      clientId: value.clientId.trim(),
      clientAuthMethod: value.clientAuthMethod,
      scopes: scopes.join(' '),
      usernameClaim: value.usernameClaim.trim() || 'preferred_username',
    },
  };
  if (creating) {
    input.alias = value.alias.trim();
  }
  if (value.clientSecret) {
    input.oidc.clientSecret = value.clientSecret;
  }
  return input;
}

/** A suggested alias from a display name: lowercase letters, digits and '-'. */
export function suggestAlias(displayName: string): string {
  return displayName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}
