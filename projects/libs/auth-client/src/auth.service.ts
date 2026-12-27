import { Injectable, computed, inject, signal } from '@angular/core';
import { User, UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { RUNTIME_CONFIG, language } from '@ip/shared';

export const CALLBACK_PATH = '/callback';

interface LoginState {
  returnUrl: string;
}

/**
 * OpenID Connect sign-in for the SPAs: authorization code + PKCE (S256) via oidc-client-ts.
 * Tokens stay in sessionStorage (cleared when the tab closes) and are renewed with the refresh token.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly config = inject(RUNTIME_CONFIG);
  private readonly manager: UserManager;
  private readonly userState = signal<User | null>(null);

  readonly user = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => {
    const user = this.userState();
    return !!user && !user.expired;
  });
  readonly profile = computed(() => this.userState()?.profile ?? null);

  constructor() {
    const origin = window.location.origin;
    this.manager = new UserManager({
      authority: this.config.issuer,
      client_id: this.config.clientId,
      redirect_uri: origin + CALLBACK_PATH,
      post_logout_redirect_uri: origin + '/',
      response_type: 'code',
      scope: 'openid profile email',
      automaticSilentRenew: true,
      loadUserInfo: false,
      userStore: new WebStorageStateStore({ store: window.sessionStorage }),
    });
    this.manager.events.addUserLoaded((user) => this.userState.set(user));
    this.manager.events.addUserUnloaded(() => this.userState.set(null));
    this.manager.events.addSilentRenewError(() => this.userState.set(null));
  }

  /** Runs once at start-up, before the router's first navigation: completes a sign-in redirect or restores the stored session. */
  async initialize(): Promise<void> {
    if (window.location.pathname === CALLBACK_PATH) {
      try {
        const user = await this.manager.signinRedirectCallback();
        this.userState.set(user);
        const state = user.state as LoginState | undefined;
        replaceLocation(safeReturnUrl(state?.returnUrl));
      } catch {
        // Expired or replayed callback: start from the home page, which signs in again if needed.
        replaceLocation('/');
      }
      return;
    }
    const user = await this.manager.getUser();
    this.userState.set(user && !user.expired ? user : null);
  }

  login(returnUrl = window.location.pathname + window.location.search): Promise<void> {
    return this.manager.signinRedirect({ ui_locales: language(), state: { returnUrl: safeReturnUrl(returnUrl) } satisfies LoginState });
  }

  /** Signs the user in again (prompt=login), for changes the API only accepts after a recent sign-in. */
  reauthenticate(returnUrl = window.location.pathname + window.location.search): Promise<void> {
    return this.manager.signinRedirect({ prompt: 'login', ui_locales: language(), state: { returnUrl: safeReturnUrl(returnUrl) } satisfies LoginState });
  }

  /** Seconds since the user last entered credentials (auth_time), or null when unknown. */
  secondsSinceSignIn(now = Date.now()): number | null {
    const authTime = this.userState()?.profile.auth_time;
    return typeof authTime === 'number' ? Math.max(0, Math.floor(now / 1000) - authTime) : null;
  }

  async logout(): Promise<void> {
    const user = this.userState();
    await this.manager.removeUser();
    await this.manager.signoutRedirect({ id_token_hint: user?.id_token });
  }

  accessToken(): string | null {
    const user = this.userState();
    return user && !user.expired ? user.access_token : null;
  }

  /** Claims of the access token (roles etc.). Only for display decisions; the API enforces access. */
  accessTokenClaims(): Record<string, unknown> {
    const token = this.accessToken();
    return token ? decodeJwtPayload(token) : {};
  }
}

/** Rewrites the address bar before the router reads it, so the callback URL (with code and state) leaves history. */
function replaceLocation(url: string): void {
  window.history.replaceState(null, '', url);
}

/** Only same-app relative paths are accepted as return targets (no open redirect). */
export function safeReturnUrl(url: string | undefined | null): string {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.startsWith(CALLBACK_PATH)) {
    return '/';
  }
  return url;
}

export function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) {
    return {};
  }
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const json = decodeURIComponent(
      Array.from(atob(base64), (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
    );
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}
