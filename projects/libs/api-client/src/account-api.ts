import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { RUNTIME_CONFIG } from '@ip/shared';

export interface AccountProfile {
  id: string;
  username: string;
  email: string | null;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
}

export interface AccountProfileUpdate {
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

export interface AccountSession {
  id: string;
  authenticatedAt: string;
  lastSeenAt: string;
  expiresAt: string;
  authenticationMethods: string[];
  ipAddress: string | null;
  userAgent: string | null;
  /** The session behind the console's own token. */
  current: boolean;
}

export interface AccountPasskey {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface AccountCredentials {
  otp: { configured: boolean };
  passkeysEnabled: boolean;
  passkeys: AccountPasskey[];
  /** Authenticator and passkey changes need a sign-in at most this old. */
  recentSignInSeconds: number;
}

export interface OtpSetup {
  secret: string;
  otpauthUri: string;
  /** data:image/svg+xml URL of the QR code. */
  qrCode: string;
  /** Opaque, bound to this user, sent back with the first code. */
  setupToken: string;
  expiresIn: number;
}

export interface LinkedAccount {
  alias: string;
  displayName: string;
  linked: boolean;
  /** The username at the provider, when linked. */
  username: string | null;
  linkedAt: string | null;
}

/** Typed client for the realm's account API ({issuer}/account), used by the Account Console. */
@Injectable({ providedIn: 'root' })
export class AccountApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(RUNTIME_CONFIG).issuer + '/account';

  profile(): Observable<AccountProfile> {
    return this.http.get<AccountProfile>(this.base);
  }
  updateProfile(body: AccountProfileUpdate): Observable<AccountProfile> {
    return this.http.put<AccountProfile>(this.base, body);
  }
  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/password`, { currentPassword, newPassword });
  }

  sessions(): Observable<AccountSession[]> {
    return this.http.get<AccountSession[]>(`${this.base}/sessions`);
  }
  revokeSession(sessionId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/sessions/${encodeURIComponent(sessionId)}`);
  }
  revokeOtherSessions(): Observable<{ revoked: number }> {
    return this.http.delete<{ revoked: number }>(`${this.base}/sessions`);
  }

  credentials(): Observable<AccountCredentials> {
    return this.http.get<AccountCredentials>(`${this.base}/credentials`);
  }
  startOtpSetup(): Observable<OtpSetup> {
    return this.http.post<OtpSetup>(`${this.base}/credentials/otp/setup`, {});
  }
  enrollOtp(setupToken: string, code: string): Observable<void> {
    return this.http.post<void>(`${this.base}/credentials/otp`, { setupToken, code });
  }
  removeOtp(): Observable<void> {
    return this.http.delete<void>(`${this.base}/credentials/otp`);
  }
  removePasskey(passkeyId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/credentials/passkeys/${encodeURIComponent(passkeyId)}`);
  }

  linkedAccounts(): Observable<LinkedAccount[]> {
    return this.http.get<LinkedAccount[]>(`${this.base}/linked-accounts`);
  }
  unlinkAccount(alias: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/linked-accounts/${encodeURIComponent(alias)}`);
  }
}
