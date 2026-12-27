import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ManagementApi } from '@ip/api-client';
import { Alert } from '@ip/design-system';
import { TranslatePipe, errorMessage, t } from '@ip/shared';
import { Action } from '../core/action';
import { NamedItem, NamedItems } from './named-items';
import { RealmStore } from './realm-store';

@Component({
  selector: 'ip-groups',
  imports: [NamedItems, Alert, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else {
      <ip-named-items
        [nameLabel]="'Group name' | t"
        [addLabel]="'Add group' | t"
        [items]="items.hasValue() ? items.value().items : []"
        [busy]="action.busy()"
        [error]="action.error()"
        (create)="create($event)"
        (remove)="remove($event)"
      />
    }
  `,
})
export class GroupsPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly action = new Action();
  protected readonly items = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listGroups(params, { pageSize: 100 }) });

  protected create(body: { name: string; description: string | null }): void {
    this.action.run(this.api.createGroup(this.store.requireRef(), body), () => this.items.reload());
  }

  protected remove(item: NamedItem): void {
    if (!confirm(t('Delete group {name}?', { name: item.name }))) {
      return;
    }
    this.action.run(this.api.deleteGroup(this.store.requireRef(), item.id), () => this.items.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
