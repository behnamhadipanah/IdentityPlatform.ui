import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClientWithSecret, ManagementApi } from '@ip/api-client';
import { Alert, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { ClientSettingsFields } from './client-settings-fields';
import { clientSettingsForm, fillClientSettings, toClientSettings } from './client-form';
import { RealmStore } from './realm-store';
import { SecretNotice } from './secret-notice';

@Component({
  selector: 'ip-client',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, Alert, StatusBadge, ClientSettingsFields, SecretNotice],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p style="margin-bottom: var(--ip-space-3)"><a routerLink="..">← All clients</a></p>
    @if (client.error(); as error) {
      <ip-alert [message]="describe(error)" />
    } @else if (client.hasValue()) {
      @let c = client.value();
      <div class="ip-stack">
        <header class="ip-row">
          <h2><code>{{ c.clientId }}</code></h2>
          <ip-status-badge [status]="c.enabled ? 'Enabled' : 'Disabled'" />
          <span class="ip-badge">{{ c.type }}</span>
          <span class="ip-spacer"></span>
          @if (c.type === 'confidential') {
            <button type="button" class="ip-btn" [disabled]="actions.busy()" (click)="rotate()">Rotate secret</button>
          }
          @if (c.enabled) {
            <button type="button" class="ip-btn ip-btn-danger" [disabled]="actions.busy()" (click)="setEnabled(false)">Disable</button>
          } @else {
            <button type="button" class="ip-btn" [disabled]="actions.busy()" (click)="setEnabled(true)">Enable</button>
          }
        </header>
        <ip-alert [message]="actions.error()" />
        @if (rotated(); as result) {
          <ip-secret-notice [result]="result" (dismiss)="rotated.set(null)" />
        }
        <section class="ip-card">
          <dl class="ip-dl">
            <dt>ID</dt><dd><code>{{ c.id }}</code></dd>
            <dt>Created</dt><dd>{{ c.createdAt | date: 'medium' }}</dd>
            @if (c.secretRotatedAt) {
              <dt>Secret rotated</dt><dd>{{ c.secretRotatedAt | date: 'medium' }}</dd>
            }
          </dl>
        </section>
        <form class="ip-card ip-form" (ngSubmit)="save()">
          <h2>Settings</h2>
          <ip-client-settings-fields [form]="form" [confidential]="confidential()" />
          <ip-alert [message]="saving.error()" />
          <ip-alert kind="success" [message]="saving.success()" />
          <div class="ip-row"><button type="submit" class="ip-btn ip-btn-primary" [disabled]="form.invalid || saving.busy()">Save</button></div>
        </form>
      </div>
    } @else {
      <p class="ip-muted">Loading…</p>
    }
  `,
})
export class ClientPage {
  /** Internal client id (GUID) from the route. */
  readonly clientId = input.required<string>();

  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  protected readonly form = clientSettingsForm(inject(NonNullableFormBuilder));
  protected readonly actions = new Action();
  protected readonly saving = new Action();
  protected readonly rotated = signal<ClientWithSecret | null>(null);

  protected readonly client = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref ? { ref, id: this.clientId() } : undefined;
    },
    stream: ({ params }) => this.api.getClient(params.ref, params.id),
  });
  protected readonly confidential = computed(() => this.client.hasValue() && this.client.value().type === 'confidential');

  constructor() {
    effect(() => {
      if (this.client.hasValue()) {
        fillClientSettings(this.form, this.client.value());
      }
    });
  }

  protected save(): void {
    this.saving.run(this.api.updateClient(this.store.requireRef(), this.clientId(), toClientSettings(this.form)), (c) => this.client.set(c), 'Client saved.');
  }

  protected setEnabled(enabled: boolean): void {
    this.actions.run(this.api.setClientEnabled(this.store.requireRef(), this.clientId(), enabled), (c) => this.client.set(c));
  }

  protected rotate(): void {
    if (!confirm('Rotate the client secret? The current secret stops working immediately.')) {
      return;
    }
    this.actions.run(this.api.rotateClientSecret(this.store.requireRef(), this.clientId()), (result) => {
      this.rotated.set(result);
      this.client.set(result.client);
    });
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
