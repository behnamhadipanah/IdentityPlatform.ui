import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { ManagementApi, RealmRef, Role } from '@ip/api-client';
import { Alert, Icon } from '@ip/design-system';
import { TranslatePipe, errorMessage, t } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';

/** Every role of the realm: realm roles, then each client's roles. */
export function allRoles(api: ManagementApi, ref: RealmRef): Observable<Role[]> {
  return forkJoin({ realm: api.listRoles(ref), clients: api.listClients(ref, { pageSize: 100 }) }).pipe(
    switchMap(({ realm, clients }) =>
      (clients.items.length ? forkJoin(clients.items.map((c) => api.listRoles(ref, { clientId: c.clientId }))) : of([])).pipe(
        map((pages) => [...realm.items, ...pages.flatMap((p) => p.items)]),
      ),
    ),
  );
}

/** Label of a role as used in policies and composites: realm roles by name, client roles as clientId/name. */
export function roleLabel(role: Role): string {
  return role.clientId ? `${role.clientId}/${role.name}` : role.name;
}

/** One realm or client role: the roles it includes, the groups that hold it and its direct members. */
@Component({
  selector: 'ip-role',
  imports: [RouterLink, Alert, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="ip-back" routerLink=".."><ip-icon name="back" />{{ 'All roles' | t }}</a>
    @if (data.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (data.hasValue()) {
      @let d = data.value();
      <div class="ip-stack">
        <header class="ip-row">
          <h1><code>{{ label(d.role) }}</code></h1>
          @if (d.role.clientId) { <span class="ip-badge">{{ 'client role' | t }}</span> }
          @if (d.role.description) { <span class="ip-muted">{{ d.role.description }}</span> }
        </header>
        <ip-alert [message]="action.error()" />

        <section class="ip-card">
          <h2>{{ 'Includes' | t }}</h2>
          <p class="ip-muted">{{ 'Holding this role also grants the roles checked here. Loops are refused.' | t }}</p>
          <div class="ip-stack" style="gap: var(--ip-space-2)">
            @for (other of candidates(); track other.id) {
              <label class="ip-check">
                <input type="checkbox" [checked]="d.included.has(other.id)" [disabled]="action.busy()" (change)="setIncluded(other, $any($event.target).checked)" />
                <code>{{ label(other) }}</code>
              </label>
            } @empty {
              <p class="ip-muted">{{ 'No other roles yet.' | t }}</p>
            }
          </div>
        </section>

        <section class="ip-card">
          <h2>{{ 'Groups' | t }}</h2>
          <p class="ip-muted">{{ 'Members of these groups hold the role.' | t }}</p>
          <div class="ip-stack" style="gap: var(--ip-space-2)">
            @for (group of d.groups; track group.id) {
              <label class="ip-check">
                <input type="checkbox" [checked]="d.groupMembers.has(group.id)" [disabled]="action.busy()" (change)="setGroup(group.id, $any($event.target).checked)" />
                {{ group.name }}
              </label>
            } @empty {
              <p class="ip-muted">{{ 'This realm has no groups.' | t }}</p>
            }
          </div>
        </section>

        <section class="ip-card">
          <h2>{{ 'Direct members' | t }}</h2>
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Type' | t }}</th><th>{{ 'Member' | t }}</th></tr></thead>
              <tbody>
                @for (m of d.directMembers; track m.principalType + m.principalId) {
                  <tr>
                    <td>{{ m.principalType | t }}</td>
                    <td>
                      @if (m.principalType === 'user') { <a [routerLink]="['../../users', m.principalId]"><code>{{ m.principalId }}</code></a> }
                      @else { <code>{{ m.principalId }}</code> }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="2" class="ip-muted">{{ "Assign the role from a user's page, or to a confidential client through the API." | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    } @else {
      <p class="ip-muted">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class RolePage {
  readonly roleId = input.required<string>();

  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly action = new Action();

  protected readonly data = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref ? { ref, roleId: this.roleId() } : undefined;
    },
    stream: ({ params }) => {
      const { ref, roleId } = params;
      return forkJoin({
        all: allRoles(this.api, ref),
        composites: this.api.roleComposites(ref, roleId),
        members: this.api.roleMembers(ref, roleId),
        groups: this.api.listGroups(ref).pipe(map((p) => p.items)),
      }).pipe(
        map(({ all, composites, members, groups }) => {
          const role = all.find((r) => r.id === roleId);
          if (!role) {
            throw new Error(t('Role not found.'));
          }
          return {
            role,
            all,
            included: new Set(composites.map((c) => c.id)),
            directMembers: members.filter((m) => m.principalType !== 'group'),
            groups,
            groupMembers: new Set(members.filter((m) => m.principalType === 'group').map((m) => m.principalId)),
          };
        }),
      );
    },
  });

  protected readonly candidates = computed(() => {
    if (!this.data.hasValue()) {
      return [];
    }
    const { all, role } = this.data.value();
    return all.filter((r) => r.id !== role.id).sort((a, b) => roleLabel(a).localeCompare(roleLabel(b)));
  });

  protected setIncluded(child: Role, included: boolean): void {
    this.action.run(this.api.setRoleComposite(this.store.requireRef(), this.roleId(), child.id, included), () => this.data.reload(), undefined, () => this.data.reload());
  }

  protected setGroup(groupId: string, assigned: boolean): void {
    this.action.run(this.api.assignRoleToGroup(this.store.requireRef(), this.roleId(), groupId, assigned), () => this.data.reload());
  }

  protected label(role: Role): string {
    return roleLabel(role);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
