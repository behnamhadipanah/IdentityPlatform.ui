import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Alert, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { RealmStore } from './realm-store';

@Component({
  selector: 'ip-realm-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Alert, StatusBadge],
  providers: [RealmStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="ip-muted" style="margin-bottom: var(--ip-space-2)" aria-label="Breadcrumb">
      <a routerLink="/tenants">Tenants</a> /
      <a [routerLink]="['/tenants', tenantId()]">Tenant</a> /
      Realm
    </nav>
    @if (store.realm.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (store.realm.hasValue()) {
      @let realm = store.realm.value();
      <header class="ip-row" style="margin-bottom: var(--ip-space-3)">
        <h1>{{ realm.displayName }}</h1>
        <ip-status-badge [status]="realm.status" />
        <span class="ip-spacer"></span>
        <code class="ip-muted">{{ realm.issuer }}</code>
      </header>
      <nav class="ip-tabs" aria-label="Realm">
        @for (tab of tabs; track tab.path) {
          <a class="ip-tab" [routerLink]="tab.path" routerLinkActive="active">{{ tab.label }}</a>
        }
      </nav>
      <router-outlet />
    } @else {
      <p class="ip-muted">Loading…</p>
    }
  `,
})
export class RealmLayout {
  readonly tenantId = input.required<string>();
  readonly realmId = input.required<string>();
  protected readonly store = inject(RealmStore);
  protected readonly tabs = [
    { path: 'users', label: 'Users' },
    { path: 'clients', label: 'Clients' },
    { path: 'roles', label: 'Roles' },
    { path: 'groups', label: 'Groups' },
    { path: 'identity-providers', label: 'Identity providers' },
    { path: 'provisioning', label: 'Provisioning' },
    { path: 'keys', label: 'Keys' },
    { path: 'webhooks', label: 'Webhooks' },
    { path: 'audit', label: 'Audit' },
    { path: 'settings', label: 'Settings' },
  ];

  constructor() {
    this.store.bind(this.tenantId, this.realmId);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
