import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';

/** The hosted login endpoints this app drives, under the realm issuer. */
export type LoginPage = 'auth' | 'register' | 'forgot-password' | 'reset-password';

export const ENDPOINTS: Record<LoginPage, string> = {
  auth: 'auth',
  register: 'registrations',
  'forgot-password': 'forgot-password',
  'reset-password': 'reset-password',
};

/** OAuth parameters the server forwards through every login step (AuthorizationRequestValidator.ForwardedParameters). */
export const FORWARDED_PARAMETERS = [
  'client_id', 'redirect_uri', 'response_type', 'response_mode', 'scope', 'state', 'nonce',
  'code_challenge', 'code_challenge_method', 'prompt', 'max_age', 'login_hint', 'acr_values', 'saml_request', 'ui_locales',
] as const;

export interface PasskeyPrompt {
  state: string;
  /** "get" (sign in) or "create" (register). */
  ceremony: 'get' | 'create';
  label: string;
  options: Record<string, unknown>;
}

/** An external identity provider offered on the sign-in step; loginUrl is a same-origin path. */
export interface IdentityProviderLink {
  alias: string;
  displayName: string;
  loginUrl: string;
}

/** An external account waiting to be linked once the user signs in to the existing account. */
export interface PendingLink {
  provider: string;
  email: string | null;
  message: string;
}

interface StepBase {
  realm?: { name: string; issuer: string };
  antiforgery?: { field: string; token: string };
}

export type LoginStep = StepBase &
  (
    | { step: 'login'; username: string | null; error: string | null; registrationAllowed: boolean; resetPasswordAllowed: boolean; passkey: PasskeyPrompt | null;
        identityProviders?: IdentityProviderLink[]; pendingLink?: PendingLink | null }
    | { step: 'otp'; loginTicket: string; error: string | null; otp: boolean; passkey: PasskeyPrompt | null }
    | { step: 'otp-setup'; loginTicket: string; error: string | null; secret: string; otpauthUri: string; qrCode: string; passkey: PasskeyPrompt | null }
    | { step: 'register'; error: string | null; passwordMinLength: number; values: { username: string | null; email: string | null; firstName: string | null; lastName: string | null } }
    | { step: 'forgot-password' }
    | { step: 'reset-password'; token: string; error: string | null; passwordMinLength: number }
    | { step: 'message'; title: string; message: string; link: { text: string; url: string } | null }
    | { step: 'redirect'; location: string }
    /** The answer to a SAML client: post these fields as a form to action (the client's registered ACS URL). */
    | { step: 'saml-post'; action: string; fields: Record<string, string> }
  );

/** Which realm and OAuth request the app is serving, from its own URL. */
export interface FlowContext {
  tenant: string;
  realm: string;
  /** Forwarded OAuth parameters (and the reset token on the reset page). */
  params: Record<string, string>;
}

const JSON_HEADER = new HttpHeaders({ 'X-IdentityPlatform-Login': 'json' });

/**
 * Talks to the realm's login endpoints in JSON mode. Same origin as the issuer, so the SSO session and antiforgery
 * cookies are the platform's own; every response is the next step to show.
 */
@Injectable({ providedIn: 'root' })
export class LoginApi {
  private readonly http = inject(HttpClient);

  start(page: LoginPage, context: FlowContext): Observable<LoginStep> {
    return this.http
      .get<LoginStep>(this.url(page, context), { headers: JSON_HEADER, params: new HttpParams({ fromObject: context.params }), withCredentials: true })
      .pipe(catchError(stepFromError));
  }

  submit(page: LoginPage, context: FlowContext, antiforgery: StepBase['antiforgery'], fields: Record<string, string>): Observable<LoginStep> {
    let body = new HttpParams({ fromObject: { ...context.params, ...fields } });
    if (antiforgery) {
      body = body.set(antiforgery.field, antiforgery.token);
    }
    return this.http
      .post<LoginStep>(this.url(page, context), body.toString(), {
        headers: JSON_HEADER.set('Content-Type', 'application/x-www-form-urlencoded'),
        withCredentials: true,
      })
      .pipe(catchError(stepFromError));
  }

  private url(page: LoginPage, context: FlowContext): string {
    return `/tenants/${encodeURIComponent(context.tenant)}/realms/${encodeURIComponent(context.realm)}/protocol/openid-connect/${ENDPOINTS[page]}`;
  }
}

/** A 400 or 403 still carries the step to show (for example the login form with an error). */
function stepFromError(error: unknown): Observable<LoginStep> {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object' && 'step' in error.error) {
    return of(error.error as LoginStep);
  }
  return throwError(() => error);
}

/** Reads tenant, realm and the forwarded parameters from the app's query string. */
export function readContext(query: URLSearchParams, page: LoginPage): FlowContext | null {
  const tenant = query.get('tenant');
  const realm = query.get('realm');
  if (!tenant || !realm || !/^[a-z0-9-]{1,63}$/i.test(tenant) || !/^[a-z0-9-]{1,63}$/i.test(realm)) {
    return null;
  }
  const params: Record<string, string> = {};
  const names: readonly string[] = page === 'reset-password' ? ['token'] : FORWARDED_PARAMETERS;
  for (const name of names) {
    const value = query.get(name);
    if (value) {
      params[name] = value;
    }
  }
  return { tenant, realm, params };
}

/** Only same-origin paths and http(s) URLs are followed (the server sends redirects to registered client URIs). */
export function safeLocation(location: string): string | null {
  if (location.startsWith('/') && !location.startsWith('//')) {
    return location;
  }
  try {
    const url = new URL(location);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
