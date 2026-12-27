import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AdminContext } from '../core/admin-context';
import { TranslatePipe } from '@ip/shared';

/** Sends platform admins to the tenant list and a single-tenant admin straight to their tenant. */
@Component({
  selector: 'ip-home',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p class="ip-muted">{{ 'Loading…' | t }}</p>`,
})
export class HomePage {
  constructor() {
    const context = inject(AdminContext);
    const router = inject(Router);
    effect(() => {
      if (!context.me.hasValue()) {
        return;
      }
      const me = context.me.value();
      const target = !me.platformAdmin && me.tenants.length === 1 ? ['/tenants', me.tenants[0]] : ['/tenants'];
      void router.navigate(target, { replaceUrl: true });
    });
  }
}
