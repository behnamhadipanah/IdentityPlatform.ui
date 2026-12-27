import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { KeyValuePipe } from '@angular/common';
import { ManagementApi } from '@ip/api-client';
import { Alert, PageHeader, Paginator, StatusBadge } from '@ip/design-system';
import { TranslatePipe, WhenPipe, errorMessage } from '@ip/shared';
import { RealmStore } from './realm-store';

const PAGE_SIZE = 50;

/** Audit trail of one realm (inside the realm tabs) or of the whole platform (top-level page). */
@Component({
  selector: 'ip-audit',
  imports: [KeyValuePipe, Alert, PageHeader, Paginator, StatusBadge, TranslatePipe, WhenPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!store) {
      <ip-page-header [title]="'Platform audit' | t" [subtitle]="'Every recorded administrative and security event' | t" />
    }
    <div class="ip-stack">
      <input class="ip-input" style="max-width: 320px" [placeholder]="'Filter by action, e.g. user.login' | t" [attr.aria-label]="'Filter by action' | t" [value]="action()" (change)="onFilter($event)" />
      <div class="ip-card">
        @if (events.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (events.hasValue()) {
          <div class="ip-table-wrap" tabindex="0" role="region" [attr.aria-label]="'Audit events' | t">
            <table class="ip-table">
              <thead><tr><th>{{ 'Time' | t }}</th><th>{{ 'Action' | t }}</th><th>{{ 'Outcome' | t }}</th><th>{{ 'Actor' | t }}</th><th>{{ 'Target' | t }}</th><th>{{ 'Details' | t }}</th></tr></thead>
              <tbody>
                @for (e of events.value().items; track e.id) {
                  <tr>
                    <td style="white-space: nowrap">{{ e.occurredAt | when: 'medium' }}</td>
                    <td><code>{{ e.action }}</code></td>
                    <td><ip-status-badge [status]="e.outcome" /></td>
                    <td>{{ e.actorType }} <span class="ip-mono ip-muted">{{ e.actorId }}</span></td>
                    <td>{{ e.targetType ?? '' }} <span class="ip-mono ip-muted">{{ e.targetId ?? '' }}</span></td>
                    <td class="ip-muted">
                      @for (d of e.details | keyvalue; track d.key) {
                        <div>{{ d.key }}: {{ d.value }}</div>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="ip-muted">{{ 'No events.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-paginator [page]="page()" [pageSize]="pageSize" [totalCount]="events.value().totalCount" (pageChange)="page.set($event)" />
        } @else {
          <p class="ip-muted">{{ 'Loading…' | t }}</p>
        }
      </div>
    </div>
  `,
})
export class AuditPage {
  private readonly api = inject(ManagementApi);
  protected readonly store = inject(RealmStore, { optional: true });
  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(1);
  protected readonly action = signal('');

  protected readonly events = rxResource({
    params: () => {
      const ref = this.store?.ref();
      // Inside a realm, wait for the realm reference instead of falling back to the platform-wide trail.
      return this.store && !ref ? undefined : { ref, page: this.page(), action: this.action() };
    },
    stream: ({ params }) => {
      const query = { page: params.page, pageSize: PAGE_SIZE, action: params.action };
      return params.ref ? this.api.realmAudit(params.ref, query) : this.api.platformAudit(query);
    },
  });

  protected onFilter(event: Event): void {
    this.action.set((event.target as HTMLInputElement).value.trim());
    this.page.set(1);
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
