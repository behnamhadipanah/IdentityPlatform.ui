import { TestBed } from '@angular/core/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import { Client } from '@ip/api-client';
import { clientSettingsForm, fillClientSettings, toClientSettings } from './client-form';

describe('client settings form', () => {
  it('round-trips a client', () => {
    const form = clientSettingsForm(TestBed.inject(NonNullableFormBuilder));
    const client = {
      displayName: 'Web',
      redirectUris: ['https://app/cb', 'https://app/cb2'],
      postLogoutRedirectUris: ['https://app/'],
      allowedOrigins: ['https://app'],
      allowedScopes: ['openid', 'profile'],
      audiences: ['api'],
      allowedGrantTypes: ['authorization_code', 'urn:ietf:params:oauth:grant-type:uma-ticket'],
      userAttributeClaims: ['tenant'],
      userIdClaim: null,
    } as unknown as Client;

    fillClientSettings(form, client);
    expect(toClientSettings(form)).toEqual({
      displayName: 'Web',
      redirectUris: ['https://app/cb', 'https://app/cb2'],
      postLogoutRedirectUris: ['https://app/'],
      allowedOrigins: ['https://app'],
      allowedScopes: ['openid', 'profile'],
      audiences: ['api'],
      allowedGrantTypes: ['authorization_code', 'urn:ietf:params:oauth:grant-type:uma-ticket'],
      userAttributeClaims: ['tenant'],
      userIdClaim: null,
    });
  });
});
