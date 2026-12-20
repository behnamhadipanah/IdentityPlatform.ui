import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ManagementApi, RealmRef } from '@ip/api-client';

/** The realm being administered, shared by the realm layout and its tab pages. */
@Injectable()
export class RealmStore {
  private readonly api = inject(ManagementApi);
  private readonly source = signal<{ tenantId: Signal<string>; realmId: Signal<string> } | null>(null);

  readonly ref = computed<RealmRef | undefined>(() => {
    const source = this.source();
    return source ? { tenantId: source.tenantId(), realmId: source.realmId() } : undefined;
  });

  readonly realm = rxResource({ params: () => this.ref(), stream: ({ params }) => this.api.getRealm(params) });

  bind(tenantId: Signal<string>, realmId: Signal<string>): void {
    this.source.set({ tenantId, realmId });
  }

  /** Current realm reference; only call from event handlers once the page has rendered. */
  requireRef(): RealmRef {
    const ref = this.ref();
    if (!ref) {
      throw new Error('Realm is not bound.');
    }
    return ref;
  }
}
