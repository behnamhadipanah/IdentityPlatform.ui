import { TestBed } from '@angular/core/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import { Client } from '@ip/api-client';
import { clientSettingsForm, fillClientSettings, toClientSettings } from './client-form';
import { validClientId } from './clients';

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

  it('round-trips a SAML client and sends only its SAML settings', () => {
    const form = clientSettingsForm(TestBed.inject(NonNullableFormBuilder));
    const saml = {
      nameIdFormat: 'email',
      signResponse: false,
      signAssertions: true,
      requireSignedRequests: true,
      signingCertificate: 'MIIB',
      singleLogoutUrl: 'https://sp/slo',
    } as const;
    const client = {
      displayName: 'SP',
      redirectUris: ['https://sp/acs'],
      postLogoutRedirectUris: [],
      allowedOrigins: [],
      allowedScopes: [],
      audiences: [],
      allowedGrantTypes: [],
      userAttributeClaims: ['department'],
      userIdClaim: null,
      protocol: 'saml',
      saml,
    } as unknown as Client;

    fillClientSettings(form, client);
    expect(toClientSettings(form, true)).toEqual({
      displayName: 'SP',
      redirectUris: ['https://sp/acs'],
      userAttributeClaims: ['department'],
      userIdClaim: null,
      saml,
    });
  });

  it('accepts URL entity IDs only for SAML clients', () => {
    expect(validClientId('https://sp.example.com/metadata', 'saml')).toBe(true);
    expect(validClientId('https://sp.example.com/metadata', 'openid-connect')).toBe(false);
    expect(validClientId('web-app', 'openid-connect')).toBe(true);
    expect(validClientId('has space', 'saml')).toBe(false);
  });
});
