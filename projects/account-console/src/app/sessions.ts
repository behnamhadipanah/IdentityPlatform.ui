import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { AccountApi } from '@ip/api-client';
import { Alert, PageHeader } from '@ip/design-system';
import { Action, errorMessage } from '@ip/shared';

/** A short, readable description of a browser user agent ("Firefox on Windows"). */
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) {
    return 'Unknown device';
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
    return `${browser} on ${os}`;
  }
  return browser ?? os ?? 'Unknown device';
}

const METHOD_NAMES: Record<string, string> = { pwd: 'password', otp: 'authenticator code', hwk: 'passkey' };

@Component({
  selector: 'ip-sessions',
  imports: [DatePipe, Alert, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-page-header title="Devices" subtitle="Where you are signed in. Sign out anything you don't recognise.">
      <button type="button" class="ip-btn ip-btn-danger" [disabled]="action.busy() || !othersCount()" (click)="revokeOthers()">Sign out other devices</button>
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
                  <span class="ip-badge success">This device</span>
                }
              </strong>
              <span class="ip-muted">
                Signed in {{ s.authenticatedAt | date: 'medium' }} with {{ methods(s.authenticationMethods) }}
                @if (s.ipAddress) {
                  · {{ s.ipAddress }}
                }
              </span>
              <span class="ip-muted">Last active {{ s.lastSeenAt | date: 'medium' }}</span>
            </div>
            <span class="ip-spacer"></span>
            @if (!s.current) {
              <button type="button" class="ip-btn ip-btn-sm" [disabled]="action.busy()" (click)="revoke(s.id)">Sign out</button>
            }
          </section>
        } @empty {
          <p class="ip-muted">No active sessions.</p>
        }
      </div>
    } @else {
      <p class="ip-muted">Loading…</p>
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
    return amr.map((m) => METHOD_NAMES[m] ?? m).join(' and ') || 'unknown';
  }

  protected revoke(id: string): void {
    this.action.run(this.api.revokeSession(id), () => this.sessions.reload(), 'Signed out.');
  }

  protected revokeOthers(): void {
    this.action.run(this.api.revokeOtherSessions(), (r) => {
      this.action.success.set(r.revoked === 1 ? 'Signed out 1 other device.' : `Signed out ${r.revoked} other devices.`);
      this.sessions.reload();
    });
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
