import { Injectable, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ManagementApi, Me } from '@ip/api-client';

/** Who is signed in and what they may administer, from GET /api/v1/me. Display only: the API enforces access. */
@Injectable({ providedIn: 'root' })
export class AdminContext {
  private readonly api = inject(ManagementApi);
  private cached: Promise<Me> | null = null;

  readonly me = rxResource({ stream: () => this.api.me() });
  readonly isPlatformAdmin = computed(() => (this.me.hasValue() ? this.me.value().platformAdmin : false));
  readonly tenantIds = computed(() => (this.me.hasValue() ? this.me.value().tenants : []));

  /** One-off read for guards. */
  load(): Promise<Me> {
    this.cached ??= firstValueFrom(this.api.me());
    return this.cached;
  }
}

export const platformAdminGuard: CanActivateFn = async () => {
  const context = inject(AdminContext);
  const router = inject(Router);
  try {
    return (await context.load()).platformAdmin ? true : router.parseUrl('/');
  } catch {
    return router.parseUrl('/');
  }
};
