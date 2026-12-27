import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ManagementApi, Role } from '@ip/api-client';
import { Alert, CodedText } from '@ip/design-system';
import { TranslatePipe, WhenPipe, errorMessage, t } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';

/** Realm roles. Each opens a page for composites, group assignment and members. Client roles live on the client. */
@Component({
  selector: 'ip-roles',
  imports: [ReactiveFormsModule, RouterLink, Alert, TranslatePipe, WhenPipe, CodedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <form class="ip-card ip-row" [formGroup]="form" (ngSubmit)="create()">
        <input class="ip-input" style="max-width: 240px" formControlName="name" [placeholder]="'Role name' | t" [attr.aria-label]="'Role name' | t" />
        <input class="ip-input" style="max-width: 360px" formControlName="description" [placeholder]="'Description (optional)' | t" [attr.aria-label]="'Description' | t" />
        <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || action.busy()">{{ 'Add role' | t }}</button>
      </form>
      <ip-alert [message]="action.error()" />
      @if (items.error(); as error) {
        <ip-alert [message]="describe(error)" />
      } @else {
        <div class="ip-card">
          <p class="ip-muted" style="margin-top: 0"><ip-coded-text text="Realm roles go in the {claim} claim. Client roles are managed on each client." [codes]="{ claim: 'roles' }" /></p>
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Name' | t }}</th><th>{{ 'Description' | t }}</th><th>{{ 'Created' | t }}</th><th><span class="ip-visually-hidden">{{ 'Actions' | t }}</span></th></tr></thead>
              <tbody>
                @for (role of items.hasValue() ? items.value().items : []; track role.id) {
                  <tr>
                    <td><a [routerLink]="role.id"><code>{{ role.name }}</code></a></td>
                    <td>{{ role.description ?? '' }}</td>
                    <td>{{ role.createdAt | when: 'medium' }}</td>
                    <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="remove(role)">{{ 'Delete' | t }}</button></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">{{ 'None yet.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
})
export class RolesPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly action = new Action();
  protected readonly form = inject(NonNullableFormBuilder).group({ name: ['', Validators.required], description: [''] });
  protected readonly items = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listRoles(params, { pageSize: 100 }) });

  protected create(): void {
    const v = this.form.getRawValue();
    this.action.run(this.api.createRole(this.store.requireRef(), { name: v.name.trim(), description: v.description.trim() || null }), () => {
      this.form.reset();
      this.items.reload();
    });
  }

  protected remove(role: Role): void {
    if (!confirm(t('Delete role {name}? Users, groups and clients lose it at their next token.', { name: role.name }))) {
      return;
    }
    this.action.run(this.api.deleteRole(this.store.requireRef(), role.id), () => this.items.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
