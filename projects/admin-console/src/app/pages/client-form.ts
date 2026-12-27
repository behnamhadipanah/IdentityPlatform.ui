import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { Client, ClientSettings, SamlNameIdFormat } from '@ip/api-client';
import { lines } from '../core/action';
import { msg } from '@ip/shared';

// Client types, shown as words.
// i18n: 'public', 'confidential'

export const UMA_TICKET_GRANT = 'urn:ietf:params:oauth:grant-type:uma-ticket';

export const NAME_ID_FORMATS: readonly { value: SamlNameIdFormat; label: string }[] = [
  { value: 'username', label: msg('Username') },
  { value: 'email', label: msg('Email address') },
  { value: 'persistent', label: msg('Persistent (user ID)') },
  { value: 'transient', label: msg('Transient (new each sign-in)') },
];

export const GRANT_TYPES = ['authorization_code', 'refresh_token', 'client_credentials', UMA_TICKET_GRANT] as const;

/** Form for the editable settings of a client (OpenID Connect or SAML). Lists are one value per line. */
export function clientSettingsForm(fb: NonNullableFormBuilder) {
  return fb.group({
    displayName: ['', Validators.required],
    redirectUris: [''],
    postLogoutRedirectUris: [''],
    allowedOrigins: [''],
    allowedScopes: ['openid profile email'],
    audiences: [''],
    grantAuthorizationCode: [true],
    grantRefreshToken: [true],
    grantClientCredentials: [false],
    grantUmaTicket: [false],
    userAttributeClaims: [''],
    userIdClaim: [''],
    samlNameIdFormat: ['username' as SamlNameIdFormat],
    samlSignResponse: [true],
    samlSignAssertions: [true],
    samlRequireSignedRequests: [false],
    samlSigningCertificate: [''],
    samlSingleLogoutUrl: [''],
  });
}

export type ClientSettingsForm = ReturnType<typeof clientSettingsForm>;

/** The settings to send. A SAML client has no grants, scopes, origins or audiences: only its SAML settings. */
export function toClientSettings(form: ClientSettingsForm, saml = false): ClientSettings {
  const v = form.getRawValue();
  if (saml) {
    return {
      displayName: v.displayName.trim(),
      redirectUris: lines(v.redirectUris),
      userAttributeClaims: lines(v.userAttributeClaims),
      userIdClaim: v.userIdClaim.trim() || null,
      saml: {
        nameIdFormat: v.samlNameIdFormat,
        signResponse: v.samlSignResponse,
        signAssertions: v.samlSignAssertions,
        requireSignedRequests: v.samlRequireSignedRequests,
        signingCertificate: v.samlSigningCertificate.trim() || null,
        singleLogoutUrl: v.samlSingleLogoutUrl.trim() || null,
      },
    };
  }

  const grants: string[] = [];
  if (v.grantAuthorizationCode) grants.push('authorization_code');
  if (v.grantRefreshToken) grants.push('refresh_token');
  if (v.grantClientCredentials) grants.push('client_credentials');
  if (v.grantUmaTicket) grants.push(UMA_TICKET_GRANT);
  return {
    displayName: v.displayName.trim(),
    redirectUris: lines(v.redirectUris),
    postLogoutRedirectUris: lines(v.postLogoutRedirectUris),
    allowedOrigins: lines(v.allowedOrigins),
    allowedScopes: v.allowedScopes.split(/[\s,،]+/).filter(Boolean),
    audiences: lines(v.audiences),
    allowedGrantTypes: grants,
    userAttributeClaims: lines(v.userAttributeClaims),
    userIdClaim: v.userIdClaim.trim() || null,
  };
}

export function fillClientSettings(form: ClientSettingsForm, client: Client): void {
  form.reset({
    displayName: client.displayName,
    redirectUris: client.redirectUris.join('\n'),
    postLogoutRedirectUris: client.postLogoutRedirectUris.join('\n'),
    allowedOrigins: client.allowedOrigins.join('\n'),
    allowedScopes: client.allowedScopes.join(' '),
    audiences: client.audiences.join('\n'),
    grantAuthorizationCode: client.allowedGrantTypes.includes('authorization_code'),
    grantRefreshToken: client.allowedGrantTypes.includes('refresh_token'),
    grantClientCredentials: client.allowedGrantTypes.includes('client_credentials'),
    grantUmaTicket: client.allowedGrantTypes.includes(UMA_TICKET_GRANT),
    userAttributeClaims: client.userAttributeClaims.join('\n'),
    userIdClaim: client.userIdClaim ?? '',
    samlNameIdFormat: client.saml?.nameIdFormat ?? 'username',
    samlSignResponse: client.saml?.signResponse ?? true,
    samlSignAssertions: client.saml?.signAssertions ?? true,
    samlRequireSignedRequests: client.saml?.requireSignedRequests ?? false,
    samlSigningCertificate: client.saml?.signingCertificate ?? '',
    samlSingleLogoutUrl: client.saml?.singleLogoutUrl ?? '',
  });
}

