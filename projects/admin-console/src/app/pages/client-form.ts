import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { Client, ClientSettings } from '@ip/api-client';
import { lines } from '../core/action';

export const GRANT_TYPES = ['authorization_code', 'refresh_token', 'client_credentials'] as const;

/** Form for the editable settings of an OIDC client. Lists are one value per line. */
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
    userAttributeClaims: [''],
    userIdClaim: [''],
  });
}

export type ClientSettingsForm = ReturnType<typeof clientSettingsForm>;

export function toClientSettings(form: ClientSettingsForm): ClientSettings {
  const v = form.getRawValue();
  const grants: string[] = [];
  if (v.grantAuthorizationCode) grants.push('authorization_code');
  if (v.grantRefreshToken) grants.push('refresh_token');
  if (v.grantClientCredentials) grants.push('client_credentials');
  return {
    displayName: v.displayName.trim(),
    redirectUris: lines(v.redirectUris),
    postLogoutRedirectUris: lines(v.postLogoutRedirectUris),
    allowedOrigins: lines(v.allowedOrigins),
    allowedScopes: v.allowedScopes.split(/\s+|,/).filter(Boolean),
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
    userAttributeClaims: client.userAttributeClaims.join('\n'),
    userIdClaim: client.userIdClaim ?? '',
  });
}

