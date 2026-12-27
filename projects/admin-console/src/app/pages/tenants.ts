import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, map, of } from 'rxjs';
import { ManagementApi, Paged, Tenant } from '@ip/api-client';
import { Alert, PageHeader, Paginator, StatusBadge } from '@ip/design-system';
import { TranslatePipe, WhenPipe, errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { AdminContext } from '../core/admin-context';

const PAGE_SIZE = 20;

@Component({
  selector: 'ip-tenants',
  imports: [ReactiveFormsModule, RouterLink, Alert, PageHeader, Paginator, StatusBadge, TranslatePipe, WhenPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ip-page-header [title]="'Tenants' | t" [subtitle]="(context.isPlatformAdmin() ? 'Every tenant on the platform' : 'Tenants you administer') | t">
      @if (context.isPlatformAdmin()) {
        <button type="button" class="ip-btn ip-btn-primary" (click)="creating.set(!creating())">{{ 'New tenant' | t }}</button>
      }
    </ip-page-header>

    <div class="ip-stack">
      @if (creating()) {
        <form class="ip-card ip-form" [formGroup]="form" (ngSubmit)="create()">
          <h2>{{ 'New tenant' | t }}</h2>
          <label class="ip-field"><span>{{ 'Slug' | t }}</span><input formControlName="slug" autocomplete="off" /><small>{{ 'Lowercase letters, digits and dashes. Used in issuer URLs.' | t }}</small></label>
          <label class="ip-field"><span>{{ 'Display name' | t }}</span><input formControlName="displayName" /></label>
          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || save.busy()">{{ 'Create' | t }}</button>
            <button type="button" class="ip-btn" (click)="creating.set(false)">{{ 'Cancel' | t }}</button>
          </div>
        </form>
      }

      @if (context.isPlatformAdmin()) {
        <input class="ip-input" type="search" [placeholder]="'Search tenants…' | t" [attr.aria-label]="'Search tenants' | t" [value]="search()" (input)="onSearch($event)" style="max-width: 320px" />
      }

      <div class="ip-card">
        @if (tenants.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (tenants.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Slug' | t }}</th><th>{{ 'Status' | t }}</th><th>{{ 'Created' | t }}</th></tr></thead>
              <tbody>
                @for (tenant of tenants.value().items; track tenant.id) {
                  <tr>
                    <td><a [routerLink]="['/tenants', tenant.id]">{{ tenant.displayName }}</a></td>
                    <td><code>{{ tenant.slug }}</code></td>
                    <td><ip-status-badge [status]="tenant.status" /></td>
                    <td>{{ tenant.createdAt | when: 'medium' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">{{ 'No tenants.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-paginator [page]="page()" [pageSize]="pageSize" [totalCount]="tenants.value().totalCount" (pageChange)="page.set($event)" />
        } @else {
          <p class="ip-muted">{{ 'Loading…' | t }}</p>
        }
      </div>
    </div>
  `,
})
export class TenantsPage {
  private readonly api = inject(ManagementApi);
  private readonly router = inject(Router);
  protected readonly context = inject(AdminContext);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly creating = signal(false);
  protected readonly save = new Action();
  protected readonly form = inject(NonNullableFormBuilder).group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9][a-z0-9-]{1,62}$/)]],
    displayName: ['', Validators.required],
  });

  protected readonly tenants = rxResource({
    params: () => (this.context.me.hasValue() ? { me: this.context.me.value(), page: this.page(), search: this.search() } : undefined),
    stream: ({ params }) => {
      if (params.me.platformAdmin) {
        return this.api.listTenants({ page: params.page, pageSize: PAGE_SIZE, search: params.search });
      }
      // Tenant admins cannot list all tenants; read each tenant they hold a role for.
      const reads = params.me.tenants.map((id) => this.api.getTenant(id));
      return (reads.length ? forkJoin(reads) : of([] as Tenant[])).pipe(
        map((items): Paged<Tenant> => ({ items, page: 1, pageSize: Math.max(items.length, 1), totalCount: items.length })),
      );
    },
  });

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  protected create(): void {
    this.save.run(this.api.createTenant(this.form.getRawValue()), (tenant) => void this.router.navigate(['/tenants', tenant.id]));
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
