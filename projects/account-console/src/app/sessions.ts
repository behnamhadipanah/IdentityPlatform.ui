import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccountApi } from '@ip/api-client';
import { Alert, PageHeader } from '@ip/design-system';
import { Action, TranslatePipe, errorMessage, formatDateTime, msg, t } from '@ip/shared';

/** A short, readable description of a browser user agent ("Firefox on Windows"). */
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) {
    return t('Unknown device');
  }
  const browser =
    /Edg\//.test(userAgent) ? 'Edge'
    : /OPR\//.test(userAgent) ? 'Opera'
    : /Firefox\//.test(userAgent) ? 'Firefox'
    : /Chrome\//.test(userAgent) ? 'Chrome'
    : /Safari\//.test(userAgent) ? 'Safari'
    : null;
  const os =
    /Windows/.test(userAgent) ? 'Windows'
    : /Android/.test(userAgent) ? 'Android'
    : /iPhone|iPad|iPod/.test(userAgent) ? 'iOS'
    : /Mac OS X|Macintosh/.test(userAgent) ? 'macOS'
    : /Linux/.test(userAgent) ? 'Linux'
    : null;
  if (browser && os) {
    return t('{browser} on {os}', { browser, os });
  }
  return browser ?? os ?? t('Unknown device');
}

const METHOD_NAMES: Record<string, string> = { pwd: msg('password'), otp: msg('authenticator code'), hwk: msg('passkey') };

@Component({
  selector: 'ip-sessions',
  imports: [Alert, PageHeader, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-page-header [title]="'Devices' | t" [subtitle]="'Where you are signed in. Sign out anything you do not recognise.' | t">
      <button type="button" class="ip-btn ip-btn-danger" [disabled]="action.busy() || !othersCount()" (click)="revokeOthers()">{{ 'Sign out other devices' | t }}</button>
    </ip-page-header>
    <ip-alert [message]="action.error()" />
    <ip-alert [message]="action.success()" kind="success" />
    @if (sessions.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (sessions.hasValue()) {
      <div class="ip-stack">
        @for (s of sessions.value(); track s.id) {
          <section class="ip-card ip-row" style="align-items: flex-start">
            <div class="ip-stack" style="gap: var(--ip-space-1)">
              <strong>
                {{ device(s.userAgent) }}
                @if (s.current) {
                  <span class="ip-badge success">{{ 'This device' | t }}</span>
                }
              </strong>
              <span class="ip-muted">
                {{ signedIn(s.authenticatedAt, s.authenticationMethods) }}
                @if (s.ipAddress) {
                  · {{ s.ipAddress }}
                }
              </span>
              <span class="ip-muted">{{ lastActive(s.lastSeenAt) }}</span>
            </div>
            <span class="ip-spacer"></span>
            @if (!s.current) {
              <button type="button" class="ip-btn ip-btn-sm" [disabled]="action.busy()" (click)="revoke(s.id)">{{ 'Sign out' | t }}</button>
            }
          </section>
        } @empty {
          <p class="ip-muted">{{ 'No active sessions.' | t }}</p>
        }
      </div>
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class SessionsPage {
  private readonly api = inject(AccountApi);
  protected readonly action = new Action();
  protected readonly sessions = rxResource({ stream: () => this.api.sessions() });
  protected readonly othersCount = computed(() => (this.sessions.hasValue() ? this.sessions.value().filter((s) => !s.current).length : 0));

  protected device(userAgent: string | null): string {
    return describeDevice(userAgent);
  }

  protected methods(amr: string[]): string {
    return amr.map((m) => t(METHOD_NAMES[m] ?? m)).join(t(' and ')) || t('unknown');
  }

  protected signedIn(at: string, amr: string[]): string {
    return t('Signed in {date} with {methods}', { date: formatDateTime(at), methods: this.methods(amr) });
  }

  protected lastActive(at: string): string {
    return t('Last active {date}', { date: formatDateTime(at) });
  }

  protected revoke(id: string): void {
    this.action.run(this.api.revokeSession(id), () => this.sessions.reload(), t('Signed out.'));
  }

  protected revokeOthers(): void {
    this.action.run(this.api.revokeOtherSessions(), (r) => {
      this.action.success.set(r.revoked === 1 ? t('Signed out 1 other device.') : t('Signed out {count} other devices.', { count: r.revoked }));
      this.sessions.reload();
    });
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
