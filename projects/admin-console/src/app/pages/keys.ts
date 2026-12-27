import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ManagementApi } from '@ip/api-client';
import { Alert, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { RealmStore } from './realm-store';

@Component({
  selector: 'ip-keys',
  imports: [DatePipe, Alert, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <p class="ip-muted">The active key signs new tokens. Passive keys stay published so tokens they signed still validate.</p>
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" [disabled]="action.busy()" (click)="rotate()">Rotate signing key</button>
      </div>
      <ip-alert [message]="action.error()" />
      <div class="ip-card">
        @if (keys.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (keys.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>Key ID</th><th>Algorithm</th><th>Status</th><th>Created</th><th><span class="ip-visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                @for (key of keys.value(); track key.keyId) {
                  <tr>
                    <td><code>{{ key.keyId }}</code></td>
                    <td>{{ key.algorithm }}</td>
                    <td><ip-status-badge [status]="key.status" /></td>
                    <td>{{ key.createdAt | date: 'medium' }}</td>
                    <td class="ip-actions">
                      @if (key.status === 'Passive') {
                        <button type="button" class="ip-btn ip-btn-sm ip-btn-danger" [disabled]="action.busy()" (click)="retire(key.keyId)">Retire</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="ip-muted">No keys yet. One is created when the realm first signs a token.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class KeysPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly action = new Action();
  protected readonly keys = rxResource({ params: () => this.store.ref(), stream: ({ params }) => this.api.listKeys(params) });

  protected rotate(): void {
    this.action.run(this.api.rotateKey(this.store.requireRef()), () => this.keys.reload());
  }

  protected retire(keyId: string): void {
    if (!confirm('Retire this key? Tokens it signed stop validating.')) {
      return;
    }
    this.action.run(this.api.retireKey(this.store.requireRef(), keyId), () => this.keys.reload());
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
