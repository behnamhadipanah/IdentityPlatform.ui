import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClientType, ClientWithSecret, ManagementApi } from '@ip/api-client';
import { Alert, Paginator, StatusBadge } from '@ip/design-system';
import { errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { ClientSettingsFields } from './client-settings-fields';
import { clientSettingsForm, toClientSettings } from './client-form';
import { RealmStore } from './realm-store';
import { SecretNotice } from './secret-notice';

const PAGE_SIZE = 20;

@Component({
  selector: 'ip-clients',
  imports: [ReactiveFormsModule, RouterLink, Alert, Paginator, StatusBadge, ClientSettingsFields, SecretNotice],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <input class="ip-input" type="search" placeholder="Search clients" aria-label="Search clients" style="max-width: 320px" [value]="search()" (input)="onSearch($event)" />
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" (click)="creating.set(!creating())">Register client</button>
      </div>

      @if (created(); as result) {
        <ip-secret-notice [result]="result" (dismiss)="created.set(null)" />
      }

      @if (creating()) {
        <form class="ip-card ip-form" (ngSubmit)="register()">
          <h2>Register client</h2>
          <label class="ip-field"><span>Client ID</span><input [formControl]="clientId" autocomplete="off" /></label>
          <label class="ip-field">
            <span>Type</span>
            <select [formControl]="type">
              <option value="public">Public (browser or mobile app, PKCE, no secret)</option>
              <option value="confidential">Confidential (server-side app with a secret)</option>
            </select>
          </label>
          <ip-client-settings-fields [form]="form" [confidential]="type.value === 'confidential'" />
          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="clientId.invalid || form.invalid || save.busy()">Register</button>
            <button type="button" class="ip-btn" (click)="creating.set(false)">Cancel</button>
          </div>
        </form>
      }

      <div class="ip-card">
        @if (clients.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (clients.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>Client ID</th><th>Name</th><th>Type</th><th>Status</th></tr></thead>
              <tbody>
                @for (client of clients.value().items; track client.id) {
                  <tr>
                    <td><a [routerLink]="[client.id]"><code>{{ client.clientId }}</code></a></td>
                    <td>{{ client.displayName }}</td>
                    <td>{{ client.type }}</td>
                    <td><ip-status-badge [status]="client.enabled ? 'Enabled' : 'Disabled'" /></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">No clients.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-paginator [page]="page()" [pageSize]="pageSize" [totalCount]="clients.value().totalCount" (pageChange)="page.set($event)" />
        } @else {
          <p class="ip-muted">Loading…</p>
        }
      </div>
    </div>
  `,
})
export class ClientsPage {
  private readonly api = inject(ManagementApi);
  private readonly store = inject(RealmStore);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly creating = signal(false);
  protected readonly created = signal<ClientWithSecret | null>(null);
  protected readonly save = new Action();
  protected readonly clientId = this.fb.control('', [Validators.required, Validators.pattern(/^[A-Za-z0-9._-]{2,100}$/)]);
  protected readonly type = this.fb.control<ClientType>('public');
  protected readonly form = clientSettingsForm(this.fb);

  protected readonly clients = rxResource({
    params: () => {
      const ref = this.store.ref();
      return ref ? { ref, page: this.page(), search: this.search() } : undefined;
    },
    stream: ({ params }) => this.api.listClients(params.ref, { page: params.page, pageSize: PAGE_SIZE, search: params.search }),
  });

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  protected register(): void {
    const settings = toClientSettings(this.form);
    if (this.type.value === 'public') {
      settings.allowedGrantTypes = settings.allowedGrantTypes?.filter((g) => g !== 'client_credentials');
    }
    this.save.run(
      this.api.registerClient(this.store.requireRef(), { ...settings, clientId: this.clientId.value.trim(), type: this.type.value }),
      (result) => {
        this.created.set(result);
        this.creating.set(false);
        this.clientId.reset();
        this.form.reset();
        this.clients.reload();
      },
    );
  }

  protected describe(error: unknown): string {
    return errorMessage(error);
  }
}
