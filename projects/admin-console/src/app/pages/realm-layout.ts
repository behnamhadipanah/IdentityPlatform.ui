import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { Alert, StatusBadge } from '@ip/design-system';
import { TranslatePipe, errorMessage, t } from '@ip/shared';
import { AdminContext } from '../core/admin-context';
import { realmSection } from '../core/realm-nav';
import { RealmStore } from './realm-store';

/** Frame of every realm page: where you are, and the section's title. The sections themselves are in the side navigation. */
@Component({
  selector: 'ip-realm-layout',
  imports: [RouterOutlet, RouterLink, Alert, StatusBadge, TranslatePipe],
  providers: [RealmStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="ip-breadcrumb" [attr.aria-label]="'Breadcrumb' | t">
      <a routerLink="/tenants">{{ 'Tenants' | t }}</a>
      <a [routerLink]="['/tenants', tenantId()]">{{ 'Tenant' | t }}</a>
      @if (store.realm.hasValue()) {
        <span>{{ store.realm.value().displayName }}</span>
        <ip-status-badge [status]="store.realm.value().status" />
      } @else {
        <span>{{ 'Realm' | t }}</span>
      }
    </nav>
    @if (store.realm.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (store.realm.hasValue()) {
      @if (section(); as current) {
        <header class="ip-page-header"><h1>{{ current.label | t }}</h1></header>
      }
      <router-outlet />
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class RealmLayout {
  readonly tenantId = input.required<string>();
  readonly realmId = input.required<string>();
  protected readonly store = inject(RealmStore);

  private readonly route = inject(ActivatedRoute);
  private readonly childPath = toSignal(
    inject(Router).events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.snapshot.firstChild?.url.map((segment) => segment.path).join('/') ?? ''),
    ),
    { initialValue: '' },
  );
  /** Set on list pages; detail pages (one user, one client) show their own title. */
  protected readonly section = computed(() => realmSection(this.childPath()));

  constructor() {
    this.store.bind(this.tenantId, this.realmId);
    const context = inject(AdminContext);
    effect(() =>
      context.realm.set({
        tenantId: this.tenantId(),
        realmId: this.realmId(),
        name: this.store.realm.hasValue() ? this.store.realm.value().displayName : t('Realm'),
      }),
    );
    inject(DestroyRef).onDestroy(() => context.realm.set(null));
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
