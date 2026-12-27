import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@ip/auth-client';
import { Alert, AppShell, Icon } from '@ip/design-system';
import { TranslatePipe, errorMessage, t } from '@ip/shared';
import { AdminContext } from './admin-context';
import { REALM_NAV } from './realm-nav';

@Component({
  selector: 'ip-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Alert, AppShell, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-app-shell brand="Identity Platform" [user]="username()" [role]="context.isPlatformAdmin() ? ('Platform admin' | t) : null" (signOut)="auth.logout()">
      <div ipNav class="ip-nav-list">
        <a class="ip-nav-link" routerLink="/tenants" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!context.realm() }" ariaCurrentWhenActive="page">
          <ip-icon name="tenants" />{{ 'Tenants' | t }}
        </a>
        @if (context.isPlatformAdmin()) {
          <a class="ip-nav-link" routerLink="/audit" routerLinkActive="active" ariaCurrentWhenActive="page"><ip-icon name="audit" />{{ 'Platform audit' | t }}</a>
        }
        @if (context.realm(); as realm) {
          <div class="ip-nav-scope">{{ realm.name }}</div>
          @for (group of realmNav; track group.label) {
            <div class="ip-nav-section">{{ group.label | t }}</div>
            @for (section of group.sections; track section.path) {
              <a class="ip-nav-link" [routerLink]="['/tenants', realm.tenantId, 'realms', realm.realmId, section.path]" routerLinkActive="active" ariaCurrentWhenActive="page">
                <ip-icon [name]="section.icon" />{{ section.label | t }}
              </a>
            }
          }
        }
      </div>
      @if (context.me.error(); as error) {
        <ip-alert [message]="describe(error)" />
      } @else {
        <router-outlet />
      }
    </ip-app-shell>
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly context = inject(AdminContext);
  protected readonly realmNav = REALM_NAV;
  protected readonly username = computed(
    () => (this.context.me.hasValue() ? this.context.me.value().username : (this.auth.profile()?.['preferred_username'] as string | undefined)) ?? '',
  );

  protected describe(error: unknown): string {
    return t('Could not load your account: {error}', { error: errorMessage(error) });
  }
}
