import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { of } from 'rxjs';
import { AuthService } from '@ip/auth-client';
import { Alert } from '@ip/design-system';
import { RUNTIME_CONFIG, errorMessage } from '@ip/shared';

interface UserInfo {
  sub: string;
  preferred_username?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  email_verified?: boolean;
  [claim: string]: unknown;
}

/** Signed-in user's own account, read from the realm's userinfo endpoint. */
@Component({
  selector: 'ip-account',
  imports: [DatePipe, Alert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-center-page">
      <div class="ip-stack" style="width: min(560px, 100%)">
        <header class="ip-row">
          <h1>Your account</h1>
          <span class="ip-spacer"></span>
          <button type="button" class="ip-btn" (click)="auth.logout()">Sign out</button>
        </header>

        <section class="ip-card">
          <h2>Profile</h2>
          @if (userInfo.error(); as error) {
            <ip-alert [message]="describe(error)" />
          } @else if (userInfo.hasValue()) {
            @let u = userInfo.value();
            <dl class="ip-dl">
              <dt>Username</dt><dd>{{ u.preferred_username ?? '—' }}</dd>
              <dt>Name</dt><dd>{{ u.name ?? ([u.given_name, u.family_name].join(' ').trim() || '—') }}</dd>
              <dt>Email</dt>
              <dd>
                {{ u.email ?? '—' }}
                @if (u.email) {
                  <span class="ip-badge" [class.success]="u.email_verified" [class.warning]="!u.email_verified">{{ u.email_verified ? 'verified' : 'not verified' }}</span>
                }
              </dd>
              <dt>Account ID</dt><dd><code>{{ u.sub }}</code></dd>
            </dl>
          } @else {
            <p class="ip-muted">Loading…</p>
          }
        </section>

        <section class="ip-card">
          <h2>This sign-in</h2>
          <dl class="ip-dl">
            @if (authTime(); as time) {
              <dt>Signed in</dt><dd>{{ time | date: 'medium' }}</dd>
            }
            <dt>Methods</dt><dd>{{ methods() }}</dd>
            <dt>Realm</dt><dd><code>{{ issuer }}</code></dd>
          </dl>
        </section>

        <p class="ip-muted">
          Changing your password, two-step verification and passkeys from this page is coming next.
          Until then, use "Forgot password?" on the sign-in page or ask an administrator.
        </p>
      </div>
    </div>
  `,
})
export class AccountPage {
  private readonly http = inject(HttpClient);
  protected readonly auth = inject(AuthService);
  protected readonly issuer = inject(RUNTIME_CONFIG).issuer;

  protected readonly userInfo = rxResource({
    params: () => this.auth.accessToken() ?? undefined,
    stream: ({ params: token }) =>
      token
        ? this.http.get<UserInfo>(`${this.issuer}/protocol/openid-connect/userinfo`, {
            headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
          })
        : of(null as unknown as UserInfo),
  });

  protected readonly authTime = computed(() => {
    const value = this.auth.profile()?.auth_time;
    return typeof value === 'number' ? value * 1000 : null;
  });

  protected readonly methods = computed(() => {
    const amr = this.auth.profile()?.['amr'];
    return Array.isArray(amr) && amr.length ? amr.join(', ') : '—';
  });

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
