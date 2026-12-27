import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe, KeyValuePipe } from '@angular/common';
import { ManagementApi } from '@ip/api-client';
import { Alert, PageHeader, Paginator, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { RealmStore } from './realm-store';

const PAGE_SIZE = 50;

/** Audit trail of one realm (inside the realm tabs) or of the whole platform (top-level page). */
@Component({
  selector: 'ip-audit',
  imports: [DatePipe, KeyValuePipe, Alert, PageHeader, Paginator, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!store) {
      <ip-page-header title="Platform audit" subtitle="Every recorded administrative and security event" />
    }
    <div class="ip-stack">
      <input class="ip-input" style="max-width: 320px" placeholder="Filter by action, e.g. user.login" aria-label="Filter by action" [value]="action()" (change)="onFilter($event)" />
      <div class="ip-card">
        @if (events.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (events.hasValue()) {
          <div class="ip-table-wrap" tabindex="0" role="region" aria-label="Audit events">
            <table class="ip-table">
              <thead><tr><th>Time</th><th>Action</th><th>Outcome</th><th>Actor</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>
                @for (e of events.value().items; track e.id) {
                  <tr>
                    <td style="white-space: nowrap">{{ e.occurredAt | date: 'medium' }}</td>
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
                  <tr><td colspan="6" class="ip-muted">No events.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-paginator [page]="page()" [pageSize]="pageSize" [totalCount]="events.value().totalCount" (pageChange)="page.set($event)" />
        } @else {
          <p class="ip-muted">Loading…</p>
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
