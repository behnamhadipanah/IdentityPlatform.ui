import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@ip/auth-client';
import { Alert } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { AdminContext } from './admin-context';

@Component({
  selector: 'ip-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Alert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-shell">
      <nav class="ip-sidebar" aria-label="Main">
        <div class="ip-brand">Identity Platform</div>
        <a class="ip-nav-link" routerLink="/tenants" routerLinkActive="active">Tenants</a>
        @if (context.isPlatformAdmin()) {
          <a class="ip-nav-link" routerLink="/audit" routerLinkActive="active">Platform audit</a>
        }
        <span class="ip-spacer"></span>
        <div class="ip-nav-section">Signed in</div>
        <div class="ip-muted" style="padding: 0 var(--ip-space-2)">
          {{ context.me.hasValue() ? context.me.value().username : (auth.profile()?.['preferred_username'] ?? '') }}
          @if (context.isPlatformAdmin()) {
            <span class="ip-badge success">platform admin</span>
          }
        </div>
        <button type="button" class="ip-btn ip-btn-sm" style="margin: var(--ip-space-2)" (click)="auth.logout()">Sign out</button>
      </nav>
      <main class="ip-content">
        @if (context.me.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else {
          <router-outlet />
        }
      </main>
    </div>
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly context = inject(AdminContext);
  protected describe(error: unknown): string {
    return 'Could not load your account: ' + errorMessage(error);
  }
}
