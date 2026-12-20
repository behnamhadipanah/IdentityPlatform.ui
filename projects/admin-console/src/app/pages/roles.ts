import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ManagementApi } from '@ip/api-client';
import { Alert } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { NamedItem, NamedItems } from './named-items';
import { RealmStore } from './realm-store';

@Component({
  selector: 'ip-roles',
  imports: [NamedItems, Alert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else {
      <ip-named-items
        noun="Role"
        [items]="items.hasValue() ? items.value().items : []"
        [busy]="action.busy()"
        [error]="action.error()"
        (create)="create($event)"
        (remove)="remove($event)"
      />
    }
  `,
})
export class RolesPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly action = new Action();
  protected readonly items = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listRoles(params, { pageSize: 100 }) });

  protected create(body: { name: string; description: string | null }): void {
    this.action.run(this.api.createRole(this.store.requireRef(), body), () => this.items.reload());
  }

  protected remove(item: NamedItem): void {
    if (!confirm(`Delete role ${item.name}? Users and clients lose it at their next token.`)) {
      return;
    }
    this.action.run(this.api.deleteRole(this.store.requireRef(), item.id), () => this.items.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
