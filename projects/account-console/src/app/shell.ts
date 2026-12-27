import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@ip/auth-client';
import { AppShell, Icon } from '@ip/design-system';
import { TranslatePipe } from '@ip/shared';

@Component({
  selector: 'ip-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppShell, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-app-shell [brand]="'Your account' | t" [navLabel]="'Account' | t" [user]="username()" (signOut)="auth.logout()">
      <div ipNav class="ip-nav-list">
        <a class="ip-nav-link" routerLink="/profile" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="profile" />{{ 'Personal info' | t }}</a>
        <a class="ip-nav-link" routerLink="/security" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="security" />{{ 'Signing in' | t }}</a>
        <a class="ip-nav-link" routerLink="/sessions" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="devices" />{{ 'Devices' | t }}</a>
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
