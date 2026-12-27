import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClientProtocol, ClientType, ClientWithSecret, ManagementApi } from '@ip/api-client';
import { Alert, Paginator, StatusBadge } from '@ip/design-system';
import { TranslatePipe, errorMessage } from '@ip/shared';
import { Action } from '../core/action';
import { ClientSettingsFields } from './client-settings-fields';
import { clientSettingsForm, toClientSettings } from './client-form';
import { RealmStore } from './realm-store';
import { SecretNotice } from './secret-notice';

const PAGE_SIZE = 20;

/** Same rules as the server: OIDC client ids are short tokens; SAML entity IDs are usually URLs. */
export function validClientId(value: string, protocol: ClientProtocol): boolean {
  const id = value.trim();
  return protocol === 'saml' ? /^[\x21\x23-\x5B\x5D-\x7E]{1,100}$/.test(id) : /^[A-Za-z0-9._-]{2,100}$/.test(id);
}

@Component({
  selector: 'ip-clients',
  imports: [ReactiveFormsModule, RouterLink, Alert, Paginator, StatusBadge, ClientSettingsFields, SecretNotice, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ip-stack">
      <div class="ip-row">
        <input class="ip-input" type="search" [placeholder]="'Search clients…' | t" [attr.aria-label]="'Search clients' | t" style="max-width: 320px" [value]="search()" (input)="onSearch($event)" />
        <span class="ip-spacer"></span>
        <button type="button" class="ip-btn ip-btn-primary" (click)="creating.set(!creating())">{{ 'Register client' | t }}</button>
      </div>

      @if (created(); as result) {
        <ip-secret-notice [result]="result" (dismiss)="created.set(null)" />
      }

      @if (creating()) {
        <form class="ip-card ip-form" (submit)="$event.preventDefault(); register()">
          <h2>{{ 'Register client' | t }}</h2>
          <label class="ip-field">
            <span>{{ 'Protocol' | t }}</span>
            <select [formControl]="protocol">
              <option value="openid-connect">OpenID Connect</option>
              <option value="saml">SAML 2.0</option>
            </select>
          </label>
          @if (protocol.value === 'saml') {
            <label class="ip-field"><span>{{ 'Entity ID' | t }}</span><input [formControl]="clientId" autocomplete="off" placeholder="https://sp.example.com/metadata" /><small>{{ "The service provider's entity ID (its Issuer)." | t }}</small></label>
          } @else {
            <label class="ip-field"><span>{{ 'Client ID' | t }}</span><input [formControl]="clientId" autocomplete="off" /></label>
            <label class="ip-field">
              <span>{{ 'Type' | t }}</span>
              <select [formControl]="type">
                <option value="public">{{ 'Public (browser or mobile app, PKCE, no secret)' | t }}</option>
                <option value="confidential">{{ 'Confidential (server-side app with a secret)' | t }}</option>
              </select>
            </label>
          }
          <ip-client-settings-fields [form]="form" [confidential]="type.value === 'confidential'" [saml]="protocol.value === 'saml'" />
          <ip-alert [message]="save.error()" />
          <div class="ip-row">
            <button type="submit" class="ip-btn ip-btn-primary" [disabled]="!validClientId(clientId.value, protocol.value) || form.invalid || save.busy()">{{ 'Register' | t }}</button>
            <button type="button" class="ip-btn" (click)="creating.set(false)">{{ 'Cancel' | t }}</button>
          </div>
        </form>
      }

      <div class="ip-card">
        @if (clients.error(); as error) {
          <ip-alert [message]="describe(error)" />
        } @else if (clients.hasValue()) {
          <div class="ip-table-wrap">
            <table class="ip-table">
              <thead><tr><th>{{ 'Client ID' | t }}</th><th>{{ 'Name' | t }}</th><th>{{ 'Type' | t }}</th><th>{{ 'Status' | t }}</th></tr></thead>
              <tbody>
                @for (client of clients.value().items; track client.id) {
                  <tr>
                    <td><a [routerLink]="[client.id]"><code>{{ client.clientId }}</code></a></td>
                    <td>{{ client.displayName }}</td>
                    <td>{{ client.protocol === 'saml' ? 'SAML' : (client.type | t) }}</td>
                    <td><ip-status-badge [status]="client.enabled ? 'Enabled' : 'Disabled'" /></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="ip-muted">{{ 'No clients.' | t }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <ip-paginator [page]="page()" [pageSize]="pageSize" [totalCount]="clients.value().totalCount" (pageChange)="page.set($event)" />
        } @else {
          <p class="ip-muted">{{ 'Loading…' | t }}</p>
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
  protected readonly clientId = this.fb.control('', [Validators.required]);
  protected readonly type = this.fb.control<ClientType>('public');
  protected readonly protocol = this.fb.control<ClientProtocol>('openid-connect');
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

  protected validClientId(value: string, protocol: ClientProtocol): boolean {
    return validClientId(value, protocol);
  }

  protected register(): void {
    const saml = this.protocol.value === 'saml';
    const settings = toClientSettings(this.form, saml);
    if (!saml && this.type.value === 'public') {
      settings.allowedGrantTypes = settings.allowedGrantTypes?.filter((g) => g !== 'client_credentials');
    }
    this.save.run(
      this.api.registerClient(this.store.requireRef(), {
        ...settings,
        clientId: this.clientId.value.trim(),
        type: saml ? 'public' : this.type.value,
        protocol: this.protocol.value,
      }),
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
