import { BrokerNameIdFormat, ClientAuthMethod, IdentityProvider, IdentityProviderInput, IdentityProviderType, SyncMode } from '@ip/api-client';
import { msg } from '@ip/shared';

/** NameID formats a SAML identity provider can be asked for. */
export const BROKER_NAME_ID_FORMATS: readonly { value: BrokerNameIdFormat; label: string }[] = [
  { value: 'unspecified', label: msg('Unspecified: the provider chooses') },
  { value: 'email', label: msg('Email address') },
  { value: 'persistent', label: msg('Persistent: a stable opaque ID') },
  { value: 'transient', label: msg('Transient: changes at every sign-in (needs a principal attribute)') },
];

/** Flat values of the identity provider form. */
export interface ProviderFormValue {
  type: IdentityProviderType;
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
  samlEntityId: string;
  samlSingleSignOnUrl: string;
  /** One or more certificates, PEM or base64 DER, separated by blank lines. */
  samlCertificates: string;
  samlMetadataUrl: string;
  samlNameIdFormat: BrokerNameIdFormat;
  samlWantAssertionsSigned: boolean;
  samlPrincipalAttribute: string;
  samlUsernameAttribute: string;
  samlEmailAttribute: string;
  samlFirstNameAttribute: string;
  samlLastNameAttribute: string;
}

export const EMPTY_PROVIDER: ProviderFormValue = {
  type: 'oidc',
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
  samlEntityId: '',
  samlSingleSignOnUrl: '',
  samlCertificates: '',
  samlMetadataUrl: '',
  samlNameIdFormat: 'unspecified',
  samlWantAssertionsSigned: true,
  samlPrincipalAttribute: '',
  samlUsernameAttribute: '',
  samlEmailAttribute: 'email',
  samlFirstNameAttribute: 'firstName',
  samlLastNameAttribute: 'lastName',
};

/** Form values for editing a provider. The secret field starts empty: leaving it empty keeps the stored secret. */
export function providerFormValue(provider: IdentityProvider): ProviderFormValue {
  const value: ProviderFormValue = {
    ...EMPTY_PROVIDER,
    type: provider.type,
    alias: provider.alias,
    displayName: provider.displayName,
    enabled: provider.enabled,
    hideOnLogin: provider.hideOnLogin,
    trustEmail: provider.trustEmail,
    syncMode: provider.syncMode,
    displayOrder: provider.displayOrder,
  };
  const oidc = provider.oidc;
  if (oidc) {
    Object.assign(value, {
      issuer: oidc.issuer,
      authorizationUrl: oidc.authorizationUrl,
      tokenUrl: oidc.tokenUrl,
      jwksUrl: oidc.jwksUrl,
      userInfoUrl: oidc.userInfoUrl ?? '',
      clientId: oidc.clientId,
      clientAuthMethod: oidc.clientAuthMethod,
      scopes: oidc.scopes,
      usernameClaim: oidc.usernameClaim,
    });
  }
  const saml = provider.saml;
  if (saml) {
    Object.assign(value, {
      samlEntityId: saml.entityId,
      samlSingleSignOnUrl: saml.singleSignOnUrl,
      samlCertificates: formatCertificates(saml.signingCertificates),
      samlMetadataUrl: saml.metadataUrl ?? '',
      samlNameIdFormat: saml.nameIdFormat,
      samlWantAssertionsSigned: saml.wantAssertionsSigned,
      samlPrincipalAttribute: saml.principalAttribute ?? '',
      samlUsernameAttribute: saml.usernameAttribute ?? '',
      samlEmailAttribute: saml.emailAttribute,
      samlFirstNameAttribute: saml.firstNameAttribute,
      samlLastNameAttribute: saml.lastNameAttribute,
    });
  }
  return value;
}

/** Request body from the form. On update the alias and type are left out, and an empty secret keeps the stored one. */
export function toProviderInput(value: ProviderFormValue, creating: boolean): IdentityProviderInput {
  const input: IdentityProviderInput = {
    displayName: value.displayName.trim() || value.alias.trim(),
    enabled: value.enabled,
    hideOnLogin: value.hideOnLogin,
    trustEmail: value.trustEmail,
    syncMode: value.syncMode,
    displayOrder: Number(value.displayOrder) || 0,
  };
  if (creating) {
    input.alias = value.alias.trim();
    input.type = value.type;
  }
  if (value.type === 'saml') {
    const certificates = parseCertificates(value.samlCertificates);
    input.saml = {
      entityId: value.samlEntityId.trim(),
      singleSignOnUrl: value.samlSingleSignOnUrl.trim(),
      ...(certificates.length > 0 ? { signingCertificates: certificates } : {}),
      metadataUrl: value.samlMetadataUrl.trim() || null,
      nameIdFormat: value.samlNameIdFormat,
      wantAssertionsSigned: value.samlWantAssertionsSigned,
      principalAttribute: value.samlPrincipalAttribute.trim() || null,
      usernameAttribute: value.samlUsernameAttribute.trim() || null,
      emailAttribute: value.samlEmailAttribute.trim() || null,
      firstNameAttribute: value.samlFirstNameAttribute.trim() || null,
      lastNameAttribute: value.samlLastNameAttribute.trim() || null,
    };
    return input;
  }
  const scopes = value.scopes.split(/[\s,،]+/).filter((s) => s.length > 0);
  input.oidc = {
    issuer: value.issuer.trim(),
    authorizationUrl: value.authorizationUrl.trim(),
    tokenUrl: value.tokenUrl.trim(),
    jwksUrl: value.jwksUrl.trim(),
    userInfoUrl: value.userInfoUrl.trim() || null,
    clientId: value.clientId.trim(),
    clientAuthMethod: value.clientAuthMethod,
    scopes: scopes.join(' '),
    usernameClaim: value.usernameClaim.trim() || 'preferred_username',
  };
  if (value.clientSecret) {
    input.oidc.clientSecret = value.clientSecret;
  }
  return input;
}

/**
 * Certificates from the text area: PEM blocks when there are any, otherwise base64 blocks separated by blank lines.
 * Whitespace inside a certificate is dropped.
 */
export function parseCertificates(text: string): string[] {
  const pem = [...text.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)].map((m) => m[1]);
  const blocks = pem.length > 0 ? pem : text.split(/\n\s*\n/);
  return blocks.map((b) => b.replace(/\s+/g, '')).filter((b) => b.length > 0);
}

/** Stored certificates as PEM blocks for the text area. */
export function formatCertificates(certificates: readonly string[]): string {
  return certificates
    .map((c) => `-----BEGIN CERTIFICATE-----\n${c.match(/.{1,64}/g)?.join('\n') ?? ''}\n-----END CERTIFICATE-----`)
    .join('\n\n');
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
