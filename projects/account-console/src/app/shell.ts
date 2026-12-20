import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@ip/auth-client';

@Component({
  selector: 'ip-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-shell">
      <nav class="ip-sidebar" aria-label="Account">
        <div class="ip-brand">Your account</div>
        <a class="ip-nav-link" routerLink="/profile" routerLinkActive="active">Personal info</a>
        <a class="ip-nav-link" routerLink="/security" routerLinkActive="active">Signing in</a>
        <a class="ip-nav-link" routerLink="/sessions" routerLinkActive="active">Devices</a>
        <span class="ip-spacer"></span>
        <div class="ip-nav-section">Signed in as</div>
        <div class="ip-muted" style="padding: 0 var(--ip-space-2)">{{ username() }}</div>
        <button type="button" class="ip-btn ip-btn-sm" style="margin: var(--ip-space-2)" (click)="auth.logout()">Sign out</button>
      </nav>
      <main class="ip-content" style="max-width: 760px">
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly username = computed(() => {
    const profile = this.auth.profile();
    return (profile?.['preferred_username'] as string | undefined) ?? profile?.sub ?? '';
  });
}
