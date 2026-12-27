import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ManagementApi } from '@ip/api-client';
import { Alert, PageHeader, StatusBadge } from '@ip/design-system';
import { TranslatePipe, WhenPipe, errorMessage, t } from '@ip/shared';
import { Action } from '../core/action';
import { AdminContext } from '../core/admin-context';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Component({
  selector: 'ip-tenant',
  imports: [ReactiveFormsModule, RouterLink, Alert, PageHeader, StatusBadge, TranslatePipe, WhenPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (tenant.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (tenant.hasValue()) {
      @let t = tenant.value();
      <ip-page-header [title]="t.displayName" [subtitle]="'Tenant {slug}' | t: { slug: t.slug }">
        @if (context.isPlatformAdmin()) {
          @if (t.status === 'Active') {
            <button type="button" class="ip-btn" [disabled]="status.busy()" (click)="setStatus('suspend')">{{ 'Suspend' | t }}</button>
          } @else {
            <button type="button" class="ip-btn" [disabled]="status.busy()" (click)="setStatus('activate')">{{ 'Activate' | t }}</button>
          }
          @if (t.status !== 'Disabled') {
            <button type="button" class="ip-btn ip-btn-danger" [disabled]="status.busy()" (click)="setStatus('disable')">{{ 'Disable' | t }}</button>
          }
        }
      </ip-page-header>

      <div class="ip-stack">
        <ip-alert [message]="status.error()" />
        <section class="ip-card">
          <dl class="ip-dl">
            <dt>{{ 'Status' | t }}</dt><dd><ip-status-badge [status]="t.status" /></dd>
            <dt>{{ 'ID' | t }}</dt><dd><code>{{ t.id }}</code></dd>
            <dt>{{ 'Created' | t }}</dt><dd>{{ t.createdAt | when: 'medium' }}</dd>
          </dl>
        </section>

        <section class="ip-card">
          <div class="ip-row" style="margin-bottom: var(--ip-space-3)">
            <h2>{{ 'Realms' | t }}</h2>
            <span class="ip-spacer"></span>
            <button type="button" class="ip-btn ip-btn-sm" (click)="creatingRealm.set(!creatingRealm())">{{ 'New realm' | t }}</button>
          </div>
          @if (creatingRealm()) {
            <form class="ip-form" [formGroup]="realmForm" (ngSubmit)="createRealm()" style="margin-bottom: var(--ip-space-4)">
              <label class="ip-field"><span>{{ 'Slug' | t }}</span><input formControlName="slug" autocomplete="off" /></label>
              <label class="ip-field"><span>{{ 'Display name' | t }}</span><input formControlName="displayName" /></label>
              <ip-alert [message]="realmSave.error()" />
              <div class="ip-row">
                <button type="submit" class="ip-btn ip-btn-primary" [disabled]="realmForm.invalid || realmSave.busy()">{{ 'Create realm' | t }}</button>
                <button type="button" class="ip-btn" (click)="creatingRealm.set(false)">{{ 'Cancel' | t }}</button>
              </div>
            </form>
          }
          @if (realms.error(); as error) {
            <ip-alert [message]="describe(error)" />
          } @else if (realms.hasValue()) {
            <div class="ip-table-wrap">
              <table class="ip-table">
                <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Slug' | t }}</th><th>{{ 'Status' | t }}</th><th>{{ 'Issuer' | t }}</th></tr></thead>
                <tbody>
                  @for (realm of realms.value().items; track realm.id) {
                    <tr>
                      <td><a [routerLink]="['realms', realm.id]">{{ realm.displayName }}</a></td>
                      <td><code>{{ realm.slug }}</code></td>
                      <td><ip-status-badge [status]="realm.status" /></td>
                      <td><code>{{ realm.issuer }}</code></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="ip-muted">{{ 'No realms yet.' | t }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        @if (context.isPlatformAdmin()) {
          <section class="ip-card">
            <h2>{{ 'Tenant administrators' | t }}</h2>
            <p class="ip-muted" style="margin-bottom: var(--ip-space-3)">
              {{ "Users of the platform's master realm who may manage this tenant's realms. Find a user's ID under the platform tenant's master realm." | t }}
            </p>
            @if (admins.error(); as error) {
              <ip-alert [message]="describe(error)" />
            } @else if (admins.hasValue()) {
              <div class="ip-table-wrap">
                <table class="ip-table">
                  <thead><tr><th>{{ 'Username' | t }}</th><th>{{ 'Email' | t }}</th><th>{{ 'Status' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
                  <tbody>
                    @for (admin of admins.value(); track admin.userId) {
                      <tr>
                        <td>{{ admin.username }}</td>
                        <td>{{ admin.email ?? '—' }}</td>
                        <td><ip-status-badge [status]="admin.enabled ? 'Enabled' : 'Disabled'" /></td>
                        <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="adminSave.busy()" (click)="removeAdmin(admin.userId)">{{ 'Remove' | t }}</button></td>
                      </tr>
                    } @empty {
                      <tr><td colspan="4" class="ip-muted">{{ 'No tenant administrators.' | t }}</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            <form class="ip-row" style="margin-top: var(--ip-space-3)" (submit)="$event.preventDefault(); addAdmin()">
              <input class="ip-input" style="max-width: 360px" [placeholder]="'Platform user ID' | t" [attr.aria-label]="'Platform user ID' | t" [value]="newAdminId()" (input)="newAdminId.set($any($event.target).value.trim())" />
              <button type="submit" class="ip-btn" [disabled]="!validAdminId() || adminSave.busy()">{{ 'Add administrator' | t }}</button>
            </form>
            <ip-alert [message]="adminSave.error()" />
          </section>
        }
      </div>
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class TenantPage {
  readonly tenantId = input.required<string>();

  private readonly api = inject(ManagementApi);
  private readonly router = inject(Router);
  protected readonly context = inject(AdminContext);
  protected readonly status = new Action();
  protected readonly realmSave = new Action();
  protected readonly adminSave = new Action();
  protected readonly creatingRealm = signal(false);
  protected readonly newAdminId = signal('');
  protected readonly validAdminId = computed(() => GUID.test(this.newAdminId()));
  protected readonly realmForm = inject(NonNullableFormBuilder).group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9][a-z0-9-]{1,62}$/)]],
    displayName: ['', Validators.required],
  });

  protected readonly tenant = rxResource({ params: () => this.tenantId(), stream: ({ params }) => this.api.getTenant(params) });
  protected readonly realms = rxResource({ params: () => this.tenantId(), stream: ({ params }) => this.api.listRealms(params, { pageSize: 100 }) });
  protected readonly admins = rxResource({
    params: () => (this.context.isPlatformAdmin() ? this.tenantId() : undefined),
    stream: ({ params }) => this.api.listTenantAdmins(params),
  });

  protected setStatus(action: 'suspend' | 'activate' | 'disable'): void {
    if (action === 'disable' && !confirm(t('Disable this tenant? Its users can no longer sign in.'))) {
      return;
    }
    this.status.run(this.api.setTenantStatus(this.tenantId(), action), (tenant) => this.tenant.set(tenant));
  }

  protected createRealm(): void {
    this.realmSave.run(this.api.createRealm(this.tenantId(), this.realmForm.getRawValue()), (realm) =>
      void this.router.navigate(['/tenants', this.tenantId(), 'realms', realm.id]),
    );
  }

  protected addAdmin(): void {
    this.adminSave.run(this.api.addTenantAdmin(this.tenantId(), this.newAdminId()), () => {
      this.newAdminId.set('');
      this.admins.reload();
    });
  }

  protected removeAdmin(userId: string): void {
    this.adminSave.run(this.api.removeTenantAdmin(this.tenantId(), userId), () => this.admins.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
