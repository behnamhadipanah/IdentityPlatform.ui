import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@ip/auth-client';
import { AppShell, Icon } from '@ip/design-system';

@Component({
  selector: 'ip-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppShell, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-app-shell brand="Your account" navLabel="Account" [user]="username()" (signOut)="auth.logout()">
      <div ipNav class="ip-nav-list">
        <a class="ip-nav-link" routerLink="/profile" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="profile" />Personal info</a>
        <a class="ip-nav-link" routerLink="/security" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="security" />Signing in</a>
        <a class="ip-nav-link" routerLink="/sessions" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="devices" />Devices</a>
      </div>
      <div class="page"><router-outlet /></div>
    </ip-app-shell>
  `,
  styles: `.page { max-width: 760px; }`,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly username = computed(() => {
    const profile = this.auth.profile();
    return (profile?.['preferred_username'] as string | undefined) ?? profile?.sub ?? '';
  });
}
