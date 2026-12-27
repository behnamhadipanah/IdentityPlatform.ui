import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ManagementApi, Role } from '@ip/api-client';
import { Alert } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';

/** Realm roles. Each opens a page for composites, group assignment and members. Client roles live on the client. */
@Component({
  selector: 'ip-roles',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, Alert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <form class="ip-card ip-row" [formGroup]="form" (ngSubmit)="create()">
        <input class="ip-input" style="max-width: 240px" formControlName="name" placeholder="Role name" aria-label="Role name" />
        <input class="ip-input" style="max-width: 360px" formControlName="description" placeholder="Description (optional)" aria-label="Description" />
        <button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || action.busy()">Add role</button>
      </form>
      <ip-alert [message]="action.error()" />
      @if (items.error(); as error) {
        <ip-alert [message]="describe(error)" />
      } @else {
        <div class="ip-card">
          <p class="ip-muted" style="margin-top: 0">Realm roles go in the <code>roles</code> claim. Client roles are managed on each client.</p>
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>Name</th><th>Description</th><th>Created</th><th><span class="ip-visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                @for (role of items.hasValue() ? items.value().items : []; track role.id) {
                  <tr>
                    <td><a [routerLink]="role.id"><code>{{ role.name }}</code></a></td>
                    <td>{{ role.description ?? '' }}</td>
                    <td>{{ role.createdAt | date: 'medium' }}</td>
                    <td class="ip-actions"><button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="remove(role)">Delete</button></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">None yet.</td></tr>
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
    if (!confirm(`Delete role ${role.name}? Users, groups and clients lose it at their next token.`)) {
      return;
    }
    this.action.run(this.api.deleteRole(this.store.requireRef(), role.id), () => this.items.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
